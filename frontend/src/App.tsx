import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Activity, CalendarDays, Clock3, LayoutDashboard, Plus, RefreshCw, Search, Stethoscope, Users } from 'lucide-react';

const API = 'http://localhost:8011/api/v1';
type Doctor = { doctor_id: number; first_name: string; last_name: string; email: string; is_active: boolean };
type Patient = { patient_id: number; first_name: string; last_name: string; phone: string; email: string | null };
type Appointment = { appointment_id: number; patient_id: number; doctor_id: number; start_at: string; end_at: string; status: string; reason: string | null };
type Slot = { start_at: string; end_at: string; slot_minutes: number };
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };

export default function App() {
  const [section, setSection] = useState('Overview');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [patientForm, setPatientForm] = useState({ first_name: '', last_name: '', phone: '', email: '', date_of_birth: '' });
  const [doctorId, setDoctorId] = useState('');
  const [patientId, setPatientId] = useState('');
  const [bookingDate, setBookingDate] = useState(localDate());
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotStart, setSlotStart] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const responses = await Promise.all([fetch(`${API}/doctors`), fetch(`${API}/patients`), fetch(`${API}/appointments`)]);
      if (responses.some(r => !r.ok)) throw new Error('API unavailable. Start the clinic backend and PostgreSQL database.');
      const [d, p, a] = await Promise.all(responses.map(r => r.json()));
      setDoctors(d); setPatients(p); setAppointments(a);
      if (!doctorId && d.length) setDoctorId(String(d[0].doctor_id));
      if (!patientId && p.length) setPatientId(String(p[0].patient_id));
      setNotice('');
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Connection error'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!doctorId || !bookingDate) { setSlots([]); return; }
    let active = true;
    fetch(`${API}/appointments/available-slots?doctor_id=${doctorId}&appointment_date=${bookingDate}`)
      .then(async r => { if (!r.ok) throw new Error('Could not load available slots'); return r.json(); })
      .then((data: Slot[]) => { if (active) { setSlots(data); setSlotStart(''); } })
      .catch(e => { if (active) { setSlots([]); setNotice(e.message); } });
    return () => { active = false; };
  }, [doctorId, bookingDate]);

  const filtered = useMemo(() => patients.filter(p => `${p.first_name} ${p.last_name} ${p.phone}`.toLowerCase().includes(query.toLowerCase())), [patients, query]);
  const upcoming = appointments.filter(a => new Date(a.start_at) >= new Date() && ['scheduled', 'confirmed'].includes(a.status));
  const stats = [['Total patients', patients.length, Users], ['Active doctors', doctors.length, Stethoscope], ['Appointments', appointments.length, CalendarDays], ['Upcoming', upcoming.length, Clock3]] as const;

  async function submitPatient(e: FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      const response = await fetch(`${API}/patients`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...patientForm, email: patientForm.email || null, date_of_birth: patientForm.date_of_birth || null }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not register patient');
      setPatientForm({ first_name: '', last_name: '', phone: '', email: '', date_of_birth: '' });
      await load(); setPatientId(String(data.patient_id)); setNotice('Patient registered successfully.');
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Patient registration failed'); }
    finally { setSaving(false); }
  }
  async function submitBooking(e: FormEvent) {
    e.preventDefault();
    const selected = slots.find(s => s.start_at === slotStart);
    if (!selected) { setNotice('Select an available time slot first.'); return; }
    setSaving(true);
    try {
      const response = await fetch(`${API}/appointments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ patient_id: Number(patientId), doctor_id: Number(doctorId), start_at: selected.start_at, end_at: selected.end_at, reason: reason || null }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Booking failed');
      setReason(''); setSlotStart(''); await load(); setNotice(`Appointment APT-${String(data.appointment_id).padStart(5,'0')} created.`);
      const responseSlots = await fetch(`${API}/appointments/available-slots?doctor_id=${doctorId}&appointment_date=${bookingDate}`);
      if (responseSlots.ok) setSlots(await responseSlots.json());
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Booking failed'); }
    finally { setSaving(false); }
  }
  async function changeStatus(id: number, status: string) {
    try {
      const response = await fetch(`${API}/appointments/${id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.detail || 'Status update failed');
      await load(); setNotice(`Appointment status updated to ${status}.`);
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Status update failed'); }
  }

  return <div className="shell">
    <aside className="sidebar"><div className="brand"><div className="mark"><Activity /></div><div><b>CarePoint</b><small>CLINIC MANAGEMENT</small></div></div><label>WORKSPACE</label>
      {['Overview','Appointments','Patients','Doctors'].map((x,i) => { const icons=[LayoutDashboard,CalendarDays,Users,Stethoscope], Icon=icons[i]; return <button className={`nav ${section===x?'active':''}`} onClick={()=>setSection(x)} key={x}><Icon size={18}/>{x}</button>; })}
      <div className="side-foot">● LOCAL DEVELOPMENT<small>POSTGRESQL • FASTAPI • REACT</small></div>
    </aside>
    <main><header><div><small>CLINIC OPERATIONS</small><h1>{section}</h1></div><button className="refresh" onClick={()=>void load()}><RefreshCw size={14}/> Refresh data</button></header>
      {notice && <div className="notice">{notice}<button onClick={()=>setNotice('')}>Dismiss</button></div>}
      {section==='Overview' && <><section className="hero"><small>MONITOR YOUR CLINIC</small><h2>Clinic operations at a glance</h2><p>Patient records, medical staff and appointment activity.</p></section><div className="stats">{stats.map(([label,value,Icon])=><article className="stat" key={label}><Icon/><span>{label}</span><b>{loading?'—':value}</b></article>)}</div><section className="panel"><h3>Upcoming appointments</h3><p>Scheduled and confirmed visits</p><AppointmentTable rows={upcoming.slice(0,8)} patients={patients} doctors={doctors} onStatus={changeStatus}/></section></>}
      {section==='Appointments' && <><section className="panel"><h3>Book an appointment</h3><p>Choose a patient, doctor, date and an available slot. Times are shown in Asia/Dushanbe.</p>
        {(!patients.length || !doctors.length) ? <div className="empty">Register a patient and make sure at least one active doctor exists before booking.</div> : <form className="booking-form" onSubmit={submitBooking}>
          <label>Patient<select required value={patientId} onChange={e=>setPatientId(e.target.value)}>{patients.map(p=><option value={p.patient_id} key={p.patient_id}>{p.first_name} {p.last_name} · #{p.patient_id}</option>)}</select></label>
          <label>Doctor<select required value={doctorId} onChange={e=>setDoctorId(e.target.value)}>{doctors.map(d=><option value={d.doctor_id} key={d.doctor_id}>Dr. {d.first_name} {d.last_name}</option>)}</select></label>
          <label>Date<input type="date" min={localDate()} required value={bookingDate} onChange={e=>setBookingDate(e.target.value)}/></label>
          <label>Available time<select required value={slotStart} onChange={e=>setSlotStart(e.target.value)}><option value="">Select a time</option>{slots.map(s=><option key={s.start_at} value={s.start_at}>{new Date(s.start_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dushanbe'})} · {s.slot_minutes} min</option>)}</select></label>
          <label className="wide">Reason for visit<input maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Optional appointment reason"/></label>
          <div className="form-actions"><span>{slots.length} available slot(s)</span><button className="primary" disabled={saving || !slotStart}>{saving?'Booking…':'Confirm appointment'}</button></div>
        </form>}
      </section><section className="panel"><h3>Appointment register</h3><p>All bookings and their current status</p><AppointmentTable rows={appointments} patients={patients} doctors={doctors} onStatus={changeStatus}/></section></>}
      {section==='Patients' && <><section className="panel"><h3>Register a patient</h3><p>Create a patient record before scheduling an appointment.</p><form className="booking-form" onSubmit={submitPatient}>
        <label>First name<input required maxLength={80} value={patientForm.first_name} onChange={e=>setPatientForm({...patientForm,first_name:e.target.value})}/></label>
        <label>Last name<input required maxLength={80} value={patientForm.last_name} onChange={e=>setPatientForm({...patientForm,last_name:e.target.value})}/></label>
        <label>Phone<input required maxLength={30} value={patientForm.phone} onChange={e=>setPatientForm({...patientForm,phone:e.target.value})}/></label>
        <label>Email<input type="email" value={patientForm.email} onChange={e=>setPatientForm({...patientForm,email:e.target.value})}/></label>
        <label>Date of birth<input type="date" max={localDate()} value={patientForm.date_of_birth} onChange={e=>setPatientForm({...patientForm,date_of_birth:e.target.value})}/></label>
        <div className="form-actions"><span>Required fields: first name, last name, phone</span><button className="primary" disabled={saving}><Plus size={15}/>{saving?'Saving…':'Register patient'}</button></div>
      </form></section><section className="panel"><div className="panel-head"><div><h3>Patient directory</h3><p>{patients.length} registered patients</p></div><div className="search"><Search size={16}/><input placeholder="Search patients" value={query} onChange={e=>setQuery(e.target.value)}/></div></div><table><thead><tr><th>PATIENT</th><th>PHONE</th><th>EMAIL</th><th>ID</th></tr></thead><tbody>{filtered.map(p=><tr key={p.patient_id}><td>{p.first_name} {p.last_name}</td><td>{p.phone}</td><td>{p.email||'—'}</td><td>#{p.patient_id}</td></tr>)}</tbody></table></section></>}
      {section==='Doctors' && <section className="panel"><h3>Medical team</h3><p>{doctors.length} active doctors</p><div className="doctor-grid">{doctors.map(d=><article className="doctor" key={d.doctor_id}><div className="avatar">{d.first_name[0]}{d.last_name[0]}</div><div><b>Dr. {d.first_name} {d.last_name}</b><small>{d.email}</small></div></article>)}</div></section>}
      <footer>CAREPOINT • CLINIC APPOINTMENT SYSTEM <span>BUILD 0.2</span></footer>
    </main>
  </div>;
}

function AppointmentTable({rows,patients,doctors,onStatus}:{rows:Appointment[];patients:Patient[];doctors:Doctor[];onStatus:(id:number,status:string)=>void}) {
  const pm=new Map(patients.map(p=>[p.patient_id,p])), dm=new Map(doctors.map(d=>[d.doctor_id,d]));
  return <div className="table-wrap"><table><thead><tr><th>BOOKING</th><th>PATIENT</th><th>DOCTOR</th><th>DATE & TIME</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{rows.map(a=>{const p=pm.get(a.patient_id),d=dm.get(a.doctor_id);return <tr key={a.appointment_id}><td>APT-{String(a.appointment_id).padStart(5,'0')}</td><td>{p?`${p.first_name} ${p.last_name}`:`Patient #${a.patient_id}`}</td><td>{d?`Dr. ${d.first_name} ${d.last_name}`:`Doctor #${a.doctor_id}`}</td><td>{new Date(a.start_at).toLocaleString([], {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dushanbe'})}</td><td><span className={`status ${a.status}`}>{a.status.replace('_',' ')}</span></td><td>{['scheduled','confirmed'].includes(a.status)?<div className="row-actions"><button onClick={()=>onStatus(a.appointment_id,'confirmed')} disabled={a.status==='confirmed'}>Confirm</button><button onClick={()=>onStatus(a.appointment_id,'cancelled')}>Cancel</button></div>:'—'}</td></tr>;})}</tbody></table>{rows.length===0&&<div className="empty">No appointment records found.</div>}</div>;
}
