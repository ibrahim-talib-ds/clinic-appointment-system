from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Appointment, Patient, User
from app.schemas import PatientCreate, PatientRead, PatientUpdate
from app.security import get_current_user, require_roles

router = APIRouter(prefix="/patients", tags=["Patients"])


def _serialize_patient(patient: Patient, *, restricted: bool = False) -> dict:
    return {
        "patient_id": patient.patient_id,
        "first_name": patient.first_name,
        "last_name": patient.last_name,
        "date_of_birth": None if restricted else patient.date_of_birth,
        "phone": None if restricted else patient.phone,
        "email": None if restricted else patient.email,
        "created_at": patient.created_at,
    }


@router.get("")
def list_patients(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = select(Patient).order_by(Patient.last_name, Patient.first_name)
    restricted = False
    if user.role == "patient":
        query = query.where(Patient.patient_id == user.patient_id)
    elif user.role == "doctor":
        query = (
            query.join(Appointment, Appointment.patient_id == Patient.patient_id)
            .where(Appointment.doctor_id == user.doctor_id)
            .distinct()
        )
        # Doctors need patient identity for their own visits, not contact details.
        restricted = True
    rows = db.scalars(query.limit(limit).offset(offset)).all()
    return [_serialize_patient(row, restricted=restricted) for row in rows]


@router.post("", response_model=PatientRead, status_code=201)
def create_patient(
    payload: PatientCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "receptionist")),
):
    patient = Patient(
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        phone=payload.phone.strip(),
        email=str(payload.email).strip().lower() if payload.email else None,
        date_of_birth=payload.date_of_birth,
    )
    db.add(patient)
    try:
        db.commit()
        db.refresh(patient)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Patient email already exists") from exc
    return patient


@router.patch("/{patient_id}", response_model=PatientRead)
def update_patient(
    patient_id: int,
    payload: PatientUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "receptionist")),
):
    patient = db.get(Patient, patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    changes = payload.model_dump(exclude_unset=True)
    for field in ("first_name", "last_name", "phone"):
        if field in changes and changes[field] is not None:
            changes[field] = changes[field].strip()
    if "email" in changes and changes["email"] is not None:
        changes["email"] = str(changes["email"]).strip().lower()
    for field, value in changes.items():
        setattr(patient, field, value)
    try:
        db.commit()
        db.refresh(patient)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Patient email is already in use") from exc
    return patient
