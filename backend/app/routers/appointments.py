from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Appointment, Doctor, DoctorAvailability, Patient, User
from app.schemas import AppointmentCreate, AppointmentRead, AppointmentReschedule, StatusUpdate
from app.security import get_current_user
from app.services.notifications import notify_appointment_parties

router = APIRouter(prefix="/appointments", tags=["Appointments"])
CLINIC_TZ = ZoneInfo("Asia/Dushanbe")


def _compute_slots(doctor_id: int, appointment_date: date, db: Session) -> list[dict]:
    doctor = db.get(Doctor, doctor_id)
    if not doctor or not doctor.is_active:
        raise HTTPException(status_code=404, detail="Active doctor not found")

    day_start = datetime.combine(appointment_date, time.min, tzinfo=CLINIC_TZ)
    day_end = datetime.combine(appointment_date + timedelta(days=1), time.min, tzinfo=CLINIC_TZ)

    schedules = db.scalars(
        select(DoctorAvailability).where(
            DoctorAvailability.doctor_id == doctor_id,
            DoctorAvailability.day_of_week == ((appointment_date.weekday() + 1) % 7),
            DoctorAvailability.is_active.is_(True),
        )
    ).all()

    existing = db.scalars(
        select(Appointment).where(
            Appointment.doctor_id == doctor_id,
            Appointment.start_at < day_end,
            Appointment.end_at > day_start,
            Appointment.status.in_(["scheduled", "confirmed"]),
        )
    ).all()

    slots = []
    now = datetime.now(CLINIC_TZ)
    for schedule in schedules:
        cursor = datetime.combine(appointment_date, schedule.start_time, tzinfo=CLINIC_TZ)
        window_end = datetime.combine(appointment_date, schedule.end_time, tzinfo=CLINIC_TZ)
        step = timedelta(minutes=schedule.slot_minutes)
        while cursor + step <= window_end:
            slot_end = cursor + step
            overlaps = any(cursor < appt.end_at and slot_end > appt.start_at for appt in existing)
            if cursor >= now and not overlaps:
                slots.append(
                    {
                        "start_at": cursor.isoformat(),
                        "end_at": slot_end.isoformat(),
                        "slot_minutes": schedule.slot_minutes,
                    }
                )
            cursor = slot_end

    return sorted(slots, key=lambda item: item["start_at"])


def _validate_slot_boundary(doctor_id: int, start_at: datetime, end_at: datetime, db: Session) -> None:
    local_start = start_at.astimezone(CLINIC_TZ)
    local_end = end_at.astimezone(CLINIC_TZ)
    if local_end.date() != local_start.date() or local_end <= local_start:
        raise HTTPException(status_code=422, detail="Appointments must start and end on the same clinic date")
    if local_start <= datetime.now(CLINIC_TZ):
        raise HTTPException(status_code=422, detail="Appointments must be booked in the future")
    schedule = db.scalar(
        select(DoctorAvailability).where(
            DoctorAvailability.doctor_id == doctor_id,
            DoctorAvailability.day_of_week == ((local_start.weekday() + 1) % 7),
            DoctorAvailability.is_active.is_(True),
            DoctorAvailability.start_time <= local_start.time().replace(tzinfo=None),
            DoctorAvailability.end_time >= local_end.time().replace(tzinfo=None),
            (DoctorAvailability.slot_minutes * 60) == (end_at - start_at).total_seconds(),
        )
    )
    if not schedule:
        raise HTTPException(
            status_code=422, detail="Requested time does not match the doctor's available appointment slots"
        )

    schedule_start = datetime.combine(local_start.date(), schedule.start_time, tzinfo=CLINIC_TZ)
    elapsed_seconds = (local_start - schedule_start).total_seconds()
    if elapsed_seconds < 0 or elapsed_seconds % (schedule.slot_minutes * 60) != 0:
        raise HTTPException(status_code=422, detail="Appointment must start on a configured slot boundary")


@router.get("/public-slots")
def public_available_slots(
    doctor_id: int,
    appointment_date: date = Query(...),
    db: Session = Depends(get_db),
):
    """Public unbooked slot lookup for prospective patients browsing CarePoint."""
    return _compute_slots(doctor_id, appointment_date, db)


@router.get("/available-slots")
def available_slots(
    doctor_id: int,
    appointment_date: date = Query(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role == "doctor" and user.doctor_id != doctor_id:
        raise HTTPException(status_code=403, detail="Doctors may view only their own availability")
    return _compute_slots(doctor_id, appointment_date, db)


@router.get("", response_model=list[AppointmentRead])
def list_appointments(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    status: str | None = Query(default=None, pattern="^(scheduled|confirmed|cancelled|completed|no_show)$"),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if date_from and date_to and date_to < date_from:
        raise HTTPException(status_code=422, detail="date_to must be on or after date_from")
    query = select(Appointment).order_by(Appointment.start_at.desc())
    if user.role == "patient":
        query = query.where(Appointment.patient_id == user.patient_id)
    elif user.role == "doctor":
        query = query.where(Appointment.doctor_id == user.doctor_id)
    if status:
        query = query.where(Appointment.status == status)
    if date_from:
        query = query.where(
            Appointment.start_at >= datetime.combine(date_from, time.min, tzinfo=CLINIC_TZ)
        )
    if date_to:
        query = query.where(
            Appointment.start_at < datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=CLINIC_TZ)
        )
    return db.scalars(query.limit(limit).offset(offset)).all()


@router.post("", response_model=AppointmentRead, status_code=201)
def create_appointment(
    payload: AppointmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role not in {"admin", "receptionist"} and not (
        user.role == "patient" and user.patient_id == payload.patient_id
    ):
        raise HTTPException(status_code=403, detail="You cannot book appointments for this patient")
    if not db.get(Patient, payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    doctor = db.get(Doctor, payload.doctor_id)
    if not doctor or not doctor.is_active:
        raise HTTPException(status_code=404, detail="Active doctor not found")

    _validate_slot_boundary(payload.doctor_id, payload.start_at, payload.end_at, db)

    appointment = Appointment(**payload.model_dump(), status="scheduled", created_by=user.user_id)
    db.add(appointment)
    try:
        db.execute(
            text("SELECT set_config('app.current_user_id', :user_id, true)"),
            {"user_id": str(user.user_id)},
        )
        db.flush()
        notify_appointment_parties(
            db, appointment,
            title="Appointment booked",
            message="A clinic appointment has been booked for your account.",
        )
        db.commit()
        db.refresh(appointment)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Booking conflict or database constraint violation"
        ) from exc
    return appointment


@router.patch("/{appointment_id}/reschedule", response_model=AppointmentRead)
def reschedule_appointment(
    appointment_id: int,
    payload: AppointmentReschedule,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    appointment = db.get(Appointment, appointment_id)
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if appointment.status not in {"scheduled", "confirmed"}:
        raise HTTPException(status_code=409, detail="Only scheduled or confirmed visits can be rescheduled")

    if user.role == "patient":
        if user.patient_id != appointment.patient_id:
            raise HTTPException(status_code=403, detail="You can only reschedule your own appointments")
    elif user.role not in {"admin", "receptionist"}:
        raise HTTPException(status_code=403, detail="Permission denied")

    _validate_slot_boundary(appointment.doctor_id, payload.start_at, payload.end_at, db)

    conflict = db.scalar(
        select(Appointment).where(
            Appointment.doctor_id == appointment.doctor_id,
            Appointment.appointment_id != appointment.appointment_id,
            Appointment.status.in_(["scheduled", "confirmed"]),
            Appointment.start_at < payload.end_at,
            Appointment.end_at > payload.start_at,
        )
    )
    if conflict:
        raise HTTPException(status_code=409, detail="That time slot is already booked")

    appointment.start_at = payload.start_at
    appointment.end_at = payload.end_at
    if payload.reason is not None:
        appointment.reason = payload.reason.strip() or None
    try:
        notify_appointment_parties(
            db, appointment,
            title="Appointment rescheduled",
            message="An appointment time has been changed. Check your appointment details for the latest schedule.",
        )
        db.commit()
        db.refresh(appointment)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Booking conflict on new slot") from exc
    return appointment


@router.patch("/{appointment_id}/status", response_model=AppointmentRead)
def update_status(
    appointment_id: int,
    payload: StatusUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    appointment = db.get(Appointment, appointment_id)
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if user.role == "patient":
        if (
            user.patient_id != appointment.patient_id
            or appointment.status != "scheduled"
            or payload.status != "cancelled"
        ):
            raise HTTPException(
                status_code=403, detail="Patients may only cancel their own scheduled appointments"
            )
    elif user.role == "doctor":
        if user.doctor_id != appointment.doctor_id or payload.status not in {"completed", "no_show"}:
            raise HTTPException(
                status_code=403, detail="Doctors may only complete or mark no-show their own appointments"
            )
    elif user.role not in {"admin", "receptionist"}:
        raise HTTPException(status_code=403, detail="Permission denied")

    allowed = {
        "scheduled": {"confirmed", "cancelled"},
        "confirmed": {"cancelled", "completed", "no_show"},
    }
    if payload.status not in allowed.get(appointment.status, set()):
        raise HTTPException(status_code=409, detail="Invalid appointment status transition")
    if appointment.status in {"cancelled", "completed", "no_show"}:
        raise HTTPException(status_code=409, detail="Final appointment status cannot be changed")

    appointment.status = payload.status
    try:
        db.execute(
            text("SELECT set_config('app.current_user_id', :user_id, true)"),
            {"user_id": str(user.user_id)},
        )
        db.flush()
        notify_appointment_parties(
            db, appointment,
            title="Appointment status updated",
            message=f"Your appointment status is now {payload.status.replace('_', ' ')}.",
        )
        db.commit()
        db.refresh(appointment)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Database rejected status update") from exc
    return appointment


@router.get("/{appointment_id}/history")
def history(
    appointment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    appointment = db.get(Appointment, appointment_id)
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if user.role == "patient" and user.patient_id != appointment.patient_id:
        raise HTTPException(status_code=403, detail="Permission denied")
    if user.role == "doctor" and user.doctor_id != appointment.doctor_id:
        raise HTTPException(status_code=403, detail="Permission denied")
    rows = db.execute(
        text(
            "SELECT history_id,old_status,new_status,changed_at,changed_by,change_note "
            "FROM appointment_history WHERE appointment_id=:id ORDER BY changed_at"
        ),
        {"id": appointment_id},
    ).mappings()
    return [dict(row) for row in rows]
