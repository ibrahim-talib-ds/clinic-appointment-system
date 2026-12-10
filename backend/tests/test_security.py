from types import SimpleNamespace
import pytest
from app.security import hash_password, verify_password, create_access_token, decode_access_token
from app.config import settings


def test_scrypt_password_hash_and_verify():
    encoded = hash_password("Strong-Test-Password-2026")
    assert encoded.startswith("scrypt$16384$")
    assert verify_password("Strong-Test-Password-2026", encoded)
    assert not verify_password("wrong-password", encoded)


def test_password_minimum_length():
    with pytest.raises(ValueError):
        hash_password("short")


def test_access_token_round_trip(monkeypatch):
    monkeypatch.setattr(settings, "jwt_secret_key", "test-secret-that-is-at-least-32-characters-long")
    user = SimpleNamespace(user_id=42, role="receptionist")
    claims = decode_access_token(create_access_token(user))
    assert claims["sub"] == "42"
    assert claims["role"] == "receptionist"


def test_tampered_token_is_rejected(monkeypatch):
    monkeypatch.setattr(settings, "jwt_secret_key", "test-secret-that-is-at-least-32-characters-long")
    user = SimpleNamespace(user_id=42, role="admin")
    token = create_access_token(user)
    with pytest.raises(Exception):
        decode_access_token(token[:-1] + ("A" if token[-1] != "A" else "B"))
