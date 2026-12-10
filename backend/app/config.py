from pathlib import Path

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_name: str = "Clinic Appointment System"
    app_env: str = "development"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "postgresql+psycopg://clinic_user:clinic_dev_password@localhost:55432/clinic_db"
    cors_origins: str = "http://localhost:5173"
    jwt_secret_key: str = ""
    access_token_expire_minutes: int = 30
    # Optional TURN relay credentials. STUN-only calls may fail on restrictive networks.
    turn_urls: str = ""
    turn_username: str = ""
    turn_credential: str = ""

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        extra="ignore",
        case_sensitive=False,
    )

    @field_validator("app_env")
    @classmethod
    def validate_app_env(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in {"development", "test", "production"}:
            raise ValueError("APP_ENV must be development, test, or production")
        return normalized

    @field_validator("access_token_expire_minutes")
    @classmethod
    def validate_token_expiry(cls, value: int) -> int:
        if not 5 <= value <= 1440:
            raise ValueError("ACCESS_TOKEN_EXPIRE_MINUTES must be between 5 and 1440")
        return value

    @model_validator(mode="after")
    def validate_production_security(self):
        if self.app_env == "production":
            if len(self.jwt_secret_key) < 64:
                raise ValueError("Production requires a JWT_SECRET_KEY of at least 64 characters")
            if "*" in self.cors_origin_list:
                raise ValueError("Production CORS origins cannot contain a wildcard")
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
