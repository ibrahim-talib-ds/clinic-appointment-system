from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "Clinic Appointment System"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "postgresql+psycopg://clinic_user:clinic_dev_password@localhost:5433/clinic_db"
    cors_origins: str = "http://localhost:5173"
    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")

    @property
    def cors_origin_list(self):
        return [x.strip() for x in self.cors_origins.split(",") if x.strip()]

settings = Settings()
