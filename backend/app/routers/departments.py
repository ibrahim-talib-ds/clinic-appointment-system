from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Department, DoctorDepartment, User
from app.schemas import DepartmentCreate, DepartmentUpdate
from app.security import get_current_user, require_roles

router = APIRouter(prefix="/departments", tags=["Departments"])


def _serialize_department(department: Department, db: Session) -> dict:
    doctor_count = db.scalar(
        select(func.count()).select_from(DoctorDepartment).where(
            DoctorDepartment.department_id == department.department_id
        )
    ) or 0
    return {
        "department_id": department.department_id,
        "name": department.name,
        "description": department.description,
        "doctor_count": doctor_count,
        "created_at": department.created_at,
    }


@router.get("")
def list_departments(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rows = db.scalars(select(Department).order_by(Department.name)).all()
    return [_serialize_department(row, db) for row in rows]


@router.post("", status_code=201)
def create_department(
    payload: DepartmentCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    department = Department(name=payload.name.strip(), description=payload.description.strip() if payload.description else None)
    db.add(department)
    try:
        db.commit()
        db.refresh(department)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A department with this name already exists") from exc
    return _serialize_department(department, db)


@router.patch("/{department_id}")
def update_department(
    department_id: int,
    payload: DepartmentUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    department = db.get(Department, department_id)
    if not department:
        raise HTTPException(status_code=404, detail="Department not found")
    changes = payload.model_dump(exclude_unset=True)
    if "name" in changes and changes["name"] is not None:
        department.name = changes["name"].strip()
    if "description" in changes:
        department.description = changes["description"].strip() if changes["description"] else None
    try:
        db.commit()
        db.refresh(department)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Department name is already in use") from exc
    return _serialize_department(department, db)


@router.delete("/{department_id}", status_code=204)
def delete_department(
    department_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    department = db.get(Department, department_id)
    if not department:
        raise HTTPException(status_code=404, detail="Department not found")
    try:
        db.delete(department)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Remove this department from all doctors before deleting it") from exc
