from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Employee
from app.schemas import LoginIn, TokenOut
from app.security import create_access_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut)
def login(payload: LoginIn, db: Session = Depends(get_db)):
    employee = db.scalar(
        select(Employee).where(Employee.email == str(payload.email).lower().strip())
    )
    if employee is None or not verify_password(payload.password, employee.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if employee.status != "active":
        raise HTTPException(status_code=403, detail="Account is not active")
    return TokenOut(token=create_access_token(employee.id), employee=employee)
