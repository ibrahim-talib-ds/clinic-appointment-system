from types import SimpleNamespace

from app.models import Notification
from app.services.notifications import notify_appointment_parties


class _Rows:
    def __init__(self, rows):
        self.rows = rows

    def all(self):
        return self.rows


class _NotificationDb:
    def __init__(self, recipients):
        self.recipients = recipients
        self.added = []

    def scalars(self, query):
        return _Rows(self.recipients)

    def add(self, item):
        self.added.append(item)


def test_appointment_notification_created_for_each_linked_user():
    patient_user = SimpleNamespace(user_id=11)
    doctor_user = SimpleNamespace(user_id=22)
    db = _NotificationDb([patient_user, doctor_user])
    appointment = SimpleNamespace(appointment_id=91, patient_id=7, doctor_id=4)

    notify_appointment_parties(
        db,
        appointment,
        title="Appointment booked",
        message="Your appointment is confirmed.",
    )

    assert len(db.added) == 2
    assert all(isinstance(item, Notification) for item in db.added)
    assert {item.user_id for item in db.added} == {11, 22}
    assert all(item.appointment_id == 91 for item in db.added)
    assert all(item.is_read is False for item in db.added)
    assert all(item.notification_type == "appointment" for item in db.added)


def test_appointment_notification_handles_no_linked_accounts():
    db = _NotificationDb([])
    appointment = SimpleNamespace(appointment_id=92, patient_id=8, doctor_id=5)

    notify_appointment_parties(
        db,
        appointment,
        title="Appointment booked",
        message="Your appointment is confirmed.",
    )

    assert db.added == []
