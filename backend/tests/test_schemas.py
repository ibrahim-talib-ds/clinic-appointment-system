from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from app.schemas import (
    AppointmentCreate,
    DepartmentCreate,
    DepartmentUpdate,
    DoctorDepartmentsUpdate,
    DoctorUpdate,
    PatientUpdate,
    UserCreate,
)


def test_receptionist_account_accepts_staff_name_and_phone():
    payload = UserCreate(
        email="frontdesk@example.com",
        password="a-strong-test-password",
        role="receptionist",
        full_name="Reception Desk",
        phone="+992900000000",
    )
    assert payload.full_name == "Reception Desk"
    assert payload.phone == "+992900000000"


def test_staff_account_name_has_reasonable_length():
    with pytest.raises(ValidationError):
        UserCreate(
            email="frontdesk@example.com",
            password="a-strong-test-password",
            role="admin",
            full_name="x",
        )


def test_appointment_requires_timezone_aware_datetimes():
    start = datetime(2026, 12, 11, 9, 0)
    with pytest.raises(ValidationError):
        AppointmentCreate(
            patient_id=1,
            doctor_id=1,
            start_at=start,
            end_at=start + timedelta(minutes=30),
        )


def test_appointment_rejects_non_positive_interval():
    start = datetime(2026, 12, 11, 9, 0, tzinfo=timezone.utc)
    with pytest.raises(ValidationError):
        AppointmentCreate(
            patient_id=1,
            doctor_id=1,
            start_at=start,
            end_at=start,
        )


def test_department_name_and_description_limits():
    payload = DepartmentCreate(name="Neurology", description="Nervous system care")
    assert payload.name == "Neurology"
    with pytest.raises(ValidationError):
        DepartmentCreate(name="x")


def test_department_update_requires_a_change():
    with pytest.raises(ValidationError):
        DepartmentUpdate()


def test_doctor_update_requires_a_change():
    with pytest.raises(ValidationError):
        DoctorUpdate()


def test_patient_update_requires_a_change():
    with pytest.raises(ValidationError):
        PatientUpdate()


def test_primary_department_must_be_assigned():
    with pytest.raises(ValidationError):
        DoctorDepartmentsUpdate(
            department_ids=[1, 2],
            primary_department_id=3,
        )


def test_department_assignments_must_not_contain_duplicates():
    with pytest.raises(ValidationError):
        DoctorDepartmentsUpdate(department_ids=[1, 1])


def test_department_assignment_accepts_one_primary_department():
    payload = DoctorDepartmentsUpdate(
        department_ids=[2, 1],
        primary_department_id=1,
    )
    assert payload.primary_department_id == 1
    assert payload.department_ids == [2, 1]
