from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import Appointment, Notification, User


def notify_appointment_parties(
    db: Session,
    appointment: Appointment,
    *,
    title: str,
    message: str,
) -> None:
    recipients = db.scalars(
        select(User).where(
            User.is_active.is_(True),
            or_(
                User.patient_id == appointment.patient_id,
                User.doctor_id == appointment.doctor_id,
            ),
        )
    ).all()
    for recipient in recipients:
        db.add(Notification(
            user_id=recipient.user_id,
            appointment_id=appointment.appointment_id,
            title=title,
            message=message,
            notification_type="appointment",
            is_read=False,
        ))
