"""Create the first administrator interactively; run from backend/ directory."""
import getpass
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from sqlalchemy import select
from app.database import SessionLocal
from app.models import User
from app.security import hash_password

email = input("Administrator email: ").strip().lower()
password = getpass.getpass("Password (minimum 12 characters): ")
confirm = getpass.getpass("Confirm password: ")
if password != confirm:
    raise SystemExit("Passwords do not match")
try:
    password_hash = hash_password(password)
except ValueError as exc:
    raise SystemExit(str(exc))
with SessionLocal() as db:
    if db.scalar(select(User).where(User.email == email)):
        raise SystemExit("An account with this email already exists")
    db.add(User(email=email, password_hash=password_hash, role="admin", is_active=True))
    db.commit()
print("Administrator account created. Keep the credentials private.")
