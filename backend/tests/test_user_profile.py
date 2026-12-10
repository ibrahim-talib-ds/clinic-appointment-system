from datetime import datetime, timezone
from types import SimpleNamespace

from fastapi import HTTPException
import pytest

from app.routers.auth import _serialize_user, create_user, update_me
from app.schemas import UserCreate, UserProfileUpdate


class _ProfileDb:
    def __init__(self):
        self.commits = 0

    def get(self, model, key):
        return None

    def commit(self):
        self.commits += 1


def _staff_user():
    return SimpleNamespace(
        user_id=7,
        email="staff@example.com",
        role="receptionist",
        full_name="Old Staff",
        phone="+992900000000",
        patient_id=None,
        doctor_id=None,
        is_active=True,
        created_at=datetime.now(timezone.utc),
    )


def test_staff_account_creation_requires_a_display_name():
    payload = UserCreate(
        email="staff@example.com",
        password="a-strong-test-password",
        role="receptionist",
    )
    with pytest.raises(HTTPException) as exc:
        create_user(payload, db=None, admin=None)
    assert exc.value.status_code == 422


def test_staff_user_serialization_uses_saved_display_name_and_phone():
    data = _serialize_user(_staff_user(), _ProfileDb())
    assert data.full_name == "Old Staff"
    assert data.first_name == "Old"
    assert data.last_name == "Staff"
    assert data.phone == "+992900000000"


def test_staff_profile_update_saves_name_and_phone():
    user = _staff_user()
    db = _ProfileDb()
    result = update_me(
        UserProfileUpdate(first_name="New", phone="+992911111111"),
        user=user,
        db=db,
    )
    assert db.commits == 1
    assert user.full_name == "New Staff"
    assert user.phone == "+992911111111"
    assert result.full_name == "New Staff"
    assert result.phone == "+992911111111"


def test_staff_profile_cannot_set_date_of_birth():
    user = _staff_user()
    db = _ProfileDb()
    try:
        update_me(
            UserProfileUpdate(date_of_birth="1990-01-01"),
            user=user,
            db=db,
        )
    except HTTPException as exc:
        assert exc.status_code == 422
    else:
        raise AssertionError("Staff accounts must not accept patient date-of-birth data")
    assert db.commits == 0
