from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from sqlalchemy import select
from app.database import SessionLocal
from app.models import Appointment, Doctor, DoctorAvailability, Patient

TZ = ZoneInfo("Asia/Dushanbe")

SAMPLE_PATIENTS = [
    ("Zarina", "Tursunova", "+992900000201", "zarina.t@example.test", date(1994, 5, 19)),
    ("Davron", "Qodirov", "+992900000202", "davron.q@example.test", date(1982, 8, 4)),
    ("Malika", "Sodiqova", "+992900000203", "malika.s@example.test", date(2000, 11, 12)),
    ("Suhrob", "Mirzoev", "+992900000204", "suhrob.m@example.test", date(1969, 2, 27)),
    ("Parvina", "Rahimova", "+992900000205", "parvina.r@example.test", date(1991, 7, 15)),
    ("Behruz", "Kholov", "+992900000206", "behruz.k@example.test", date(1988, 12, 3)),
    ("Shahnoza", "Nabiyeva", "+992900000207", "shahnoza.n@example.test", date(1996, 3, 22)),
    ("Firdavs", "Safarov", "+992900000208", "firdavs.s@example.test", date(1979, 9, 9)),
]

REASONS = [
    "Routine check-up",
    "Blood pressure follow-up",
    "Seasonal allergy consultation",
    "Pediatric wellness visit",
    "Skin rash evaluation",
    "Lab results review",
]


def main() -> None:
    with SessionLocal() as db:
        existing_emails = set(
            db.scalars(select(Patient.email).where(Patient.email.is_not(None))).all()
        )
        for first, last, phone, email, dob in SAMPLE_PATIENTS:
            if email not in existing_emails:
                db.add(
                    Patient(
                        first_name=first,
                        last_name=last,
                        phone=phone,
                        email=email,
                        date_of_birth=dob,
                    )
                )
        db.commit()

        patients = db.scalars(select(Patient).order_by(Patient.patient_id)).all()
        doctors = db.scalars(
            select(Doctor).where(Doctor.is_active.is_(True)).order_by(Doctor.doctor_id)
        ).all()
        if not patients or not doctors:
            print("Need at least one patient and one active doctor first.")
            return

        schedules = db.scalars(
            select(DoctorAvailability).where(DoctorAvailability.is_active.is_(True))
        ).all()
        schedules_by_doctor: dict[int, list[DoctorAvailability]] = {}
        for sched in schedules:
            schedules_by_doctor.setdefault(sched.doctor_id, []).append(sched)

        existing_appts = db.scalars(select(Appointment)).all()
        occupied_by_doctor: dict[int, list[tuple[datetime, datetime]]] = {
            d.doctor_id: [] for d in doctors
        }
        for appt in existing_appts:
            if appt.status in ("scheduled", "confirmed"):
                occupied_by_doctor.setdefault(appt.doctor_id, []).append(
                    (appt.start_at, appt.end_at)
                )

        created = 0
        today = datetime.now(TZ).date()

        for day_offset in range(-14, 15):
            target_date = today + timedelta(days=day_offset)
            dow = (target_date.weekday() + 1) % 7
            for idx, doc in enumerate(doctors):
                doc_scheds = [
                    s for s in schedules_by_doctor.get(doc.doctor_id, []) if s.day_of_week == dow
                ]
                for sched in doc_scheds:
                    slot_start = datetime.combine(target_date, sched.start_time, tzinfo=TZ)
                    slot_end = slot_start + timedelta(minutes=sched.slot_minutes)
                    day_end = datetime.combine(target_date, sched.end_time, tzinfo=TZ)

                    placed_for_window = 0
                    while slot_end <= day_end and placed_for_window < 2:
                        is_free = all(
                            not (slot_start < occ_end and slot_end > occ_start)
                            for occ_start, occ_end in occupied_by_doctor[doc.doctor_id]
                        )
                        if is_free:
                            patient = patients[(created + idx + abs(day_offset)) % len(patients)]
                            if day_offset < 0:
                                status = ["completed", "completed", "no_show", "cancelled"][
                                    (created + idx) % 4
                                ]
                            else:
                                status = "confirmed" if (created + idx) % 2 == 0 else "scheduled"

                            appt = Appointment(
                                patient_id=patient.patient_id,
                                doctor_id=doc.doctor_id,
                                start_at=slot_start,
                                end_at=slot_end,
                                status=status,
                                reason=REASONS[(created + idx) % len(REASONS)],
                            )
                            db.add(appt)
                            if status in ("scheduled", "confirmed"):
                                occupied_by_doctor[doc.doctor_id].append((slot_start, slot_end))
                            created += 1
                            placed_for_window += 1
                        slot_start += timedelta(minutes=sched.slot_minutes)
                        slot_end = slot_start + timedelta(minutes=sched.slot_minutes)

        db.commit()
        print(f"Seeded {created} realistic appointments across {len(patients)} patients.")


if __name__ == "__main__":
    main()
