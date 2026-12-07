from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Doctor

router=APIRouter(prefix="/doctors",tags=["Doctors"])

@router.get("")
def list_doctors(db:Session=Depends(get_db)):
    rows=db.scalars(select(Doctor).where(Doctor.is_active.is_(True)).order_by(Doctor.last_name)).all()
    return [{"doctor_id":d.doctor_id,"first_name":d.first_name,"last_name":d.last_name,
      "email":d.email,"phone":d.phone,"license_number":d.license_number,"is_active":d.is_active} for d in rows]
