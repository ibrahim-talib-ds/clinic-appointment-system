from datetime import date, datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

class PatientCreate(BaseModel):
    first_name: str = Field(min_length=1,max_length=80)
    last_name: str = Field(min_length=1,max_length=80)
    phone: str = Field(min_length=3,max_length=30)
    date_of_birth: date | None = None
    email: EmailStr | None = None

class PatientRead(PatientCreate):
    patient_id: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

class AppointmentCreate(BaseModel):
    patient_id: int
    doctor_id: int
    start_at: datetime
    end_at: datetime
    reason: str | None = Field(default=None,max_length=500)
    @model_validator(mode="after")
    def valid_interval(self):
        if self.start_at.tzinfo is None or self.end_at.tzinfo is None:
            raise ValueError("Datetime values must include a timezone")
        if self.end_at <= self.start_at:
            raise ValueError("End time must be later than start time")
        return self

class AppointmentRead(BaseModel):
    appointment_id: int
    patient_id: int
    doctor_id: int
    start_at: datetime
    end_at: datetime
    status: str
    reason: str | None
    model_config = ConfigDict(from_attributes=True)

class StatusUpdate(BaseModel):
    status: str = Field(pattern="^(scheduled|confirmed|cancelled|completed|no_show)$")
