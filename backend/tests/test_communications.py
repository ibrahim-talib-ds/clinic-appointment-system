from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.models import User
from app.routers import communications
from app.security import get_current_user


class FakeDb:
    def __init__(self, row=None, peer=None):
        self.row = row
        self.peer = peer

    def get(self, model, key):
        return self.row

    def scalar(self, query):
        return self.peer


def test_private_conversation_denies_unrelated_role():
    conversation = SimpleNamespace(conversation_id=1, patient_id=10, doctor_id=20)
    user = SimpleNamespace(role="admin", patient_id=None, doctor_id=None)
    with pytest.raises(HTTPException) as error:
        communications._conversation_access(FakeDb(conversation), 1, user)
    assert error.value.status_code == 403


def test_private_conversation_requires_linked_participant_account():
    conversation = SimpleNamespace(conversation_id=1, patient_id=10, doctor_id=20)
    user = SimpleNamespace(role="patient", patient_id=10, doctor_id=None)
    with pytest.raises(HTTPException) as error:
        communications._conversation_access(FakeDb(conversation, peer=None), 1, user)
    assert error.value.status_code == 409


def test_call_window_rejects_unconfirmed_appointment():
    appointment = SimpleNamespace(status="scheduled")
    conversation = SimpleNamespace(appointment_id=77)
    with pytest.raises(HTTPException) as error:
        communications._assert_call_window(FakeDb(appointment), conversation)
    assert error.value.status_code == 403


def test_call_window_rejects_missing_appointment_link():
    conversation = SimpleNamespace(appointment_id=None)
    with pytest.raises(HTTPException) as error:
        communications._assert_call_window(FakeDb(), conversation)
    assert error.value.status_code == 403


def test_admin_cannot_list_patient_doctor_conversations():
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
        user_id=1, role="admin", patient_id=None, doctor_id=None
    )
    try:
        response = TestClient(app).get("/api/v1/communications/conversations")
        assert response.status_code == 403
    finally:
        app.dependency_overrides.pop(get_current_user, None)


def test_ice_configuration_is_authenticated_and_marks_turn_requirement():
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
        user_id=2, role="patient", patient_id=1, doctor_id=None
    )
    try:
        response = TestClient(app).get("/api/v1/communications/ice-config")
        assert response.status_code == 200
        data = response.json()
        assert data["ice_servers"]
        assert isinstance(data["turn_configured"], bool)
    finally:
        app.dependency_overrides.pop(get_current_user, None)


def test_communications_routes_are_registered_in_openapi():
    paths = app.openapi()["paths"]
    assert "/api/v1/communications/conversations" in paths
    assert "/api/v1/communications/conversations/{conversation_id}/messages" in paths
    assert "/api/v1/communications/conversations/{conversation_id}/calls" in paths
    assert "/api/v1/communications/calls/{call_id}" in paths


def test_admin_cannot_access_call_configuration():
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
        user_id=1, role="admin", patient_id=None, doctor_id=None
    )
    try:
        response = TestClient(app).get("/api/v1/communications/ice-config")
        assert response.status_code == 403
    finally:
        app.dependency_overrides.pop(get_current_user, None)
