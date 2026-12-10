from datetime import time

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Department, Doctor, DoctorAvailability, DoctorDepartment, User
from app.schemas import AvailabilityCreate, DoctorCreate, DoctorDepartmentsUpdate, DoctorUpdate
from app.security import get_current_user, hash_password, require_roles

router = APIRouter(prefix="/doctors", tags=["Doctors"])


def _department_names(doctor_id: int, db: Session) -> list[str]:
    return list(db.scalars(
        select(Department.name)
        .join(DoctorDepartment, DoctorDepartment.department_id == Department.department_id)
        .where(DoctorDepartment.doctor_id == doctor_id)
        .order_by(DoctorDepartment.is_primary.desc(), Department.name)
    ).all())


def _department_assignments(doctor_id: int, db: Session) -> list[tuple[int, bool]]:
    rows = db.execute(
        select(DoctorDepartment.department_id, DoctorDepartment.is_primary)
        .where(DoctorDepartment.doctor_id == doctor_id)
        .order_by(DoctorDepartment.is_primary.desc(), DoctorDepartment.department_id)
    ).all()
    return [(department_id, is_primary) for department_id, is_primary in rows]


def _serialize_doctor(doctor: Doctor, db: Session, *, public: bool = False) -> dict:
    assignments = _department_assignments(doctor.doctor_id, db)
    primary = next((department_id for department_id, is_primary in assignments if is_primary), None)
    result = {
        "doctor_id": doctor.doctor_id,
        "first_name": doctor.first_name,
        "last_name": doctor.last_name,
        "phone": doctor.phone,
        "license_number": doctor.license_number,
        "is_active": doctor.is_active,
        "departments": _department_names(doctor.doctor_id, db),
        "department_ids": [department_id for department_id, _ in assignments],
        "primary_department_id": primary,
    }
    if not public:
        result["email"] = doctor.email
    return result


@router.get("/public")
def list_public_doctors(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Doctor).where(Doctor.is_active.is_(True)).order_by(Doctor.last_name, Doctor.first_name)
    ).all()
    return [_serialize_doctor(doctor, db, public=True) for doctor in rows]


@router.get("")
def list_doctors(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    query = select(Doctor).order_by(Doctor.last_name, Doctor.first_name)
    if user.role == "doctor":
        query = query.where(Doctor.doctor_id == user.doctor_id)
    elif user.role == "patient":
        query = query.where(Doctor.is_active.is_(True))
    rows = db.scalars(query).all()
    return [
        _serialize_doctor(doctor, db, public=(user.role == "patient"))
        for doctor in rows
    ]


@router.post("", status_code=201)
def create_doctor(
    payload: DoctorCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    email = str(payload.email).strip().lower()
    if db.scalar(select(Doctor).where(Doctor.email == email)):
        raise HTTPException(status_code=409, detail="A doctor with this email already exists")
    if payload.create_login:
        if not payload.password or len(payload.password) < 12:
            raise HTTPException(status_code=422, detail="A 12+ character password is required when creating a login")
        if db.scalar(select(User).where(User.email == email)):
            raise HTTPException(status_code=409, detail="A user account with this email already exists")

    try:
        doctor = Doctor(
            first_name=payload.first_name.strip(),
            last_name=payload.last_name.strip(),
            email=email,
            phone=payload.phone.strip() if payload.phone else None,
            license_number=payload.license_number.strip(),
            is_active=True,
        )
        db.add(doctor)
        db.flush()

        if payload.create_login and payload.password:
            db.add(User(
                email=email,
                password_hash=hash_password(payload.password),
                role="doctor",
                doctor_id=doctor.doctor_id,
                is_active=True,
            ))

        if payload.seed_weekday_hours:
            for dow in [1, 2, 3, 4, 5]:
                db.add(DoctorAvailability(
                    doctor_id=doctor.doctor_id,
                    day_of_week=dow,
                    start_time=time(9, 0),
                    end_time=time(17, 0),
                    slot_minutes=30,
                    is_active=True,
                ))

        db.commit()
        db.refresh(doctor)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Doctor license number or email already exists") from exc
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _serialize_doctor(doctor, db)


@router.patch("/{doctor_id}")
def update_doctor(
    doctor_id: int,
    payload: DoctorUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    doctor = db.get(Doctor, doctor_id)
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    changes = payload.model_dump(exclude_unset=True)
    if "email" in changes and changes["email"] is not None:
        changes["email"] = str(changes["email"]).strip().lower()
        existing = db.scalar(select(Doctor).where(Doctor.email == changes["email"], Doctor.doctor_id != doctor_id))
        if existing:
            raise HTTPException(status_code=409, detail="Another doctor already uses this email")
    for field in ("first_name", "last_name", "phone", "license_number"):
        if field in changes and changes[field] is not None:
            changes[field] = changes[field].strip()
    if "email" in changes and changes["email"] is not None and changes["email"] != doctor.email:
        linked_user = db.scalar(select(User).where(User.doctor_id == doctor_id))
        if linked_user:
            linked_user.email = changes["email"]
    if changes.get("is_active") is False:
        linked_user = db.scalar(select(User).where(User.doctor_id == doctor_id))
        if linked_user:
            linked_user.is_active = False
    for field, value in changes.items():
        setattr(doctor, field, value)
    try:
        db.commit()
        db.refresh(doctor)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Doctor email or license number is already in use") from exc
    return _serialize_doctor(doctor, db)


@router.put("/{doctor_id}/departments")
def set_doctor_departments(
    doctor_id: int,
    payload: DoctorDepartmentsUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    doctor = db.get(Doctor, doctor_id)
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    ids = payload.department_ids
    if ids:
        found = set(db.scalars(select(Department.department_id).where(Department.department_id.in_(ids))).all())
        if found != set(ids):
            raise HTTPException(status_code=422, detail="One or more department IDs do not exist")
    primary_id = payload.primary_department_id
    if primary_id is None and ids:
        primary_id = ids[0]
    try:
        db.execute(delete(DoctorDepartment).where(DoctorDepartment.doctor_id == doctor_id))
        for department_id in ids:
            db.add(DoctorDepartment(
                doctor_id=doctor_id,
                department_id=department_id,
                is_primary=(department_id == primary_id),
            ))
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not update doctor department assignments") from exc
    return {"doctor_id": doctor_id, "departments": _department_names(doctor_id, db), "primary_department_id": primary_id}


@router.get("/{doctor_id}/availability")
def list_doctor_availability(
    doctor_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role == "doctor" and user.doctor_id != doctor_id:
        raise HTTPException(status_code=403, detail="Doctors may view only their own availability")
    doctor = db.get(Doctor, doctor_id)
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    rows = db.scalars(
        select(DoctorAvailability)
        .where(DoctorAvailability.doctor_id == doctor_id, DoctorAvailability.is_active.is_(True))
        .order_by(DoctorAvailability.day_of_week, DoctorAvailability.start_time)
    ).all()
    return [{
        "availability_id": row.availability_id,
        "doctor_id": row.doctor_id,
        "day_of_week": row.day_of_week,
        "start_time": row.start_time.strftime("%H:%M"),
        "end_time": row.end_time.strftime("%H:%M"),
        "slot_minutes": row.slot_minutes,
        "is_active": row.is_active,
    } for row in rows]


@router.post("/{doctor_id}/availability", status_code=201)
def add_doctor_availability(
    doctor_id: int,
    payload: AvailabilityCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    doctor = db.get(Doctor, doctor_id)
    if not doctor or not doctor.is_active:
        raise HTTPException(status_code=404, detail="Active doctor not found")
    row = DoctorAvailability(
        doctor_id=doctor_id,
        day_of_week=payload.day_of_week,
        start_time=payload.start_time,
        end_time=payload.end_time,
        slot_minutes=payload.slot_minutes,
        is_active=True,
    )
    db.add(row)
    try:
        db.commit()
        db.refresh(row)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Overlapping or duplicate schedule window") from exc
    return {
        "availability_id": row.availability_id,
        "doctor_id": row.doctor_id,
        "day_of_week": row.day_of_week,
        "start_time": row.start_time.strftime("%H:%M"),
        "end_time": row.end_time.strftime("%H:%M"),
        "slot_minutes": row.slot_minutes,
        "is_active": row.is_active,
    }


@router.delete("/{doctor_id}/availability/{availability_id}", status_code=204)
def remove_doctor_availability(
    doctor_id: int,
    availability_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    row = db.get(DoctorAvailability, availability_id)
    if not row or row.doctor_id != doctor_id:
        raise HTTPException(status_code=404, detail="Availability window not found")
    row.is_active = False
    db.commit()
