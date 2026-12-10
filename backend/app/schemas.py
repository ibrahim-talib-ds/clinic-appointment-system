from datetime import date, datetime, time
from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

class PatientCreate(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    phone: str = Field(min_length=3, max_length=30)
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
    reason: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def valid_interval(self):
        if self.start_at.tzinfo is None or self.end_at.tzinfo is None:
            raise ValueError("Datetime values must include a timezone")
        if self.end_at <= self.start_at:
            raise ValueError("End time must be later than start time")
        return self

class AppointmentReschedule(BaseModel):
    start_at: datetime
    end_at: datetime
    reason: str | None = Field(default=None, max_length=500)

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

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    role: str = Field(pattern="^(admin|receptionist|doctor|patient)$")
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    phone: str | None = Field(default=None, min_length=3, max_length=30)
    patient_id: int | None = None
    doctor_id: int | None = None

class UserRead(BaseModel):
    user_id: int
    email: EmailStr
    role: str
    full_name: str | None = None
    phone: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    date_of_birth: date | None = None
    license_number: str | None = None
    patient_id: int | None
    doctor_id: int | None
    is_active: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

class UserProfileUpdate(BaseModel):
    first_name: str | None = Field(default=None, min_length=1, max_length=80)
    last_name: str | None = Field(default=None, min_length=1, max_length=80)
    phone: str | None = Field(default=None, min_length=3, max_length=30)
    date_of_birth: date | None = None

class ProfileImageUpload(BaseModel):
    image_data: str = Field(min_length=32, max_length=7_000_000)
    content_type: str = Field(min_length=9, max_length=30)

class PasswordChangeRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead

class PatientRegisterRequest(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    phone: str = Field(min_length=3, max_length=30)
    password: str = Field(min_length=12, max_length=128)

class RegisterAndBookRequest(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    phone: str = Field(min_length=3, max_length=30)
    password: str = Field(min_length=12, max_length=128)
    doctor_id: int
    start_at: datetime
    end_at: datetime
    reason: str | None = Field(default=None, max_length=500)

class RegisterAndBookResponse(TokenResponse):
    appointment: AppointmentRead

class DoctorCreate(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    license_number: str = Field(min_length=2, max_length=80)
    create_login: bool = False
    password: str | None = Field(default=None, min_length=12, max_length=128)
    seed_weekday_hours: bool = True

class AvailabilityCreate(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    slot_minutes: int = Field(default=30, ge=10, le=120)

    @model_validator(mode="after")
    def valid_window(self):
        if self.end_time <= self.start_time:
            raise ValueError("End time must be later than start time")
        return self


class PatientUpdate(BaseModel):
    first_name: str | None = Field(default=None, min_length=1, max_length=80)
    last_name: str | None = Field(default=None, min_length=1, max_length=80)
    phone: str | None = Field(default=None, min_length=3, max_length=30)
    date_of_birth: date | None = None
    email: EmailStr | None = None

    @model_validator(mode="after")
    def has_changes(self):
        if not self.model_fields_set:
            raise ValueError("At least one patient field must be provided")
        return self


class DoctorUpdate(BaseModel):
    first_name: str | None = Field(default=None, min_length=1, max_length=80)
    last_name: str | None = Field(default=None, min_length=1, max_length=80)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=30)
    license_number: str | None = Field(default=None, min_length=2, max_length=80)
    is_active: bool | None = None

    @model_validator(mode="after")
    def has_changes(self):
        if not self.model_fields_set:
            raise ValueError("At least one doctor field must be provided")
        return self


class DepartmentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=2000)


class DepartmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def has_changes(self):
        if not self.model_fields_set:
            raise ValueError("At least one department field must be provided")
        return self


class DoctorDepartmentsUpdate(BaseModel):
    department_ids: list[int] = Field(default_factory=list, max_length=50)
    primary_department_id: int | None = None

    @model_validator(mode="after")
    def primary_must_be_assigned(self):
        if len(set(self.department_ids)) != len(self.department_ids):
            raise ValueError("Department IDs must be unique")
        if self.primary_department_id is not None and self.primary_department_id not in self.department_ids:
            raise ValueError("The primary department must be included in department_ids")
        return self


class UserAdminUpdate(BaseModel):
    is_active: bool
