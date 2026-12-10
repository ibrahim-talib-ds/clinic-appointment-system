import pytest
from pydantic import ValidationError

from app.config import Settings


def test_production_requires_a_long_jwt_secret():
    with pytest.raises(ValidationError):
        Settings(app_env="production", jwt_secret_key="too-short")


def test_production_rejects_wildcard_cors():
    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            jwt_secret_key="s" * 64,
            cors_origins="*",
        )


def test_production_accepts_explicit_origins_and_long_secret():
    settings = Settings(
        app_env="production",
        jwt_secret_key="s" * 64,
        cors_origins="https://clinic.example",
    )
    assert settings.app_env == "production"
    assert settings.cors_origin_list == ["https://clinic.example"]


def test_token_expiry_has_safe_bounds():
    with pytest.raises(ValidationError):
        Settings(access_token_expire_minutes=4)
    with pytest.raises(ValidationError):
        Settings(access_token_expire_minutes=1441)
