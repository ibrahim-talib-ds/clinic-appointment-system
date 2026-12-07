from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Appointment, Doctor, DoctorAvailability, Patient
from app.schemas import AppointmentCreate, AppointmentRead, StatusUpdate

router=APIRouter(prefix="/appointments",tags=["Appointments"])



@router.get("/available-slots")
def available_slots(doctor_id: int, appointment_date: date = Query(...)):
    """Return unbooked slots for a doctor, using the clinic's Asia/Dushanbe timezone."""
    from app.database import SessionLocal
    from sqlalchemy import select
    tz = ZoneInfo("Asia/Dushanbe")
    with SessionLocal() as db:
        doctor = db.get(Doctor, doctor_id)
        if not doctor or not doctor.is_active:
            raise HTTPException(status_code=404, detail="Active doctor not found")
        schedules = db.scalars(select(DoctorAvailability).where(
            DoctorAvailability.doctor_id == doctor_id,
            DoctorAvailability.day_of_week == ((appointment_date.weekday() + 1) % 7),
            DoctorAvailability.is_active.is_(True)
        )).all()
        existing = db.scalars(select(Appointment).where(
            Appointment.doctor_id == doctor_id,
            Appointment.start_at < datetime.combine(appointment_date + timedelta(days=1), time.min, tzinfo=tz),
            Appointment.end_at > datetime.combine(appointment_date, time.min, tzinfo=tz),
            Appointment.status.in_(["scheduled", "confirmed"])
        )).all()
        slots = []
        for schedule in schedules:
            start = datetime.combine(appointment_date, schedule.start_time, tzinfo=tz)
            end = datetime.combine(appointment_date, schedule.end_time, tzinfo=tz)
            cursor = start
            while cursor + timedelta(minutes=schedule.slot_minutes) <= end:
                slot_end = cursor + timedelta(minutes=schedule.slot_minutes)
                if not any(cursor < appt.end_at and slot_end > appt.start_at for appt in existing):
                    slots.append({"start_at": cursor.isoformat(), "end_at": slot_end.isoformat(), "slot_minutes": schedule.slot_minutes})
                cursor = slot_end
        return sorted(slots, key=lambda item: item["start_at"])


@router.get("",response_model=list[AppointmentRead])
def list_appointments(limit:int=100,db:Session=Depends(get_db)):
    return db.scalars(select(Appointment).order_by(Appointment.start_at.desc()).limit(min(limit,500))).all()

@router.post("",response_model=AppointmentRead,status_code=201)
def create_appointment(payload:AppointmentCreate,db:Session=Depends(get_db)):
    if not db.get(Patient,payload.patient_id):
        raise HTTPException(status_code=404,detail="Patient not found")
    doctor=db.get(Doctor,payload.doctor_id)
    if not doctor or not doctor.is_active:
        raise HTTPException(status_code=404,detail="Active doctor not found")
    tz = ZoneInfo("Asia/Dushanbe")
    local_start = payload.start_at.astimezone(tz)
    local_end = payload.end_at.astimezone(tz)
    schedule = db.scalar(select(DoctorAvailability).where(
        DoctorAvailability.doctor_id == payload.doctor_id,
        DoctorAvailability.day_of_week == ((local_start.weekday() + 1) % 7),
        DoctorAvailability.is_active.is_(True),
        DoctorAvailability.start_time <= local_start.time().replace(tzinfo=None),
        DoctorAvailability.end_time >= local_end.time().replace(tzinfo=None),
        (DoctorAvailability.slot_minutes * 60) == (payload.end_at - payload.start_at).total_seconds()
    ))
    if not schedule:
        raise HTTPException(status_code=422,detail="Requested time does not match the doctor's available appointment slots")
    schedule_start = datetime.combine(local_start.date(), schedule.start_time, tzinfo=tz)
    elapsed_seconds = (local_start - schedule_start).total_seconds()
    if elapsed_seconds < 0 or elapsed_seconds % (schedule.slot_minutes * 60) != 0:
        raise HTTPException(status_code=422,detail="Appointment must start on a configured slot boundary")
    appointment=Appointment(**payload.model_dump(),status="scheduled")
    db.add(appointment)
    try:
        db.commit(); db.refresh(appointment)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409,detail="Booking conflict or database constraint violation") from exc
    return appointment

@router.patch("/{appointment_id}/status",response_model=AppointmentRead)
def update_status(appointment_id:int,payload:StatusUpdate,db:Session=Depends(get_db)):
    appointment=db.get(Appointment,appointment_id)
    if not appointment: raise HTTPException(status_code=404,detail="Appointment not found")
    if appointment.status in {"cancelled","completed","no_show"}:
        raise HTTPException(status_code=409,detail="Final appointment status cannot be changed")
    appointment.status=payload.status
    try:
        db.commit(); db.refresh(appointment)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409,detail="Database rejected status update") from exc
    return appointment

@router.get("/{appointment_id}/history")
def history(appointment_id:int,db:Session=Depends(get_db)):
    if not db.get(Appointment,appointment_id):
        raise HTTPException(status_code=404,detail="Appointment not found")
    rows=db.execute(text("SELECT history_id,old_status,new_status,changed_at,change_note FROM appointment_history WHERE appointment_id=:id ORDER BY changed_at"),{"id":appointment_id}).mappings()
    return [dict(row) for row in rows]
