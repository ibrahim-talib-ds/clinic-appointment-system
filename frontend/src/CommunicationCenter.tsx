import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Check, CheckCheck, Clock3, MessageCircle, Mic, MicOff, Phone, PhoneCall,
  PhoneOff, Send, ShieldCheck, Video, VideoOff, Wifi, WifiOff, X,
} from 'lucide-react';
import './CommunicationCenter.css';

type Props = { api: string; role: 'patient' | 'doctor'; userId: number; initialAppointmentId?: number | null };
type Conversation = {
  conversation_id: number; patient_id: number; doctor_id: number; appointment_id: number | null;
  peer_name: string; peer_role: string; peer_user_active: boolean; peer_online: boolean; doctor_call_status: string;
  unread_count: number; last_message: { body: string; created_at: string; sender_user_id: number } | null;
  updated_at: string; appointment_status?: string | null; appointment_start_at?: string | null;
  appointment_end_at?: string | null;
};
type MessageItem = {
  message_id: number; conversation_id: number; sender_user_id: number; body: string;
  created_at: string; delivered_at: string | null; read_at: string | null;
};
type Call = {
  call_id: number; conversation_id: number; initiator_user_id: number; recipient_user_id: number;
  mode: 'voice' | 'video'; status: string; started_at: string; accepted_at?: string | null; duration_seconds?: number | null;
};
type Signal = { type: string; call_id?: number; call?: Call; message?: MessageItem; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };

function token() { return localStorage.getItem('carepoint_token') || ''; }
function when(value?: string | null) {
  return value ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
}
function duration(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}

export default function CommunicationCenter({ api, role, userId, initialAppointmentId }: Props) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [active, setActive] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [callHistory, setCallHistory] = useState<Call[]>([]);
  const [draft, setDraft] = useState('');
  const [appointments, setAppointments] = useState<Array<{ appointment_id: number; doctor_id: number; patient_id: number; status: string; start_at: string; end_at: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [socketReady, setSocketReady] = useState(false);
  const [availability, setAvailability] = useState('available');
  const [incoming, setIncoming] = useState<Call | null>(null);
  const [call, setCall] = useState<Call | null>(null);
  const [callStatus, setCallStatus] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [turnConfigured, setTurnConfigured] = useState(false);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const callRef = useRef<Call | null>(null);
  const activeRef = useRef<Conversation | null>(null);
  useEffect(() => { activeRef.current = active; }, [active]);

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token()}`);
    if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${api}${path}`, { ...init, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || 'Communication request failed');
    return data;
  }, [api]);

  const loadConversations = useCallback(async () => {
    const [rows, visits] = await Promise.all([
      request('/communications/conversations'),
      request('/appointments'),
    ]);
    setConversations(rows);
    setAppointments(visits);
    const selected = activeRef.current;
    if (selected) {
      const refreshed = rows.find((item: Conversation) => item.conversation_id === selected.conversation_id);
      if (refreshed) setActive(refreshed);
    }
  }, [request]);

  const loadMessages = useCallback(async (conversation: Conversation) => {
    const [rows, calls] = await Promise.all([
      request(`/communications/conversations/${conversation.conversation_id}/messages`),
      request(`/communications/conversations/${conversation.conversation_id}/calls`),
    ]);
    setMessages(rows);
    setCallHistory(calls);
  }, [request]);

  const closeMedia = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach(track => track.stop());
    localStreamRef.current = null;
    remoteStreamRef.current?.getTracks().forEach(track => track.stop());
    remoteStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    setRemoteHasVideo(false);
    setMuted(false);
    setCameraOn(true);
  }, []);

  const sendSignal = useCallback((event: object) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
  }, []);

  const ensurePeer = useCallback(async (mode: 'voice' | 'video') => {
    if (pcRef.current) return pcRef.current;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone/camera access requires HTTPS or localhost in a supported browser.');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: mode === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    });
    localStreamRef.current = stream;
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
    pcRef.current = pc;
    stream.getTracks().forEach(track => pc.addTrack(track, stream));
    const remote = new MediaStream();
    remoteStreamRef.current = remote;
    pc.ontrack = event => {
      event.streams[0]?.getTracks().forEach(track => remote.addTrack(track));
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remote;
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remote;
      setRemoteHasVideo(remote.getVideoTracks().length > 0);
    };
    pc.onicecandidate = event => {
      if (event.candidate && callRef.current) {
        sendSignal({ type: 'ice_candidate', call_id: callRef.current.call_id, candidate: event.candidate.toJSON() });
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setCallStatus('Connected securely');
      if (['failed', 'disconnected'].includes(pc.connectionState)) setCallStatus('Connection interrupted. Checking network…');
      if (pc.connectionState === 'failed' && callRef.current) {
        void request(`/communications/calls/${callRef.current.call_id}`, { method: 'PATCH', body: JSON.stringify({ action: 'failed' }) }).catch(() => undefined);
      }
    };
    return pc;
  }, [sendSignal, request]);

  const finishCall = useCallback((message = 'Call ended') => {
    closeMedia();
    callRef.current = null;
    setCall(null);
    setIncoming(null);
    setCallStatus(message);
    pendingOfferRef.current = null;
    pendingCandidatesRef.current = [];
  }, [closeMedia]);

  const applyPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const candidates = pendingCandidatesRef.current.splice(0);
    for (const candidate of candidates) {
      try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch { /* stale ICE candidate */ }
    }
  }, []);

  const handleSignal = useCallback(async (event: Signal) => {
    if (event.type === 'incoming_call' && event.call) {
      setIncoming(event.call);
      setCallStatus(`Incoming ${event.call.mode} call`);
      try {
        const rows = await request('/communications/conversations');
        setConversations(rows);
        const matching = rows.find((item: Conversation) => item.conversation_id === event.call?.conversation_id);
        if (matching) setActive(matching);
      } catch { /* the incoming-call screen still remains available */ }
      return;
    }
    if (event.type === 'new_message' && event.message) {
      const incomingMessage = event.message;
      if (activeRef.current?.conversation_id === incomingMessage.conversation_id) {
        setMessages(items => items.some(item => item.message_id === incomingMessage.message_id) ? items : [...items, incomingMessage]);
      }
      void loadConversations();
      return;
    }
    if (event.type === 'call_missed') {
      finishCall('No answer. You can send a message instead.');
      return;
    }
    if (event.type === 'call_state' && event.call) {
      setCall(event.call);
      if (event.call.status === 'rejected') finishCall('The call was declined.');
      if (event.call.status === 'ended') finishCall('Call ended.');
      if (event.call.status === 'failed') finishCall('Call connection failed.');
      return;
    }
    if (event.type === 'offer' && event.sdp && event.call_id) {
      pendingOfferRef.current = event.sdp;
      const current = callRef.current;
      if (current?.call_id === event.call_id && current.status === 'accepted') {
        const pc = await ensurePeer(current.mode);
        await pc.setRemoteDescription(new RTCSessionDescription(event.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal({ type: 'answer', call_id: current.call_id, sdp: pc.localDescription });
        await applyPendingCandidates(pc);
      }
      return;
    }
    if (event.type === 'answer' && event.sdp && event.call_id) {
      const current = callRef.current;
      if (current?.call_id !== event.call_id || !pcRef.current) return;
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(event.sdp));
      await applyPendingCandidates(pcRef.current);
      setCallStatus('Connecting…');
      return;
    }
    if (event.type === 'ice_candidate' && event.candidate) {
      if (pcRef.current?.remoteDescription) {
        try { await pcRef.current.addIceCandidate(new RTCIceCandidate(event.candidate)); } catch { /* ignore invalid/stale ICE */ }
      } else pendingCandidatesRef.current.push(event.candidate);
      return;
    }
    if (event.type === 'hangup') finishCall('The other participant ended the call.');
  }, [applyPendingCandidates, ensurePeer, finishCall, loadConversations, request, sendSignal]);

  useEffect(() => {
    let alive = true;
    const init = async () => {
      try {
        setLoading(true);
        const [rows, visits, ice, incomingCalls] = await Promise.all([
          request('/communications/conversations'),
          request('/appointments'),
          request('/communications/ice-config'),
          request('/communications/calls/incoming'),
        ]);
        if (!alive) return;
        setConversations(rows);
        setAppointments(visits);
        if (initialAppointmentId) {
          const existing = rows.find((item: Conversation) => item.appointment_id === initialAppointmentId);
          const opened = existing || await request('/communications/conversations', { method: 'POST', body: JSON.stringify({ appointment_id: initialAppointmentId }) });
          setConversations((items: Conversation[]) => [opened, ...items.filter(item => item.conversation_id !== opened.conversation_id)]);
          setActive(opened);
        }
        iceServersRef.current = ice.ice_servers || iceServersRef.current;
        setTurnConfigured(Boolean(ice.turn_configured));
        if (role === 'doctor') {
          const status = await request('/communications/availability');
          if (alive) setAvailability(status.status);
        }
        if (incomingCalls.length) {
          setIncoming(incomingCalls[0]);
          const matching = rows.find((item: Conversation) => item.conversation_id === incomingCalls[0].conversation_id);
          if (matching) setActive(matching);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Could not load communication center');
      } finally {
        if (alive) setLoading(false);
      }
    };
    void init();
    return () => { alive = false; };
  }, [request, role, initialAppointmentId]);

  useEffect(() => {
    const accessToken = token();
    if (!accessToken) return;
    let alive = true;
    let retryTimer = 0;
    let retryDelay = 1000;
    const wsBase = api.startsWith('http')
      ? api.replace(/^http/, 'ws')
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}${api.startsWith('/') ? api : `/${api}`}`;
    const url = `${wsBase}/communications/ws`;
    const connect = () => {
      if (!alive) return;
      const socket = new WebSocket(url, ['carepoint', `auth.${accessToken}`]);
      socketRef.current = socket;
      socket.onopen = () => { retryDelay = 1000; if (alive) setSocketReady(true); };
      socket.onclose = () => {
        if (alive) { setSocketReady(false); retryTimer = window.setTimeout(connect, retryDelay); retryDelay = Math.min(10000, retryDelay * 2); }
      };
      socket.onerror = () => { if (alive) setSocketReady(false); };
      socket.onmessage = event => {
        try { void handleSignal(JSON.parse(event.data) as Signal).catch(e => setError(e instanceof Error ? e.message : 'Live communication event failed')); } catch { /* ignore malformed server event */ }
      };
    };
    connect();
    return () => {
      alive = false;
      window.clearTimeout(retryTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [api, handleSignal]);

  useEffect(() => {
    if (!active) { setMessages([]); setCallHistory([]); return; }
    void loadMessages(active).catch(e => setError(e instanceof Error ? e.message : 'Could not load messages'));
  }, [active?.conversation_id, loadMessages]);

  useEffect(() => {
    if (!active) return;
    const poll = window.setInterval(() => {
      void loadMessages(active).catch(() => undefined);
      void loadConversations().catch(() => undefined);
    }, 12000);
    return () => window.clearInterval(poll);
  }, [active, loadMessages, loadConversations]);

  useEffect(() => {
    callRef.current = call;
    if (!call?.accepted_at) { setSeconds(0); return; }
    const start = new Date(call.accepted_at).getTime();
    const tick = () => setSeconds(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [call]);

  useEffect(() => () => closeMedia(), [closeMedia]);

  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) localVideoRef.current.srcObject = localStreamRef.current;
    if (remoteVideoRef.current && remoteStreamRef.current) remoteVideoRef.current.srcObject = remoteStreamRef.current;
    if (remoteAudioRef.current && remoteStreamRef.current) remoteAudioRef.current.srcObject = remoteStreamRef.current;
  }, [call?.call_id, incoming?.call_id, remoteHasVideo]);

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!active || !draft.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      const message = await request(`/communications/conversations/${active.conversation_id}/messages`, {
        method: 'POST', body: JSON.stringify({ body: draft.trim() }),
      });
      setMessages(items => [...items, message]);
      setDraft('');
      void loadConversations();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Message could not be sent');
    } finally { setSending(false); }
  }

  async function openAppointmentConversation(appointmentId: number) {
    try {
      setError('');
      const found = conversations.find((item: Conversation) => item.appointment_id === appointmentId);
      const opened = found || await request('/communications/conversations', {
        method: 'POST', body: JSON.stringify({ appointment_id: appointmentId }),
      });
      setConversations((items: Conversation[]) => [opened, ...items.filter(item => item.conversation_id !== opened.conversation_id)]);
      setActive(opened);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open conversation'); }
  }

  async function startCall(mode: 'voice' | 'video') {
    if (!active) return;
    if (!socketReady) { setError('The live connection is not ready yet. Please wait a moment and try again.'); return; }
    let createdCall: Call | null = null;
    try {
      setError('');
      setCallStatus('Calling…');
      const created = await request('/communications/calls', {
        method: 'POST', body: JSON.stringify({ conversation_id: active.conversation_id, mode }),
      });
      createdCall = created;
      callRef.current = created;
      setCall(created);
      const pc = await ensurePeer(mode);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendSignal({ type: 'offer', call_id: created.call_id, sdp: pc.localDescription });
    } catch (e) {
      if (createdCall) {
        try { await request(`/communications/calls/${createdCall.call_id}`, { method: 'PATCH', body: JSON.stringify({ action: 'failed' }) }); } catch { /* the call will expire if the server cannot be reached */ }
      }
      finishCall('Call could not be started');
      setError(e instanceof Error ? e.message : 'Call could not be started');
    }
  }

  async function acceptCall() {
    if (!incoming) return;
    if (!socketReady) { setError('The live connection is not ready yet. Please wait a moment and try again.'); return; }
    try {
      setError('');
      const accepted = await request(`/communications/calls/${incoming.call_id}`, { method: 'PATCH', body: JSON.stringify({ action: 'accept' }) });
      callRef.current = accepted;
      setCall(accepted);
      setIncoming(null);
      setCallStatus('Connecting…');
      const pc = await ensurePeer(accepted.mode);
      if (pendingOfferRef.current) {
        await pc.setRemoteDescription(new RTCSessionDescription(pendingOfferRef.current));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal({ type: 'answer', call_id: accepted.call_id, sdp: pc.localDescription });
        await applyPendingCandidates(pc);
      }
    } catch (e) {
      const failedCall = callRef.current;
      if (failedCall) {
        try { await request(`/communications/calls/${failedCall.call_id}`, { method: 'PATCH', body: JSON.stringify({ action: 'failed' }) }); } catch { /* close local media even if the API is offline */ }
      }
      finishCall('Call could not connect');
      setError(e instanceof Error ? e.message : 'Could not accept call');
    }
  }

  async function rejectCall() {
    if (!incoming) return;
    try {
      await request(`/communications/calls/${incoming.call_id}`, { method: 'PATCH', body: JSON.stringify({ action: 'reject' }) });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not decline call'); }
    setIncoming(null);
    setCallStatus('Call declined');
  }

  async function endCall() {
    const current = callRef.current || incoming;
    if (current) {
      sendSignal({ type: 'hangup', call_id: current.call_id });
      try {
        await request(`/communications/calls/${current.call_id}`, {
          method: 'PATCH', body: JSON.stringify({ action: 'end' }),
        });
      } catch { /* local media still needs to stop if network is lost */ }
    }
    finishCall('Call ended');
  }

  async function changeAvailability(value: string) {
    try {
      const data = await request('/communications/availability', { method: 'PATCH', body: JSON.stringify({ status: value }) });
      setAvailability(data.status);
    } catch (e) { setError(e instanceof Error ? e.message : 'Availability could not be updated'); }
  }

  function toggleMute() {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
  }
  function toggleCamera() {
    const next = !cameraOn;
    localStreamRef.current?.getVideoTracks().forEach(track => { track.enabled = next; });
    setCameraOn(next);
  }

  const eligibleAppointments = appointments.filter(item => {
    if (role === 'patient') return item.patient_id && ['scheduled', 'confirmed', 'completed', 'cancelled'].includes(item.status);
    return item.doctor_id && ['scheduled', 'confirmed', 'completed', 'cancelled'].includes(item.status);
  }).sort((a, b) => new Date(b.start_at).getTime() - new Date(a.start_at).getTime());
  const activeCall = call || incoming;
  const callPeerName = active ? active.peer_name : 'CarePoint participant';

  return (
    <section className="cc-center">
      <div className="cc-heading">
        <div><span className="cc-eyebrow">CAREPOINT SECURE COMMUNICATION</span><h1>Messages &amp; Consultations</h1><p>Private conversations and appointment-based consultations with your clinic team.</p></div>
        <div className={socketReady ? 'cc-live cc-online' : 'cc-live'}>{socketReady ? <Wifi size={15}/> : <WifiOff size={15}/>} {socketReady ? 'Live connection' : 'Connecting…'}</div>
      </div>
      {error && <div className="cc-error" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss"><X size={15}/></button></div>}
      {role === 'doctor' && (
        <div className="cc-availability">
          <div><strong>Call availability</strong><small>Online status and call availability are separate.</small></div>
          <select value={availability} onChange={e => void changeAvailability(e.target.value)} aria-label="Call availability">
            <option value="available">Available for calls</option><option value="busy">Busy</option><option value="unavailable">Unavailable</option>
          </select>
        </div>
      )}
      <div className="cc-layout">
        <aside className="cc-list-panel">
          <div className="cc-list-head"><div><h2>Your conversations</h2><p>{conversations.length} saved {conversations.length === 1 ? 'conversation' : 'conversations'}</p></div><MessageCircle size={20}/></div>
          {eligibleAppointments.length > 0 && (
            <label className="cc-start-chat">Start from an appointment
              <select defaultValue="" onChange={e => { if (e.target.value) void openAppointmentConversation(Number(e.target.value)); e.currentTarget.value = ''; }}>
                <option value="">Choose an appointment…</option>
                {eligibleAppointments.map(item => <option key={item.appointment_id} value={item.appointment_id}>#{item.appointment_id} · {when(item.start_at)} · {item.status}</option>)}
              </select>
            </label>
          )}
          {loading ? <div className="cc-empty">Loading conversations…</div> : conversations.length === 0 ? (
            <div className="cc-empty"><MessageCircle size={28}/><strong>No conversations yet</strong><p>Open a conversation from one of your appointments to contact the assigned doctor.</p></div>
          ) : conversations.map(item => (
            <button key={item.conversation_id} className={`cc-conversation ${active?.conversation_id === item.conversation_id ? 'selected' : ''}`} onClick={() => { setActive(item); setError(''); }}>
              <span className="cc-avatar">{item.peer_name.replace(/^Dr\.\s*/, '').split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
              <span className="cc-conversation-copy"><strong>{item.peer_name}</strong><small>{!item.peer_user_active ? 'Account not set up' : item.peer_online ? 'Online' : 'Offline'}{role === 'patient' ? ` · Calls ${item.doctor_call_status}` : ''}</small><span>{item.last_message?.body || 'Start your conversation'}</span></span>
              <span className="cc-conversation-meta">{item.unread_count > 0 && <b>{item.unread_count}</b>}<small>{item.last_message ? new Date(item.last_message.created_at).toLocaleDateString() : ''}</small></span>
            </button>
          ))}
          <div className="cc-privacy-note"><ShieldCheck size={16}/><span>Only you and your assigned doctor can access this conversation.</span></div>
        </aside>
        <section className="cc-chat-panel">
          {!active ? <div className="cc-chat-empty"><MessageCircle size={38}/><h2>Select a conversation</h2><p>Choose a doctor or open a conversation from an appointment.</p></div> : (
            <>
              <header className="cc-chat-header">
                <button className="cc-back" onClick={() => setActive(null)} aria-label="Back to conversations"><ArrowLeft size={18}/></button>
                <span className="cc-avatar">{active.peer_name.replace(/^Dr\.\s*/, '').split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
                <div className="cc-chat-person"><strong>{active.peer_name}</strong><small>{!active.peer_user_active ? 'Doctor account is not configured' : active.peer_online ? 'Online now' : 'Usually replies through CarePoint'}{role === 'patient' ? ` · Calls ${active.doctor_call_status}` : ''}</small></div>
                <div className="cc-call-actions">
                  <button title="Voice call" aria-label="Start voice call" disabled={!active.peer_user_active || active.appointment_status !== 'confirmed' || active.doctor_call_status !== 'available'} onClick={() => void startCall('voice')}><Phone size={17}/></button>
                  <button title="Video call" aria-label="Start video call" disabled={!active.peer_user_active || active.appointment_status !== 'confirmed' || active.doctor_call_status !== 'available'} onClick={() => void startCall('video')}><Video size={17}/></button>
                </div>
              </header>
              <div className="cc-appointment-strip"><Clock3 size={15}/><span>{active.appointment_status ? `Appointment #${active.appointment_id} · ${active.appointment_status}` : 'Conversation history'}</span><small>Messages remain saved</small></div>
              {active.appointment_status !== 'confirmed' && <div className="cc-call-rule">Voice and video calls are enabled only during a confirmed appointment window. You can always send a message.</div>}
              <div className="cc-message-list">
                {messages.length === 0 ? <div className="cc-empty-chat"><MessageCircle size={24}/><strong>Start a secure conversation</strong><span>Send a message to your {active.peer_role}.</span></div> : messages.map(item => {
                  const own = item.sender_user_id === userId;
                  return <div key={item.message_id} className={`cc-message-row ${own ? 'own' : ''}`}><div className="cc-message-bubble"><p>{item.body}</p><small>{new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{own && (item.read_at ? <CheckCheck size={13}/> : item.delivered_at ? <CheckCheck size={13}/> : <Check size={13}/>)}</small></div></div>;
                })}
              </div>
              <form className="cc-composer" onSubmit={sendMessage}><input value={draft} onChange={e => setDraft(e.target.value)} maxLength={4000} placeholder={active.peer_user_active ? 'Write a secure message…' : 'Doctor login is not configured yet'} aria-label="Message" disabled={!active.peer_user_active} /><button type="submit" disabled={!active.peer_user_active || !draft.trim() || sending}><Send size={17}/><span>{sending ? 'Sending' : 'Send'}</span></button></form>
              {callHistory.length > 0 && <div className="cc-call-history"><strong>Recent calls</strong>{callHistory.slice(0, 6).map(item => <div key={item.call_id}><span className={item.status === 'missed' || item.status === 'rejected' || item.status === 'failed' ? 'missed' : ''}>{item.mode === 'video' ? 'Video' : 'Voice'} · {item.status.replace('_', ' ')}</span><small>{when(item.started_at)}{item.duration_seconds ? ` · \${duration(item.duration_seconds)}` : ''}</small></div>)}</div>}
              <div className="cc-emergency">CarePoint messaging is not an emergency service. If you need urgent medical help, contact local emergency services.</div>
            </>
          )}
        </section>
      </div>
      {activeCall && (
        <div className="cc-call-overlay" role="dialog" aria-modal="true" aria-label="CarePoint call">
          <div className={`cc-call-window ${activeCall.mode === 'video' ? 'video-call' : ''}`}>
            <div className="cc-call-top"><span>{activeCall.mode === 'video' ? <Video size={16}/> : <Phone size={16}/>} {incoming ? 'Incoming call' : call?.status === 'ringing' ? 'Calling' : 'Consultation'}</span><button onClick={() => void endCall()} aria-label="Close call"><X size={18}/></button></div>
            <div className="cc-call-stage">
              <video ref={remoteVideoRef} autoPlay playsInline className={activeCall.mode === 'video' && remoteHasVideo ? 'cc-remote-video visible' : 'cc-remote-video'} />
              <audio ref={remoteAudioRef} autoPlay />
              {activeCall.mode === 'video' && <video ref={localVideoRef} autoPlay muted playsInline className="cc-local-video"/>}
              {(!remoteHasVideo || activeCall.mode === 'voice') && <div className="cc-call-avatar"><span>{callPeerName.replace(/^Dr\.\s*/, '').split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span><strong>{callPeerName}</strong><small>{incoming ? 'is calling you' : callStatus || 'Connecting securely…'}</small></div>}
            </div>
            <div className="cc-call-footer"><div className="cc-call-timer">{call?.accepted_at ? duration(seconds) : callStatus || 'Ringing…'}{!turnConfigured && <small>Relay service not configured</small>}</div>
              {incoming ? <><button className="cc-accept" onClick={() => void acceptCall()}><PhoneCall size={17}/> Accept</button><button className="cc-decline" onClick={() => void rejectCall()}><PhoneOff size={17}/> Decline</button></> : <>
                <button className={muted ? 'active' : ''} onClick={toggleMute} title="Mute microphone">{muted ? <MicOff size={18}/> : <Mic size={18}/>}</button>
                {activeCall.mode === 'video' && <button className={!cameraOn ? 'active' : ''} onClick={toggleCamera} title="Toggle camera">{cameraOn ? <Video size={18}/> : <VideoOff size={18}/>}</button>}
                <button className="cc-decline" onClick={() => void endCall()} title="End call"><PhoneOff size={18}/></button>
              </>}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
