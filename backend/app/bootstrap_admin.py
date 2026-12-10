"""Create the first administrator interactively.

Run inside the backend environment with:
    python -m app.bootstrap_admin

This command refuses to run once any administrator account exists.
It never uses a built-in/default password.
"""
from getpass import getpass

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from app.database import SessionLocal
from app.models import User
from app.security import hash_password


def main() -> None:
    with SessionLocal() as db:
        # Serialize concurrent bootstrap attempts on PostgreSQL.
        db.execute(text("SELECT pg_advisory_xact_lock(741920261)"))
        existing_admins = db.scalar(
            select(func.count()).select_from(User).where(User.role == "admin")
        ) or 0
        if existing_admins:
            raise SystemExit(
                "Administrator account already exists. Use the normal admin account-management screen."
            )

        email = input("New administrator email: ").strip().lower()
        try:
            email = str(TypeAdapter(EmailStr).validate_python(email))
        except ValidationError as exc:
            raise SystemExit("Please enter a valid email address.") from exc

        full_name = input("Administrator full name: ").strip()
        if not 2 <= len(full_name) <= 160:
            raise SystemExit("Administrator name must contain 2–160 characters.")
        phone = input("Contact phone (optional): ").strip()
        if len(phone) > 30:
            raise SystemExit("Phone number must not exceed 30 characters.")

        password = getpass("New administrator password (12–128 characters): ")
        confirmation = getpass("Confirm administrator password: ")
        if password != confirmation:
            raise SystemExit("Passwords do not match.")
        try:
            password_hash = hash_password(password)
        except ValueError as exc:
            raise SystemExit(str(exc)) from exc

        db.add(User(
            email=email,
            password_hash=password_hash,
            full_name=full_name,
            phone=phone or None,
            role="admin",
            is_active=True,
        ))
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise SystemExit(
                "Could not create administrator. Check whether this email is already registered."
            ) from exc

        print(f"Administrator account created for {email}. You can now sign in.")


if __name__ == "__main__":
    main()
