import base64
import binascii
from datetime import datetime
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Appointment, Doctor, DoctorAvailability, Patient, User
from app.schemas import (
    LoginRequest,
    PasswordChangeRequest,
    PatientRegisterRequest,
    RegisterAndBookRequest,
    RegisterAndBookResponse,
    TokenResponse,
    UserCreate,
    UserProfileUpdate,
    UserRead,
    UserAdminUpdate,
    ProfileImageUpload,
)
from app.security import create_access_token, get_current_user, hash_password, require_roles, verify_password
from app.services.notifications import notify_appointment_parties

router = APIRouter(tags=["Authentication"])
CLINIC_TZ = ZoneInfo("Asia/Dushanbe")


def _serialize_user(user: User, db: Session) -> UserRead:
    data = UserRead.model_validate(user)
    if user.patient_id:
        patient = db.get(Patient, user.patient_id)
        if patient:
            data.first_name = patient.first_name
            data.last_name = patient.last_name
            data.full_name = f"{patient.first_name} {patient.last_name}".strip()
            data.phone = patient.phone
            data.date_of_birth = patient.date_of_birth
    elif user.doctor_id:
        doctor = db.get(Doctor, user.doctor_id)
        if doctor:
            data.first_name = doctor.first_name
            data.last_name = doctor.last_name
            data.full_name = f"Dr. {doctor.first_name} {doctor.last_name}".strip()
            data.phone = doctor.phone
            data.license_number = doctor.license_number
    elif user.full_name:
        data.full_name = user.full_name
        parts = user.full_name.split(" ", 1)
        data.first_name = parts[0]
        data.last_name = parts[1] if len(parts) > 1 else ""
        data.phone = user.phone
    if not data.full_name:
        pretty = user.email.split("@")[0].replace(".", " ").replace("_", " ").title()
        data.full_name = pretty
        parts = pretty.split(" ", 1)
        data.first_name = parts[0]
        data.last_name = parts[1] if len(parts) > 1 else ""
    return data


@router.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return TokenResponse(access_token=create_access_token(user), user=_serialize_user(user, db))


@router.get("/auth/me", response_model=UserRead)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_user(user, db)


@router.patch("/auth/me", response_model=UserRead)
def update_me(
    payload: UserProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.patient_id:
        patient = db.get(Patient, user.patient_id)
        if patient:
            if payload.first_name is not None:
                patient.first_name = payload.first_name.strip()
            if payload.last_name is not None:
                patient.last_name = payload.last_name.strip()
            if payload.phone is not None:
                patient.phone = payload.phone.strip()
            if "date_of_birth" in payload.model_fields_set:
                patient.date_of_birth = payload.date_of_birth
    elif user.doctor_id:
        doctor = db.get(Doctor, user.doctor_id)
        if doctor:
            if payload.first_name is not None:
                doctor.first_name = payload.first_name.strip()
            if payload.last_name is not None:
                doctor.last_name = payload.last_name.strip()
            if payload.phone is not None:
                doctor.phone = payload.phone.strip()
    else:
        if payload.first_name is not None or payload.last_name is not None:
            current_parts = (user.full_name or "").split(" ", 1)
            first_name = payload.first_name.strip() if payload.first_name is not None else current_parts[0]
            last_name = payload.last_name.strip() if payload.last_name is not None else (current_parts[1] if len(current_parts) > 1 else "")
            user.full_name = f"{first_name} {last_name}".strip()
        if payload.phone is not None:
            user.phone = payload.phone.strip()
        if "date_of_birth" in payload.model_fields_set and payload.date_of_birth is not None:
            raise HTTPException(status_code=422, detail="Date of birth is only available for patient accounts")
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not save profile changes") from exc
    return _serialize_user(user, db)


@router.get("/auth/me/photo")
def get_profile_photo(user: User = Depends(get_current_user)):
    if not user.profile_image or not user.profile_image_mime:
        raise HTTPException(status_code=404, detail="No profile photo has been uploaded")
    return {"content_type": user.profile_image_mime, "image_data": base64.b64encode(user.profile_image).decode("ascii")}


@router.post("/auth/me/photo")
def upload_profile_photo(payload: ProfileImageUpload, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    allowed = {"image/jpeg": lambda b: b.startswith(b"\xff\xd8\xff"), "image/png": lambda b: b.startswith(b"\x89PNG\r\n\x1a\n"), "image/webp": lambda b: len(b) >= 12 and b[:4] == b"RIFF" and b[8:12] == b"WEBP"}
    if payload.content_type not in allowed:
        raise HTTPException(status_code=415, detail="Use a JPG, PNG, or WebP image")
    try:
        image_bytes = base64.b64decode(payload.image_data, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=422, detail="The uploaded image is not valid base64 data") from exc
    if not image_bytes or len(image_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Profile photos must be 5 MB or smaller")
    if not allowed[payload.content_type](image_bytes):
        raise HTTPException(status_code=415, detail="The image content does not match its file type")
    user.profile_image = image_bytes
    user.profile_image_mime = payload.content_type
    db.commit()
    return {"message": "Profile photo updated successfully"}


@router.delete("/auth/me/photo")
def delete_profile_photo(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.profile_image = None
    user.profile_image_mime = None
    db.commit()
    return {"message": "Profile photo removed successfully"}


@router.post("/auth/change-password")
def change_password(
    payload: PasswordChangeRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    try:
        user.password_hash = hash_password(payload.new_password)
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"message": "Password updated successfully"}


@router.post("/users", response_model=UserRead, status_code=201)
def create_user(payload: UserCreate, db: Session = Depends(get_db), admin: User = Depends(require_roles("admin"))):
    if payload.role in {"admin", "receptionist"} and (not payload.full_name or len(payload.full_name.strip()) < 2):
        raise HTTPException(status_code=422, detail="A valid full_name is required for staff accounts")
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    if payload.role == "patient":
        if not payload.patient_id or not db.get(Patient, payload.patient_id):
            raise HTTPException(status_code=422, detail="A valid patient_id is required for patient accounts")
        if db.scalar(select(User).where(User.patient_id == payload.patient_id)):
            raise HTTPException(status_code=409, detail="This patient already has a login account")
    elif payload.role == "doctor":
        doctor = db.get(Doctor, payload.doctor_id) if payload.doctor_id else None
        if not doctor or not doctor.is_active:
            raise HTTPException(status_code=422, detail="A valid active doctor_id is required for doctor accounts")
        if db.scalar(select(User).where(User.doctor_id == payload.doctor_id)):
            raise HTTPException(status_code=409, detail="This doctor already has a login account")
    elif payload.patient_id is not None or payload.doctor_id is not None:
        raise HTTPException(status_code=422, detail="Only patient and doctor roles may be linked to a clinical record")
    try:
        user = User(
            email=email,
            password_hash=hash_password(payload.password),
            full_name=payload.full_name.strip() if payload.full_name and payload.full_name.strip() else None,
            phone=payload.phone.strip() if payload.phone and payload.phone.strip() else None,
            role=payload.role,
            patient_id=payload.patient_id,
            doctor_id=payload.doctor_id,
            is_active=True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    db.add(user)
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Account conflicts with an existing user or clinical record") from exc
    return _serialize_user(user, db)


@router.post("/auth/register", response_model=TokenResponse, status_code=201)
def register_patient(payload: PatientRegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    patient = Patient(
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        phone=payload.phone.strip(),
        email=email,
    )
    try:
        db.add(patient)
        db.flush()
        user = User(
            email=email,
            password_hash=hash_password(payload.password),
            role="patient",
            patient_id=patient.patient_id,
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not create account. This email may already be registered.") from exc
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return TokenResponse(access_token=create_access_token(user), user=_serialize_user(user, db))


@router.post("/auth/register-and-book", response_model=RegisterAndBookResponse, status_code=201)
def register_and_book(payload: RegisterAndBookRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists. Switch to 'Sign In & Book' to use your existing account.",
        )

    doctor = db.get(Doctor, payload.doctor_id)
    if not doctor or not doctor.is_active:
        raise HTTPException(status_code=404, detail="Selected doctor is not active")

    if payload.start_at.tzinfo is None or payload.end_at.tzinfo is None or payload.end_at <= payload.start_at:
        raise HTTPException(status_code=422, detail="Invalid appointment time window")

    local_start = payload.start_at.astimezone(CLINIC_TZ)
    local_end = payload.end_at.astimezone(CLINIC_TZ)
    if local_end.date() != local_start.date() or local_end <= local_start:
        raise HTTPException(status_code=422, detail="Appointments must start and end on the same clinic date")
    if local_start <= datetime.now(CLINIC_TZ):
        raise HTTPException(status_code=422, detail="Appointments must be booked in the future")
    schedule = db.scalar(
        select(DoctorAvailability).where(
            DoctorAvailability.doctor_id == payload.doctor_id,
            DoctorAvailability.day_of_week == ((local_start.weekday() + 1) % 7),
            DoctorAvailability.is_active.is_(True),
            DoctorAvailability.start_time <= local_start.time().replace(tzinfo=None),
            DoctorAvailability.end_time >= local_end.time().replace(tzinfo=None),
            (DoctorAvailability.slot_minutes * 60) == (payload.end_at - payload.start_at).total_seconds(),
        )
    )
    if not schedule:
        raise HTTPException(status_code=422, detail="Selected slot is no longer available for this doctor")

    schedule_start = datetime.combine(local_start.date(), schedule.start_time, tzinfo=CLINIC_TZ)
    elapsed_seconds = (local_start - schedule_start).total_seconds()
    if elapsed_seconds < 0 or elapsed_seconds % (schedule.slot_minutes * 60) != 0:
        raise HTTPException(status_code=422, detail="Appointment must start on a configured slot boundary")

    try:
        patient = Patient(
            first_name=payload.first_name.strip(),
            last_name=payload.last_name.strip(),
            phone=payload.phone.strip(),
            email=email,
        )
        db.add(patient)
        db.flush()

        user = User(
            email=email,
            password_hash=hash_password(payload.password),
            role="patient",
            patient_id=patient.patient_id,
            is_active=True,
        )
        db.add(user)
        db.flush()

        appointment = Appointment(
            patient_id=patient.patient_id,
            doctor_id=payload.doctor_id,
            start_at=payload.start_at,
            end_at=payload.end_at,
            status="scheduled",
            reason=payload.reason.strip() if payload.reason else None,
            created_by=user.user_id,
        )
        db.add(appointment)
        db.execute(
            text("SELECT set_config('app.current_user_id', :user_id, true)"),
            {"user_id": str(user.user_id)},
        )
        db.flush()
        notify_appointment_parties(
            db, appointment,
            title="Appointment booked",
            message="Your CarePoint appointment has been successfully booked.",
        )
        db.commit()
        db.refresh(user)
        db.refresh(appointment)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="That slot was just booked or the email is already in use") from exc
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return RegisterAndBookResponse(
        access_token=create_access_token(user),
        user=_serialize_user(user, db),
        appointment=appointment,
    )


@router.get("/users", response_model=list[UserRead])
def list_users(
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    users = db.scalars(select(User).order_by(User.created_at.desc(), User.user_id.desc())).all()
    return [_serialize_user(user, db) for user in users]


@router.patch("/users/{user_id}", response_model=UserRead)
def update_user_status(
    user_id: int,
    payload: UserAdminUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User account not found")
    if target.user_id == admin.user_id and not payload.is_active:
        raise HTTPException(status_code=409, detail="You cannot deactivate your own administrator account")
    if target.role == "admin" and not payload.is_active:
        active_admins = db.scalar(
            select(func.count()).select_from(User).where(
                User.role == "admin", User.is_active.is_(True)
            )
        ) or 0
        if active_admins <= 1:
            raise HTTPException(status_code=409, detail="The clinic must retain at least one active administrator")
    target.is_active = payload.is_active
    try:
        db.commit()
        db.refresh(target)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not update account status") from exc
    return _serialize_user(target, db)
