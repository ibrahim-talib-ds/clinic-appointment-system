import csv
import io
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Appointment, Doctor, Patient, User
from app.security import require_roles

router = APIRouter(prefix="/reports", tags=["Reports"])
CLINIC_TZ = ZoneInfo("Asia/Dushanbe")


@router.get("/summary")
def summary(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "receptionist", "doctor")),
):
    now = datetime.now(CLINIC_TZ)
    day_start = datetime.combine(now.date(), time.min, tzinfo=CLINIC_TZ)
    day_end = day_start + timedelta(days=1)

    appointment_filter = []
    if user.role == "doctor":
        appointment_filter.append(Appointment.doctor_id == user.doctor_id)

    def count_appointments(*conditions):
        return db.scalar(
            select(func.count()).select_from(Appointment).where(
                *appointment_filter, *conditions
            )
        ) or 0

    status_rows = db.execute(
        select(Appointment.status, func.count())
        .where(*appointment_filter)
        .group_by(Appointment.status)
    ).all()

    if user.role == "doctor":
        patient_count = db.scalar(
            select(func.count(func.distinct(Appointment.patient_id)))
            .where(Appointment.doctor_id == user.doctor_id)
        ) or 0
        doctor_count = 1
    else:
        patient_count = db.scalar(select(func.count()).select_from(Patient)) or 0
        doctor_count = db.scalar(
            select(func.count()).select_from(Doctor).where(Doctor.is_active.is_(True))
        ) or 0

    last_week = day_start - timedelta(days=6)
    daily_rows = db.execute(
        select(
            func.date_trunc(
                "day", func.timezone("Asia/Dushanbe", Appointment.start_at)
            ).label("day"),
            func.count().label("total"),
        )
        .where(*appointment_filter, Appointment.start_at >= last_week, Appointment.start_at < day_end)
        .group_by("day")
        .order_by("day")
    ).all()
    daily_counts = {day.date(): total for day, total in daily_rows}

    return {
        "generated_at": now.isoformat(),
        "timezone": "Asia/Dushanbe",
        "total_patients": patient_count,
        "active_doctors": doctor_count,
        "total_appointments": count_appointments(),
        "today_appointments": count_appointments(
            Appointment.start_at >= day_start, Appointment.start_at < day_end
        ),
        "upcoming_appointments": count_appointments(
            Appointment.start_at >= now,
            Appointment.status.in_(["scheduled", "confirmed"]),
        ),
        "completed_appointments": count_appointments(Appointment.status == "completed"),
        "cancelled_appointments": count_appointments(Appointment.status == "cancelled"),
        "status_breakdown": {status: total for status, total in status_rows},
        "appointments_last_7_days": [
            {
                "date": (last_week.date() + timedelta(days=day_offset)).isoformat(),
                "total": daily_counts.get(last_week.date() + timedelta(days=day_offset), 0),
            }
            for day_offset in range(7)
        ],
    }


@router.get("/appointments.csv")
def export_appointments_csv(
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    status: str | None = Query(default=None, pattern="^(scheduled|confirmed|cancelled|completed|no_show)$"),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "receptionist", "doctor")),
):
    if date_from and date_to and date_to < date_from:
        raise HTTPException(status_code=422, detail="date_to must be on or after date_from")

    query = (
        select(Appointment, Patient, Doctor)
        .join(Patient, Patient.patient_id == Appointment.patient_id)
        .join(Doctor, Doctor.doctor_id == Appointment.doctor_id)
        .order_by(Appointment.start_at.desc())
    )
    if user.role == "doctor":
        query = query.where(Appointment.doctor_id == user.doctor_id)
    if date_from:
        query = query.where(
            Appointment.start_at >= datetime.combine(date_from, time.min, tzinfo=CLINIC_TZ)
        )
    if date_to:
        query = query.where(
            Appointment.start_at < datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=CLINIC_TZ)
        )
    if status:
        query = query.where(Appointment.status == status)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Appointment ID", "Patient", "Doctor", "Start (Asia/Dushanbe)",
        "End (Asia/Dushanbe)", "Status", "Reason",
    ])

    def safe_cell(value):
        text_value = "" if value is None else str(value)
        if text_value.lstrip(" \t\r\n").startswith(("=", "+", "-", "@")):
            return "'" + text_value
        return text_value

    for appointment, patient, doctor in db.execute(query).all():
        writer.writerow([
            appointment.appointment_id,
            safe_cell(f"{patient.first_name} {patient.last_name}"),
            safe_cell(f"Dr. {doctor.first_name} {doctor.last_name}"),
            appointment.start_at.astimezone(CLINIC_TZ).isoformat(),
            appointment.end_at.astimezone(CLINIC_TZ).isoformat(),
            appointment.status,
            safe_cell(appointment.reason),
        ])

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="carepoint-appointments.csv"'},
    )
