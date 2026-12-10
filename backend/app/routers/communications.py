import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal, get_db
from app.models import (
    Appointment, CallEvent, CallSession, Conversation, Doctor, DoctorCallAvailability,
    Message, Notification, Patient, User,
)
from app.security import decode_access_token, get_current_user

router = APIRouter(prefix="/communications", tags=["Patient–Doctor Communication"])
CLINIC_TZ = timezone(timedelta(hours=5))
CALL_WINDOW_GRACE = timedelta(minutes=15)
CALL_RING_SECONDS = 45


class ConversationCreate(BaseModel):
    appointment_id: int


class MessageCreate(BaseModel):
    body: str = Field(min_length=1, max_length=4000)


class CallCreate(BaseModel):
    conversation_id: int
    mode: str = Field(pattern="^(voice|video)$")


class CallUpdate(BaseModel):
    action: str = Field(pattern="^(accept|reject|end|failed)$")


class AvailabilityUpdate(BaseModel):
    status: str = Field(pattern="^(available|busy|unavailable)$")


class ConnectionHub:
    def __init__(self):
        self.connections: dict[int, set[WebSocket]] = {}

    async def connect(self, user_id: int, websocket: WebSocket):
        await websocket.accept()
        self.connections.setdefault(user_id, set()).add(websocket)

    def disconnect(self, user_id: int, websocket: WebSocket):
        sockets = self.connections.get(user_id)
        if sockets:
            sockets.discard(websocket)
            if not sockets:
                self.connections.pop(user_id, None)

    def is_online(self, user_id: int) -> bool:
        return bool(self.connections.get(user_id))

    async def send_user(self, user_id: int, payload: dict[str, Any]):
        sockets = list(self.connections.get(user_id, set()))
        for socket in sockets:
            try:
                await socket.send_json(payload)
            except Exception:
                self.disconnect(user_id, socket)


hub = ConnectionHub()


def _user_for_patient(db: Session, patient_id: int) -> User | None:
    return db.scalar(select(User).where(User.patient_id == patient_id, User.role == "patient", User.is_active.is_(True)))


def _user_for_doctor(db: Session, doctor_id: int) -> User | None:
    return db.scalar(select(User).where(User.doctor_id == doctor_id, User.role == "doctor", User.is_active.is_(True)))


def _conversation_access(db: Session, conversation_id: int, user: User) -> tuple[Conversation, User]:
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if user.role == "patient" and user.patient_id == conversation.patient_id:
        peer = _user_for_doctor(db, conversation.doctor_id)
    elif user.role == "doctor" and user.doctor_id == conversation.doctor_id:
        peer = _user_for_patient(db, conversation.patient_id)
    else:
        raise HTTPException(status_code=403, detail="You are not a participant in this conversation")
    if not peer:
        raise HTTPException(status_code=409, detail="The other participant does not have an active CarePoint login yet")
    return conversation, peer


def _conversation_json(db: Session, conversation: Conversation, user: User) -> dict:
    patient = db.get(Patient, conversation.patient_id)
    doctor = db.get(Doctor, conversation.doctor_id)
    if user.role == "patient":
        peer_name = f"Dr. {doctor.first_name} {doctor.last_name}" if doctor else "Clinic doctor"
        peer_role = "doctor"
        peer_user = _user_for_doctor(db, conversation.doctor_id)
    else:
        peer_name = f"{patient.first_name} {patient.last_name}" if patient else "Patient"
        peer_role = "patient"
        peer_user = _user_for_patient(db, conversation.patient_id)
    linked_appointment = db.get(Appointment, conversation.appointment_id) if conversation.appointment_id else None
    call_availability = db.get(DoctorCallAvailability, conversation.doctor_id)
    last_message = db.scalar(
        select(Message).where(Message.conversation_id == conversation.conversation_id)
        .order_by(Message.created_at.desc(), Message.message_id.desc()).limit(1)
    )
    unread_count = len(db.scalars(
        select(Message.message_id).where(
            Message.conversation_id == conversation.conversation_id,
            Message.sender_user_id != user.user_id,
            Message.read_at.is_(None),
        )
    ).all())
    return {
        "conversation_id": conversation.conversation_id,
        "patient_id": conversation.patient_id,
        "doctor_id": conversation.doctor_id,
        "appointment_id": conversation.appointment_id,
        "peer_name": peer_name,
        "peer_role": peer_role,
        "peer_user_active": bool(peer_user),
        "peer_online": bool(peer_user and hub.is_online(peer_user.user_id)),
        "doctor_call_status": call_availability.status if call_availability else "available",
        "unread_count": unread_count,
        "last_message": ({
            "body": last_message.body,
            "created_at": last_message.created_at,
            "sender_user_id": last_message.sender_user_id,
        } if last_message else None),
        "updated_at": conversation.updated_at,
        "appointment_status": linked_appointment.status if linked_appointment else None,
        "appointment_start_at": linked_appointment.start_at if linked_appointment else None,
        "appointment_end_at": linked_appointment.end_at if linked_appointment else None,
    }


def _message_json(message: Message) -> dict:
    return {
        "message_id": message.message_id,
        "conversation_id": message.conversation_id,
        "sender_user_id": message.sender_user_id,
        "body": message.body,
        "created_at": message.created_at,
        "delivered_at": message.delivered_at,
        "read_at": message.read_at,
    }


def _call_json(call: CallSession) -> dict:
    return {
        "call_id": call.call_id,
        "conversation_id": call.conversation_id,
        "initiator_user_id": call.initiator_user_id,
        "recipient_user_id": call.recipient_user_id,
        "mode": call.mode,
        "status": call.status,
        "started_at": call.started_at,
        "accepted_at": call.accepted_at,
        "ended_at": call.ended_at,
        "duration_seconds": call.duration_seconds,
        "end_reason": call.end_reason,
    }


def _assert_call_window(db: Session, conversation: Conversation):
    appointment = db.get(Appointment, conversation.appointment_id) if conversation.appointment_id else None
    if not appointment or appointment.status != "confirmed":
        raise HTTPException(status_code=403, detail="Voice and video calls are available only for a confirmed appointment")
    now = datetime.now(timezone.utc)
    if now < appointment.start_at - CALL_WINDOW_GRACE or now > appointment.end_at + CALL_WINDOW_GRACE:
        raise HTTPException(
            status_code=403,
            detail="Calls are available from 15 minutes before until 15 minutes after the confirmed appointment",
        )


def _record_event(db: Session, call_id: int, actor_id: int | None, event_type: str):
    db.add(CallEvent(call_id=call_id, actor_user_id=actor_id, event_type=event_type))


@router.get("/ice-config")
def ice_config(user: User = Depends(get_current_user)):
    if user.role not in {"patient", "doctor"}:
        raise HTTPException(status_code=403, detail="Only patients and doctors can use call configuration")
    servers: list[dict[str, Any]] = [{"urls": ["stun:stun.l.google.com:19302"]}]
    turn_urls = [url.strip() for url in settings.turn_urls.split(",") if url.strip()]
    configured = bool(turn_urls and settings.turn_username and settings.turn_credential)
    if configured:
        servers.append({
            "urls": turn_urls,
            "username": settings.turn_username,
            "credential": settings.turn_credential,
        })
    return {"ice_servers": servers, "turn_configured": configured}


@router.get("/conversations")
def list_conversations(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role == "patient" and user.patient_id:
        rows = db.scalars(select(Conversation).where(Conversation.patient_id == user.patient_id)
                          .order_by(Conversation.updated_at.desc())).all()
    elif user.role == "doctor" and user.doctor_id:
        rows = db.scalars(select(Conversation).where(Conversation.doctor_id == user.doctor_id)
                          .order_by(Conversation.updated_at.desc())).all()
    else:
        raise HTTPException(status_code=403, detail="Only patients and assigned doctors can use private communication")
    return [_conversation_json(db, row, user) for row in rows]


@router.post("/conversations", status_code=201)
def open_conversation(payload: ConversationCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role not in {"patient", "doctor"}:
        raise HTTPException(status_code=403, detail="Only patients and doctors can start a conversation")
    appointment = db.get(Appointment, payload.appointment_id)
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if user.role == "patient" and user.patient_id != appointment.patient_id:
        raise HTTPException(status_code=403, detail="This appointment does not belong to your account")
    if user.role == "doctor" and user.doctor_id != appointment.doctor_id:
        raise HTTPException(status_code=403, detail="This appointment is not assigned to you")
    if appointment.status == "no_show":
        raise HTTPException(status_code=409, detail="A conversation cannot be started from a no-show appointment")
    conversation = db.scalar(select(Conversation).where(
        Conversation.patient_id == appointment.patient_id,
        Conversation.doctor_id == appointment.doctor_id,
    ))
    if not conversation:
        conversation = Conversation(
            patient_id=appointment.patient_id,
            doctor_id=appointment.doctor_id,
            appointment_id=appointment.appointment_id,
        )
        db.add(conversation)
    else:
        conversation.appointment_id = appointment.appointment_id
    try:
        db.commit()
        db.refresh(conversation)
    except IntegrityError:
        db.rollback()
        conversation = db.scalar(select(Conversation).where(
            Conversation.patient_id == appointment.patient_id,
            Conversation.doctor_id == appointment.doctor_id,
        ))
        if not conversation:
            raise HTTPException(status_code=409, detail="Could not open this conversation")
    return _conversation_json(db, conversation, user)


@router.get("/conversations/{conversation_id}/messages")
def list_messages(
    conversation_id: int,
    limit: int = Query(default=100, ge=1, le=200),
    before_id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    conversation, _ = _conversation_access(db, conversation_id, user)
    query = select(Message).where(Message.conversation_id == conversation_id)
    if before_id:
        query = query.where(Message.message_id < before_id)
    rows = db.scalars(query.order_by(Message.created_at.desc(), Message.message_id.desc()).limit(limit)).all()
    unread_ids = [row.message_id for row in rows if row.sender_user_id != user.user_id and row.read_at is None]
    if unread_ids:
        db.execute(update(Message).where(Message.message_id.in_(unread_ids)).values(delivered_at=func.coalesce(Message.delivered_at, datetime.now(timezone.utc)), read_at=datetime.now(timezone.utc)))
        db.commit()
        for row in rows:
            if row.message_id in unread_ids:
                row.read_at = datetime.now(timezone.utc)
    return [_message_json(row) for row in reversed(rows)]


@router.get("/conversations/{conversation_id}/calls")
def list_call_history(conversation_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _conversation_access(db, conversation_id, user)
    rows = db.scalars(select(CallSession).where(CallSession.conversation_id == conversation_id)
                      .order_by(CallSession.started_at.desc()).limit(50)).all()
    return [_call_json(row) for row in rows]


@router.post("/conversations/{conversation_id}/messages", status_code=201)
async def send_message(
    conversation_id: int,
    payload: MessageCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    conversation, peer = _conversation_access(db, conversation_id, user)
    body = payload.body.strip()
    if not body:
        raise HTTPException(status_code=422, detail="Message cannot be empty")
    message = Message(
        conversation_id=conversation_id,
        sender_user_id=user.user_id,
        body=body,
        delivered_at=datetime.now(timezone.utc) if hub.is_online(peer.user_id) else None,
    )
    db.add(message)
    conversation.updated_at = datetime.now(timezone.utc)
    db.add(Notification(
        user_id=peer.user_id,
        appointment_id=conversation.appointment_id,
        title="New CarePoint message",
        message="You have a new secure message. Sign in to view it.",
        notification_type="message",
    ))
    db.commit()
    db.refresh(message)
    response = _message_json(message)
    await hub.send_user(peer.user_id, {"type": "new_message", "conversation_id": conversation_id, "message": response})
    return response


@router.get("/availability")
def get_availability(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role != "doctor" or not user.doctor_id:
        raise HTTPException(status_code=403, detail="Only doctors can view call availability")
    row = db.get(DoctorCallAvailability, user.doctor_id)
    return {"status": row.status if row else "available", "online": hub.is_online(user.user_id)}


@router.patch("/availability")
async def set_availability(payload: AvailabilityUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role != "doctor" or not user.doctor_id:
        raise HTTPException(status_code=403, detail="Only doctors can change call availability")
    row = db.get(DoctorCallAvailability, user.doctor_id)
    if row:
        row.status = payload.status
    else:
        row = DoctorCallAvailability(doctor_id=user.doctor_id, status=payload.status)
        db.add(row)
    db.commit()
    return {"status": row.status, "online": hub.is_online(user.user_id)}


@router.post("/calls", status_code=201)
async def start_call(payload: CallCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    conversation, peer = _conversation_access(db, payload.conversation_id, user)
    _assert_call_window(db, conversation)
    doctor = db.get(DoctorCallAvailability, conversation.doctor_id)
    if doctor and doctor.status != "available":
        raise HTTPException(status_code=409, detail=f"The doctor is currently {doctor.status}; please send a message instead")
    now = datetime.now(timezone.utc)
    stale = db.scalars(select(CallSession).where(
        CallSession.conversation_id == conversation.conversation_id,
        CallSession.status == "ringing",
        CallSession.started_at < now - timedelta(seconds=CALL_RING_SECONDS),
    )).all()
    for expired in stale:
        expired.status = "missed"
        expired.ended_at = now
        expired.end_reason = "no_answer"
        _record_event(db, expired.call_id, None, "missed")
        db.add(Notification(
            user_id=expired.initiator_user_id,
            title="Missed CarePoint call",
            message="The other participant did not answer. You can send a message in the conversation.",
            notification_type="call",
        ))
    if stale:
        db.flush()
    active = db.scalar(select(CallSession).where(
        CallSession.conversation_id == conversation.conversation_id,
        CallSession.status.in_(["ringing", "accepted"]),
    ))
    if active:
        raise HTTPException(status_code=409, detail="There is already an active call for this conversation")
    doctor_user_id = user.user_id if user.role == "doctor" else peer.user_id
    doctor_sessions = db.scalars(select(CallSession).where(
        CallSession.status.in_(["ringing", "accepted"]),
        or_(CallSession.initiator_user_id == doctor_user_id, CallSession.recipient_user_id == doctor_user_id),
    )).all()
    for previous in doctor_sessions:
        expired_ring = previous.status == "ringing" and previous.started_at < now - timedelta(seconds=CALL_RING_SECONDS)
        abandoned_call = previous.status == "accepted" and previous.accepted_at and previous.accepted_at < now - timedelta(hours=4)
        if expired_ring or abandoned_call:
            previous.status = "missed" if expired_ring else "ended"
            previous.ended_at = now
            previous.end_reason = "no_answer" if expired_ring else "stale_session"
            if previous.accepted_at:
                previous.duration_seconds = max(0, int((now - previous.accepted_at).total_seconds()))
            _record_event(db, previous.call_id, None, "missed" if expired_ring else "ended")
            db.add(Notification(
                user_id=previous.initiator_user_id,
                title="Call session closed",
                message="A previous call session has ended. You can continue by sending a message.",
                notification_type="call",
            ))
        else:
            raise HTTPException(status_code=409, detail="The doctor already has an active call. Please send a message instead.")
    if doctor_sessions:
        db.flush()
    call = CallSession(
        conversation_id=conversation.conversation_id,
        initiator_user_id=user.user_id,
        recipient_user_id=peer.user_id,
        mode=payload.mode,
        status="ringing",
    )
    db.add(call)
    db.flush()
    _record_event(db, call.call_id, user.user_id, "ringing")
    db.add(Notification(
        user_id=peer.user_id,
        appointment_id=conversation.appointment_id,
        title=f"Incoming {payload.mode} call",
        message="A CarePoint user is calling through CarePoint. Open Communications to respond.",
        notification_type="call",
    ))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Another call has just started for this conversation") from exc
    db.refresh(call)
    call_data = _call_json(call)
    await hub.send_user(peer.user_id, {"type": "incoming_call", "call": call_data})
    asyncio.create_task(_expire_ringing_call(call.call_id))
    return call_data


async def _expire_ringing_call(call_id: int):
    await asyncio.sleep(CALL_RING_SECONDS)
    db = SessionLocal()
    try:
        call = db.get(CallSession, call_id)
        if not call or call.status != "ringing":
            return
        call.status = "missed"
        call.ended_at = datetime.now(timezone.utc)
        call.end_reason = "no_answer"
        _record_event(db, call.call_id, None, "missed")
        db.add(Notification(
            user_id=call.initiator_user_id,
            title="Missed CarePoint call",
            message="The other participant did not answer. You can send a message in the conversation.",
            notification_type="call",
        ))
        db.commit()
        await hub.send_user(call.initiator_user_id, {"type": "call_missed", "call_id": call.call_id})
        await hub.send_user(call.recipient_user_id, {"type": "call_missed", "call_id": call.call_id})
    finally:
        db.close()


@router.patch("/calls/{call_id}")
async def update_call(
    call_id: int,
    payload: CallUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    call = db.get(CallSession, call_id)
    if not call:
        raise HTTPException(status_code=404, detail="Call not found")
    if user.user_id not in {call.initiator_user_id, call.recipient_user_id}:
        raise HTTPException(status_code=403, detail="You are not a participant in this call")
    now = datetime.now(timezone.utc)
    if payload.action == "accept":
        if user.user_id != call.recipient_user_id or call.status != "ringing":
            raise HTTPException(status_code=409, detail="This call can no longer be accepted")
        conversation = db.get(Conversation, call.conversation_id)
        _assert_call_window(db, conversation)
        doctor_user = _user_for_doctor(db, conversation.doctor_id)
        if doctor_user:
            other_active = db.scalar(select(CallSession).where(
                CallSession.call_id != call.call_id,
                CallSession.status.in_(["ringing", "accepted"]),
                or_(CallSession.initiator_user_id == doctor_user.user_id, CallSession.recipient_user_id == doctor_user.user_id),
            ))
            if other_active:
                raise HTTPException(status_code=409, detail="The doctor is already in another call")
        doctor_status = db.get(DoctorCallAvailability, conversation.doctor_id)
        if doctor_status and doctor_status.status != "available":
            raise HTTPException(status_code=409, detail=f"The doctor is currently {doctor_status.status}")
        call.status = "accepted"
        call.accepted_at = now
        _record_event(db, call.call_id, user.user_id, "accepted")
    elif payload.action == "reject":
        if user.user_id != call.recipient_user_id or call.status != "ringing":
            raise HTTPException(status_code=409, detail="This call cannot be rejected now")
        call.status = "rejected"
        call.ended_at = now
        call.end_reason = "declined"
        _record_event(db, call.call_id, user.user_id, "rejected")
    else:
        if call.status not in {"ringing", "accepted"}:
            return _call_json(call)
        call.status = "failed" if payload.action == "failed" else "ended"
        call.ended_at = now
        call.end_reason = payload.action
        if call.accepted_at:
            call.duration_seconds = max(0, int((now - call.accepted_at).total_seconds()))
        _record_event(db, call.call_id, user.user_id, call.status)
    db.commit()
    db.refresh(call)
    peer_id = call.recipient_user_id if user.user_id == call.initiator_user_id else call.initiator_user_id
    await hub.send_user(peer_id, {"type": "call_state", "call": _call_json(call)})
    return _call_json(call)


@router.get("/calls/incoming")
def incoming_calls(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [_call_json(row) for row in db.scalars(select(CallSession).where(
        CallSession.recipient_user_id == user.user_id,
        CallSession.status == "ringing",
        CallSession.started_at >= datetime.now(timezone.utc) - timedelta(seconds=CALL_RING_SECONDS),
    ).order_by(CallSession.started_at.desc())).all()]


@router.websocket("/ws")
async def communications_socket(websocket: WebSocket):
    offered_protocols = [part.strip() for part in websocket.headers.get("sec-websocket-protocol", "").split(",")]
    auth_protocol = next((part[5:] for part in offered_protocols if part.startswith("auth.")), None)
    if not auth_protocol:
        await websocket.close(code=4401)
        return
    try:
        claims = decode_access_token(auth_protocol)
        user_id = int(claims["sub"])
    except Exception:
        await websocket.close(code=4401)
        return
    db = SessionLocal()
    user = db.get(User, user_id)
    if not user or not user.is_active or user.role not in {"patient", "doctor"}:
        db.close()
        await websocket.close(code=4403)
        return
    await hub.connect(user_id, websocket)
    try:
        await websocket.send_json({"type": "ready"})
        while True:
            event = await websocket.receive_json()
            event_type = event.get("type")
            if event_type not in {"offer", "answer", "ice_candidate", "hangup"}:
                continue
            try:
                call_id = int(event.get("call_id"))
            except (TypeError, ValueError):
                continue
            db.expire_all()
            call = db.get(CallSession, call_id)
            if not call or user_id not in {call.initiator_user_id, call.recipient_user_id}:
                continue
            if event_type == "answer" and call.status != "accepted":
                continue
            peer_id = call.recipient_user_id if user_id == call.initiator_user_id else call.initiator_user_id
            forwarded = {"type": event_type, "call_id": call_id}
            if event_type in {"offer", "answer"}:
                sdp = event.get("sdp")
                if isinstance(sdp, dict) and isinstance(sdp.get("sdp"), str) and len(sdp["sdp"]) <= 100_000:
                    forwarded["sdp"] = sdp
                else:
                    continue
            elif event_type == "ice_candidate":
                candidate = event.get("candidate")
                if isinstance(candidate, dict) and len(str(candidate)) <= 8_000:
                    forwarded["candidate"] = candidate
                else:
                    continue
            await hub.send_user(peer_id, forwarded)
    except WebSocketDisconnect:
        pass
    except Exception:
        try:
            await websocket.close(code=1011)
        except Exception:
            pass
    finally:
        hub.disconnect(user_id, websocket)
        db.close()
