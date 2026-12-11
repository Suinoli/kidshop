from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee
from app.models import Employee
from app.permissions import ROLE_PERMISSIONS
from app.schemas import EmployeeCreate, EmployeeOut
from app.services.audit import record_audit
from app.services.events import enqueue_event

router = APIRouter(prefix="/staff", tags=["staff"])


@router.get("", response_model=list[EmployeeOut])
def list_staff(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    return list(
        db.scalars(
            select(Employee).where(Employee.shop_id == shop_id).order_by(Employee.name)
        )
    )


@router.post("", response_model=EmployeeOut, status_code=201)
def create_employee(
    payload: EmployeeCreate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if "staff.manage" not in (employee.permissions or []):
        raise HTTPException(status_code=403, detail="Missing permission: staff.manage")

    email = str(payload.email).lower().strip()
    if db.scalar(select(Employee).where(Employee.email == email)):
        raise HTTPException(status_code=409, detail="Employee email already exists")

    permissions = payload.permissions or ROLE_PERMISSIONS.get(payload.role, [])
    record = Employee(
        shop_id=employee.shop_id,
        name=payload.name.strip(),
        email=email,
        phone=payload.phone.strip(),
        role=payload.role,
        permissions=permissions,
        status="invited",
        password_hash=None,
    )
    db.add(record)
    db.flush()
    record_audit(
        db,
        action="staff.create",
        entity_type="employee",
        entity_id=str(record.id),
        actor_id=employee.id,
        shop_id=employee.shop_id,
        after={"email": email, "role": record.role, "status": record.status},
    )
    enqueue_event(
        db,
        topic="staff.invited",
        payload={"employee_id": record.id, "email": email, "shop_id": employee.shop_id},
    )
    db.commit()
    db.refresh(record)
    return record


@router.patch("/{employee_id}/status", response_model=EmployeeOut)
def update_status(
    employee_id: int,
    status: str = Query(..., pattern="^(active|disabled)$"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if "staff.manage" not in (employee.permissions or []):
        raise HTTPException(status_code=403, detail="Missing permission: staff.manage")
    record = db.get(Employee, employee_id)
    if record is None or record.shop_id != employee.shop_id:
        raise HTTPException(status_code=404, detail="Employee not found")
    before_status = record.status
    record.status = status
    record_audit(
        db,
        action="staff.status_change",
        entity_type="employee",
        entity_id=str(record.id),
        actor_id=employee.id,
        shop_id=employee.shop_id,
        before={"status": before_status},
        after={"status": status},
    )
    db.commit()
    db.refresh(record)
    return record
