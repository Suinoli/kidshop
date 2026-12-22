import pytest
from fastapi import HTTPException

from app.models import Employee
from app.routers.shops import update_shop
from app.schemas import ShopUpdate


def _admin(db) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Shop Admin",
        email="shop-admin@example.test",
        role="store_admin",
        permissions=["settings.manage"],
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def test_update_shop_profile_fields(db):
    employee = _admin(db)
    shop = update_shop(
        "s1",
        ShopUpdate(
            name="Little Bloom Kids",
            address="12 Linking Road, Bandra West, Mumbai",
            gstin="27abcde1234f1z5",
            logo_url="/api/v1/media/7",
        ),
        db=db,
        employee=employee,
    )
    assert shop.name == "Little Bloom Kids"
    assert shop.address == "12 Linking Road, Bandra West, Mumbai"
    # GSTIN is normalised to uppercase.
    assert shop.gstin == "27ABCDE1234F1Z5"
    assert shop.logo_url == "/api/v1/media/7"


def test_update_shop_can_clear_logo_without_resetting_other_fields(db):
    employee = _admin(db)
    update_shop(
        "s1",
        ShopUpdate(
            address="Old address",
            gstin="27ABCDE1234F1Z5",
            logo_url="/api/v1/media/7",
        ),
        db=db,
        employee=employee,
    )
    shop = update_shop("s1", ShopUpdate(logo_url=None), db=db, employee=employee)
    assert shop.logo_url is None
    assert shop.address == "Old address"
    assert shop.gstin == "27ABCDE1234F1Z5"


def test_update_shop_requires_settings_permission(db):
    employee = Employee(
        shop_id="s1",
        name="Cashier",
        email="cashier@example.test",
        role="cashier",
        permissions=["pos.billing"],
    )
    db.add(employee)
    db.commit()
    # Calling the dependency-free function simulates the router guard check.
    from app.deps import require_permission

    with pytest.raises(HTTPException):
        require_permission("settings.manage")(employee=employee)
