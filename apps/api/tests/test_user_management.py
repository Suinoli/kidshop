import pytest
from fastapi import HTTPException

from app.models import Employee
from app.routers.auth import unlock_screen
from app.routers.staff import (
    create_employee,
    delete_employee,
    reset_password,
    update_employee,
)
from app.schemas import (
    EmployeeCreate,
    EmployeeUpdate,
    PasswordResetIn,
    UnlockIn,
)
from app.security import hash_password, verify_password


def _admin(db) -> Employee:
    admin = Employee(
        shop_id="s1",
        name="Shop Admin",
        email="admin@example.test",
        role="store_admin",
        permissions=["staff.manage", "settings.manage"],
        status="active",
        password_hash=hash_password("secret123"),
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def test_create_user_with_password_and_passcode(db):
    admin = _admin(db)
    created = create_employee(
        EmployeeCreate(
            name="Riya Cashier",
            email="riya@example.test",
            phone="+91 90000 00000",
            role="cashier",
            permissions=["pos.billing"],
            password="welcome123",
            passcode="4321",
        ),
        db=db,
        employee=admin,
    )
    assert created.status == "active"
    assert created.has_passcode is True
    assert verify_password("welcome123", created.password_hash)
    assert verify_password("4321", created.pos_passcode_hash)


def test_update_user_role_permissions_and_passcode(db):
    admin = _admin(db)
    created = create_employee(
        EmployeeCreate(
            name="Riya Cashier",
            email="riya@example.test",
            role="cashier",
            permissions=["pos.billing"],
            password="welcome123",
        ),
        db=db,
        employee=admin,
    )
    updated = update_employee(
        created.id,
        EmployeeUpdate(
            name="Riya Manager",
            role="manager",
            status="active",
            passcode="9876",
        ),
        db=db,
        employee=admin,
    )
    assert updated.name == "Riya Manager"
    assert updated.role == "manager"
    # Role change without explicit permissions restores role defaults.
    assert "orders.manage" in updated.permissions
    assert updated.has_passcode is True


def test_reset_password_updates_hash(db):
    admin = _admin(db)
    created = create_employee(
        EmployeeCreate(
            name="Riya Cashier",
            email="riya@example.test",
            role="cashier",
            permissions=["pos.billing"],
            password="welcome123",
        ),
        db=db,
        employee=admin,
    )
    reset = reset_password(
        created.id,
        PasswordResetIn(password="newpass123"),
        db=db,
        employee=admin,
    )
    assert verify_password("newpass123", reset.password_hash)
    assert not verify_password("welcome123", reset.password_hash)


def test_delete_user_and_cannot_delete_self(db):
    admin = _admin(db)
    created = create_employee(
        EmployeeCreate(
            name="Riya Cashier",
            email="riya@example.test",
            role="cashier",
            permissions=["pos.billing"],
            password="welcome123",
        ),
        db=db,
        employee=admin,
    )
    delete_employee(created.id, db=db, employee=admin)
    assert db.get(Employee, created.id) is None
    with pytest.raises(HTTPException):
        delete_employee(admin.id, db=db, employee=admin)


def test_unlock_accepts_passcode_or_password(db):
    admin = _admin(db)
    created = create_employee(
        EmployeeCreate(
            name="Riya Cashier",
            email="riya@example.test",
            role="cashier",
            permissions=["pos.billing"],
            password="welcome123",
            passcode="4321",
        ),
        db=db,
        employee=admin,
    )
    assert unlock_screen(UnlockIn(passcode="4321"), employee=created).ok is True
    assert unlock_screen(UnlockIn(passcode="0000"), employee=created).ok is False
    # Account password always works as a fallback.
    assert unlock_screen(UnlockIn(passcode="welcome123"), employee=created).ok is True


def test_unlock_without_passcode_falls_back_to_password(db):
    admin = _admin(db)
    assert unlock_screen(UnlockIn(passcode="secret123"), employee=admin).ok is True
    assert unlock_screen(UnlockIn(passcode="wrong"), employee=admin).ok is False
