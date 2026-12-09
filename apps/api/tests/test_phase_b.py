"""Phase B tests: seller profile, locations, payout, onboarding progress, RBAC."""

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.deps import require_permission
from app.models import Employee, PayoutProfile, Product, SellerProfile
from app.routers import sellers as sellers_api
from app.schemas import LocationIn, LocationUpdate, PayoutIn, SellerProfileIn
from app.services.onboarding import onboarding_summary


def _admin(shop_id: str = "s1") -> Employee:
    emp = Employee(
        shop_id=shop_id,
        name="Owner",
        email=f"owner@{shop_id}.test",
        role="store_admin",
        permissions=["settings.manage", "staff.manage"],
    )
    emp.id = 1
    return emp


def test_profile_upsert_and_me(db):
    admin = _admin()
    profile = sellers_api.upsert_profile(
        SellerProfileIn(
            business_name="Little Bloom",
            business_type="store",
            contact_email="owner@s1.test",
        ),
        db=db,
        employee=admin,
    )
    assert profile.business_name == "Little Bloom"
    assert db.get(SellerProfile, "s1") is not None

    me = sellers_api.get_me(db=db, employee=admin)
    assert me.profile is not None and me.profile.business_name == "Little Bloom"
    assert me.onboarding.total == 5
    assert me.onboarding.completed >= 1  # profile task done


def test_location_create_duplicate_and_timezone(db):
    admin = _admin()
    loc = sellers_api.create_location(
        LocationIn(name="Warehouse", city="Pune", postal_code="411001"),
        db=db,
        employee=admin,
    )
    assert loc.city == "Pune" and loc.timezone == "Asia/Kolkata"

    with pytest.raises(HTTPException) as dup:
        sellers_api.create_location(
            LocationIn(name="Warehouse", city="Pune", postal_code="411001"),
            db=db,
            employee=admin,
        )
    assert dup.value.status_code == 409

    # Pydantic rejects an invalid IANA timezone on create.
    with pytest.raises(ValidationError):
        LocationIn(name="Bad", city="X", postal_code="1", timezone="Mars/Phobos")

    # Patch validates timezone via the API and returns 422.
    with pytest.raises(HTTPException) as bad:
        sellers_api.update_location(
            loc.id, LocationUpdate(timezone="Not/AZone"), db=db, employee=admin
        )
    assert bad.value.status_code == 422


def test_payout_masks_account(db):
    admin = _admin()
    payout = sellers_api.upsert_payout(
        PayoutIn(
            method="bank",
            account_name="Little Bloom",
            account_number="123456789012",
            ifsc="hdfc0001234",
        ),
        db=db,
        employee=admin,
    )
    assert payout.account_number_masked == "****9012"
    assert payout.ifsc == "HDFC0001234"
    assert db.get(PayoutProfile, "s1") is not None


def test_onboarding_progress_completes(db):
    admin = _admin()
    sellers_api.upsert_profile(
        SellerProfileIn(
            business_name="Little Bloom",
            business_type="store",
            contact_email="o@s1.test",
        ),
        db=db,
        employee=admin,
    )
    sellers_api.create_location(
        LocationIn(name="Main", city="Mumbai", postal_code="400050"),
        db=db,
        employee=admin,
    )
    sellers_api.upsert_payout(
        PayoutIn(method="upi", upi_id="littlebloom@upi"), db=db, employee=admin
    )

    # Owner + one more employee satisfies the "staff" task.
    db.add(
        Employee(
            shop_id="s1",
            name="Owner",
            email="owner@s1.test",
            role="store_admin",
            permissions=["settings.manage"],
        )
    )
    db.add(
        Employee(
            shop_id="s1",
            name="Cashier",
            email="cash@s1.test",
            role="cashier",
            permissions=[],
        )
    )
    db.add(Product(shop_id="s1", name="Blue Tee", category="Tops"))
    db.commit()

    summary = onboarding_summary(db, "s1")
    assert summary["total"] == 5
    assert summary["completed"] == 5
    assert summary["percent"] == 100


def test_onboarding_catalog_blocked_without_profile(db):
    summary = onboarding_summary(db, "s1")
    catalog = next(t for t in summary["tasks"] if t.key == "catalog")
    assert catalog.status == "blocked"
    assert "profile" in (catalog.blocked_reason or "").lower()


def test_require_permission_denies(db):
    dep = require_permission("settings.manage")
    cashier = Employee(
        shop_id="s1",
        name="C",
        email="c@s1.test",
        role="cashier",
        permissions=["pos.billing"],
    )
    with pytest.raises(HTTPException) as exc:
        dep(employee=cashier)
    assert exc.value.status_code == 403
