import argparse
import csv
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from sqlalchemy import select
from app.database import SessionLocal
from app.models import Appointment, Doctor, Patient

CLINIC_TZ = ZoneInfo("Asia/Dushanbe")


def parse_appointment_start(raw_day: str, idx: int) -> datetime:
    cleaned = raw_day.strip()[:10]
    appt_date = date.fromisoformat(cleaned)
    minute_offset = (idx % 13) * 30
    hour = 9 + (minute_offset // 60)
    minute = minute_offset % 60
    return datetime.combine(appt_date, time(hour=hour, minute=minute), tzinfo=CLINIC_TZ)


def main() -> None:
    parser = argparse.ArgumentParser(description="Import Kaggle Medical Appointment No Shows CSV")
    parser.add_argument(
        "csv_path", type=Path, help="Path to Kaggle CSV file (e.g. data/KaggleV2-May-2016.csv)"
    )
    parser.add_argument("--limit", type=int, default=200, help="Maximum rows to import (default: 200)")
    args = parser.parse_args()

    if not args.csv_path.exists():
        raise SystemExit(f"CSV file not found: {args.csv_path}")

    with SessionLocal() as db:
        doctors = db.scalars(
            select(Doctor).where(Doctor.is_active.is_(True)).order_by(Doctor.doctor_id)
        ).all()
        if not doctors:
            raise SystemExit("No active doctors found in database.")

        existing_patients = {
            p.email: p for p in db.scalars(select(Patient).where(Patient.email.is_not(None))).all()
        }

        imported_appts = 0
        with args.csv_path.open("r", encoding="utf-8", newline="") as fh:
            reader = csv.DictReader(fh)
            for row_idx, row in enumerate(reader):
                if imported_appts >= args.limit:
                    break

                ext_pid = (row.get("PatientId") or "").split(".")[0].strip() or f"row{row_idx}"
                synthetic_email = f"kaggle.p{ext_pid}@import.local"
                patient = existing_patients.get(synthetic_email)

                if not patient:
                    try:
                        age = int(float(row.get("Age") or 30))
                    except ValueError:
                        age = 30
                    dob = (
                        date.today() - timedelta(days=age * 365)
                        if 0 <= age <= 115
                        else None
                    )
                    patient = Patient(
                        first_name=f"Patient{ext_pid[-4:]}",
                        last_name="KaggleImport",
                        phone=f"+99299{(row_idx % 9000000) + 1000000:07d}",
                        email=synthetic_email,
                        date_of_birth=dob,
                    )
                    db.add(patient)
                    db.flush()
                    existing_patients[synthetic_email] = patient

                no_show_raw = (row.get("No-show") or "").strip().lower()
                status = "no_show" if no_show_raw == "yes" else "completed"
                sms_flag = "SMS: Yes" if (row.get("SMS_received") or "").strip() == "1" else "SMS: No"

                try:
                    start_at = parse_appointment_start(row.get("AppointmentDay") or "", row_idx)
                except ValueError:
                    continue

                end_at = start_at + timedelta(minutes=30)
                doc = doctors[row_idx % len(doctors)]

                db.add(
                    Appointment(
                        patient_id=patient.patient_id,
                        doctor_id=doc.doctor_id,
                        start_at=start_at,
                        end_at=end_at,
                        status=status,
                        reason=f"Kaggle imported visit ({sms_flag})",
                    )
                )
                imported_appts += 1

        db.commit()
        print(f"Imported {imported_appts} Kaggle appointments into PostgreSQL.")


if __name__ == "__main__":
    main()
