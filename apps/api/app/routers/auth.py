from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee
from app.models import Employee
from app.schemas import LoginIn, TokenOut, UnlockIn, UnlockOut
from app.security import create_access_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut)
def login(payload: LoginIn, db: Session = Depends(get_db)):
    employee = db.scalar(
        select(Employee).where(Employee.email == str(payload.email).lower().strip())
    )
    if employee is None or not verify_password(
        payload.password, employee.password_hash
    ):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if employee.status != "active":
        raise HTTPException(status_code=403, detail="Account is not active")
    return TokenOut(token=create_access_token(employee.id), employee=employee)


@router.post("/unlock", response_model=UnlockOut)
def unlock_screen(
    payload: UnlockIn,
    employee: Employee = Depends(get_current_employee),
):
    """Verify the POS screen-lock passcode for the signed-in employee.

    Returns ``ok: false`` (not a 401) on a wrong code so the client keeps the
    session and simply shows an inline error instead of being signed out.
    """
    passcode_ok = bool(
        employee.pos_passcode_hash
        and verify_password(payload.passcode, employee.pos_passcode_hash)
    )
    password_ok = verify_password(payload.passcode, employee.password_hash)
    return UnlockOut(ok=passcode_ok or password_ok)
