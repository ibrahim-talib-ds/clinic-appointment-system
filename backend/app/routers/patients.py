from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Patient
from app.schemas import PatientCreate, PatientRead

router = APIRouter(prefix="/patients",tags=["Patients"])

@router.get("",response_model=list[PatientRead])
def list_patients(limit:int=100,offset:int=0,db:Session=Depends(get_db)):
    return db.scalars(select(Patient).order_by(Patient.last_name,Patient.first_name).limit(min(limit,500)).offset(offset)).all()

@router.post("",response_model=PatientRead,status_code=201)
def create_patient(payload:PatientCreate,db:Session=Depends(get_db)):
    patient=Patient(**payload.model_dump())
    db.add(patient)
    try:
        db.commit(); db.refresh(patient)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409,detail="Patient email already exists") from exc
    return patient
