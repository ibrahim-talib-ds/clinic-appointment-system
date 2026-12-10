from datetime import date, datetime, time, timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.routers.appointments import CLINIC_TZ, _compute_slots, _validate_slot_boundary
from app.routers.patients import _serialize_patient


class _Rows:
    def __init__(self, rows):
        self.rows = rows

    def all(self):
        return self.rows


class _SlotDb:
    def __init__(self, doctor, schedule):
        self.doctor = doctor
        self.schedule = schedule
        self.calls = 0

    def get(self, model, key):
        return self.doctor

    def scalars(self, query):
        self.calls += 1
        return _Rows([self.schedule] if self.calls == 1 else [])


def test_slot_generator_never_returns_past_slots():
    today = datetime.now(CLINIC_TZ).date()
    schedule = SimpleNamespace(
        doctor_id=7,
        day_of_week=(today.weekday() + 1) % 7,
        start_time=time(0, 0),
        end_time=time(23, 59),
        slot_minutes=30,
        is_active=True,
    )
    db = _SlotDb(SimpleNamespace(is_active=True), schedule)
    slots = _compute_slots(7, today, db)
    now = datetime.now(CLINIC_TZ)
    assert slots
    assert all(datetime.fromisoformat(slot["start_at"]) >= now for slot in slots)


def test_slot_validator_rejects_past_time_before_database_lookup():
    now = datetime.now(CLINIC_TZ)
    start = now - timedelta(days=1)
    class NeverQueryDb:
        def scalar(self, query):
            raise AssertionError("Past time must be rejected before schedule lookup")
    with pytest.raises(HTTPException) as exc:
        _validate_slot_boundary(7, start, start + timedelta(minutes=30), NeverQueryDb())
    assert exc.value.status_code == 422


def test_doctor_patient_directory_hides_private_contact_fields():
    patient = SimpleNamespace(
        patient_id=10,
        first_name="Test",
        last_name="Patient",
        date_of_birth=date(2000, 1, 1),
        phone="+992900000000",
        email="test@example.com",
        created_at=datetime.now(CLINIC_TZ),
    )
    result = _serialize_patient(patient, restricted=True)
    assert result["patient_id"] == 10
    assert result["first_name"] == "Test"
    assert result["phone"] is None
    assert result["email"] is None
    assert result["date_of_birth"] is None

def test_slot_validator_rejects_cross_day_appointment():
    tomorrow = datetime.now(CLINIC_TZ).date() + timedelta(days=1)
    start = datetime.combine(tomorrow, time(23, 30), tzinfo=CLINIC_TZ)
    end = start + timedelta(minutes=30)
    class NeverQueryDb:
        def scalar(self, query):
            raise AssertionError("Cross-day time must be rejected before schedule lookup")
    with pytest.raises(HTTPException) as exc:
        _validate_slot_boundary(7, start, end, NeverQueryDb())
    assert exc.value.status_code == 422
