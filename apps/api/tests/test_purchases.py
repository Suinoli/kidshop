from datetime import date
from decimal import Decimal

import pytest
from fastapi import HTTPException

from app.models import Employee, Purchase
from app.routers.purchases import (
    create_purchase,
    get_purchase,
    list_purchases,
    purchase_summary,
    update_purchase,
)
from app.schemas import PurchaseIn


def _employee(db, permissions=None, email="purchase-manager@example.test") -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Purchase Manager",
        email=email,
        role="manager",
        permissions=permissions or ["inventory.manage"],
        status="active",
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def test_purchase_crud_filters_and_summary(db):
    employee = _employee(db)

    paid = create_purchase(
        PurchaseIn(
            vendor_name="Little Threads",
            vendor_phone="98765 43210",
            category="store",
            description="Summer stock",
            bill_number="INV-42",
            amount=12500.5,
            status="paid",
            purchase_date=date(2026, 12, 10),
            payment_method="UPI",
            notes="Delivered",
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    pending = create_purchase(
        PurchaseIn(
            vendor_name="Toy Hub",
            category="miscellaneous",
            description="Gift wrap",
            amount=800,
            status="pending",
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    assert paid.reference.startswith("PUR-")
    assert paid.vendor_phone == "9876543210"
    assert float(paid.amount) == 12500.5
    assert pending.status == "pending"
    assert pending.purchase_date == date.today()

    fetched = get_purchase(paid.id, shop_id="s1", db=db, employee=employee)
    assert fetched.vendor_name == "Little Threads"

    updated = update_purchase(
        paid.id,
        PurchaseIn(
            vendor_name="Little Threads",
            category="store",
            description="Summer stock + accessories",
            amount=15000,
            status="pending",
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert updated.status == "pending"
    assert float(updated.amount) == 15000.0

    page = list_purchases(
        shop_id="s1",
        q="threads",
        status=None,
        category=None,
        limit=25,
        offset=0,
        db=db,
        employee=employee,
    )
    assert page.total == 1
    assert page.items[0].id == paid.id
    assert page.total_value == 15000.0

    pending_page = list_purchases(
        shop_id="s1",
        q="",
        status="pending",
        category=None,
        limit=25,
        offset=0,
        db=db,
        employee=employee,
    )
    assert pending_page.total == 2

    misc_page = list_purchases(
        shop_id="s1",
        q="",
        status=None,
        category="miscellaneous",
        limit=25,
        offset=0,
        db=db,
        employee=employee,
    )
    assert misc_page.total == 1
    assert misc_page.items[0].id == pending.id

    summary = purchase_summary(shop_id="s1", db=db, employee=employee)
    assert summary.total == 2
    assert summary.total_value == 15800.0
    assert summary.pending_count == 2
    assert summary.pending_value == 15800.0
    assert summary.paid_count == 0


def test_purchase_requires_permission_and_shop_access(db):
    cashier = _employee(db, permissions=["pos.billing"], email="cashier@example.test")
    with pytest.raises(HTTPException) as exc:
        list_purchases(
            shop_id="s1",
            q="",
            status=None,
            category=None,
            limit=25,
            offset=0,
            db=db,
            employee=cashier,
        )
    assert exc.value.status_code == 403

    manager = _employee(
        db, permissions=["inventory.manage"], email="manager@example.test"
    )
    purchase = Purchase(
        reference="PUR-9999",
        shop_id="s2",
        vendor_name="Other shop vendor",
        amount=Decimal("10"),
        status="draft",
    )
    db.add(purchase)
    db.commit()
    with pytest.raises(HTTPException) as exc:
        get_purchase(purchase.id, shop_id="s1", db=db, employee=manager)
    assert exc.value.status_code == 404
