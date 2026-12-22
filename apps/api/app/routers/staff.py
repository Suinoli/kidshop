from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee
from app.models import Employee, PosReturn, PosSale
from app.permissions import ROLE_PERMISSIONS
from app.schemas import (
    EmployeeCreate,
    EmployeeOut,
    EmployeeUpdate,
    PasswordResetIn,
)
from app.security import hash_password
from app.services.audit import record_audit
from app.services.events import enqueue_event

router = APIRouter(prefix="/staff", tags=["staff"])


def _require_staff_manage(employee: Employee) -> None:
    if "staff.manage" not in (employee.permissions or []):
        raise HTTPException(status_code=403, detail="Missing permission: staff.manage")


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
    _require_staff_manage(employee)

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
        status="active" if payload.password else "invited",
        password_hash=hash_password(payload.password) if payload.password else None,
        pos_passcode_hash=hash_password(payload.passcode) if payload.passcode else None,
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
    _require_staff_manage(employee)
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


@router.patch("/{employee_id}", response_model=EmployeeOut)
def update_employee(
    employee_id: int,
    payload: EmployeeUpdate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    _require_staff_manage(employee)
    record = db.get(Employee, employee_id)
    if record is None or record.shop_id != employee.shop_id:
        raise HTTPException(status_code=404, detail="Employee not found")

    if payload.email is not None:
        email = str(payload.email).lower().strip()
        duplicate = db.scalar(
            select(Employee).where(Employee.email == email, Employee.id != record.id)
        )
        if duplicate is not None:
            raise HTTPException(status_code=409, detail="Employee email already exists")
        record.email = email
    if payload.name is not None:
        record.name = payload.name.strip()
    if payload.phone is not None:
        record.phone = payload.phone.strip()
    if payload.role is not None:
        record.role = payload.role
        if payload.permissions is None:
            record.permissions = ROLE_PERMISSIONS.get(payload.role, [])
    if payload.permissions is not None:
        record.permissions = payload.permissions
    if payload.status is not None:
        record.status = payload.status
    if payload.passcode is not None:
        record.pos_passcode_hash = hash_password(payload.passcode)

    record_audit(
        db,
        action="staff.update",
        entity_type="employee",
        entity_id=str(record.id),
        actor_id=employee.id,
        shop_id=employee.shop_id,
        after={
            "email": record.email,
            "role": record.role,
            "status": record.status,
            "passcode_set": bool(record.pos_passcode_hash),
        },
    )
    db.commit()
    db.refresh(record)
    return record


@router.post("/{employee_id}/reset-password", response_model=EmployeeOut)
def reset_password(
    employee_id: int,
    payload: PasswordResetIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    _require_staff_manage(employee)
    record = db.get(Employee, employee_id)
    if record is None or record.shop_id != employee.shop_id:
        raise HTTPException(status_code=404, detail="Employee not found")
    record.password_hash = hash_password(payload.password)
    if record.status == "invited":
        record.status = "active"
    record_audit(
        db,
        action="staff.password_reset",
        entity_type="employee",
        entity_id=str(record.id),
        actor_id=employee.id,
        shop_id=employee.shop_id,
        after={"email": record.email, "status": record.status},
    )
    db.commit()
    db.refresh(record)
    return record


@router.delete("/{employee_id}", status_code=204)
def delete_employee(
    employee_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    _require_staff_manage(employee)
    if employee_id == employee.id:
        raise HTTPException(
            status_code=400, detail="You cannot delete your own account"
        )
    record = db.get(Employee, employee_id)
    if record is None or record.shop_id != employee.shop_id:
        raise HTTPException(status_code=404, detail="Employee not found")

    if record.role == "store_admin":
        other_admins = db.scalar(
            select(func.count(Employee.id)).where(
                Employee.shop_id == employee.shop_id,
                Employee.role == "store_admin",
                Employee.status == "active",
                Employee.id != record.id,
            )
        )
        if not other_admins:
            raise HTTPException(
                status_code=400,
                detail="Cannot delete the last active store admin",
            )

    # Detach historical records that do not cascade on delete.
    db.execute(
        update(PosSale)
        .where(PosSale.sold_by_employee_id == employee_id)
        .values(sold_by_employee_id=None)
    )
    db.execute(
        update(PosSale)
        .where(PosSale.sales_employee_id == employee_id)
        .values(sales_employee_id=None)
    )
    db.execute(
        update(PosReturn)
        .where(PosReturn.processed_by_employee_id == employee_id)
        .values(processed_by_employee_id=None)
    )
    record_audit(
        db,
        action="staff.delete",
        entity_type="employee",
        entity_id=str(record.id),
        actor_id=employee.id,
        shop_id=employee.shop_id,
        before={"email": record.email, "role": record.role},
    )
    db.delete(record)
    db.commit()
