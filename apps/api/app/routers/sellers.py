"""Seller onboarding & workspace API (Phase B: FR-SO-1..6).

All routes operate on the authenticated employee's own seller (shop) — the
``/me`` endpoints — which enforces tenant isolation (FR-X-1). Writes require
the ``settings.manage`` permission (owner/admin level).
"""

from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee, require_permission
from app.models import Employee, PayoutProfile, SellerLocation, SellerProfile, Shop
from app.permissions import ROLE_PERMISSIONS
from app.schemas import (
    LocationIn,
    LocationOut,
    LocationUpdate,
    OnboardingOut,
    PayoutIn,
    PayoutOut,
    SellerMeOut,
    SellerProfileIn,
    SellerProfileOut,
    SellerRegisterIn,
    TokenOut,
)
from app.security import create_access_token, hash_password
from app.services.audit import record_audit
from app.services.onboarding import ensure_tasks, onboarding_summary

router = APIRouter(prefix="/sellers", tags=["sellers"])

_manage = require_permission("settings.manage")


def _validate_timezone(tz: str) -> None:
    try:
        ZoneInfo(tz)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=422, detail=f"Invalid IANA timezone: {tz}"
        ) from exc


def _mask_account(number: str) -> str:
    digits = number.strip()
    if not digits:
        return ""
    return f"****{digits[-4:]}" if len(digits) > 4 else "****"


@router.post("/register", response_model=TokenOut, status_code=201)
def register_seller(payload: SellerRegisterIn, db: Session = Depends(get_db)):
    """Create a brand-new seller (shop + profile + default warehouse + owner)."""
    email = str(payload.contact_email).lower().strip()
    if db.scalar(select(Employee).where(Employee.email == email)):
        raise HTTPException(
            status_code=409, detail="An account with this email already exists"
        )

    ids = list(db.scalars(select(Shop.id)))
    numbers = [int(i[1:]) for i in ids if i.startswith("s") and i[1:].isdigit()]
    shop_id = f"s{(max(numbers) + 1) if numbers else 1}"

    shop = Shop(
        id=shop_id, name=payload.business_name, area=payload.city, distance_km=0
    )
    db.add(shop)
    db.flush()
    db.add(
        SellerProfile(
            shop_id=shop_id,
            business_name=payload.business_name,
            business_type=payload.business_type,
            contact_email=email,
            contact_phone=payload.contact_phone,
            status="active",
            payout_status="unverified",
        )
    )
    db.add(
        SellerLocation(
            shop_id=shop_id,
            name="Main Warehouse",
            city=payload.city,
            state=payload.state,
            postal_code=payload.postal_code,
            timezone="Asia/Kolkata",
            fulfillment_options=["pickup", "ship_from_store"],
        )
    )
    owner = Employee(
        shop_id=shop_id,
        name=payload.owner_name,
        email=email,
        role="store_admin",
        permissions=ROLE_PERMISSIONS["store_admin"],
        status="active",
        password_hash=hash_password(payload.password),
    )
    db.add(owner)
    db.flush()
    ensure_tasks(db, shop_id)
    record_audit(
        db,
        action="seller.register",
        entity_type="seller",
        entity_id=shop_id,
        actor_id=owner.id,
        shop_id=shop_id,
        after={
            "business_name": payload.business_name,
            "business_type": payload.business_type,
        },
    )
    db.commit()
    db.refresh(owner)
    return TokenOut(token=create_access_token(owner.id), employee=owner)


@router.get("/me", response_model=SellerMeOut)
def get_me(
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    shop_id = employee.shop_id
    profile = db.get(SellerProfile, shop_id)
    locations = list(
        db.scalars(
            select(SellerLocation)
            .where(SellerLocation.shop_id == shop_id)
            .order_by(SellerLocation.id)
        )
    )
    payout = db.get(PayoutProfile, shop_id)
    return SellerMeOut(
        profile=profile,
        locations=locations,
        payout=payout,
        onboarding=onboarding_summary(db, shop_id),
    )


@router.put("/me", response_model=SellerProfileOut)
def upsert_profile(
    payload: SellerProfileIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    shop_id = employee.shop_id
    profile = db.get(SellerProfile, shop_id)
    data = payload.model_dump()

    if profile is None:
        profile = SellerProfile(shop_id=shop_id, **data)
        db.add(profile)
        action = "seller.profile.create"
        before = None
    else:
        before = {
            "business_name": profile.business_name,
            "business_type": profile.business_type,
        }
        for key, value in data.items():
            setattr(profile, key, value)
        action = "seller.profile.update"

    ensure_tasks(db, shop_id)
    record_audit(
        db,
        action=action,
        entity_type="seller_profile",
        entity_id=shop_id,
        actor_id=employee.id,
        shop_id=shop_id,
        before=before,
        after={
            "business_name": profile.business_name,
            "business_type": profile.business_type,
        },
    )
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/me/locations", response_model=list[LocationOut])
def list_locations(
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    return list(
        db.scalars(
            select(SellerLocation)
            .where(SellerLocation.shop_id == employee.shop_id)
            .order_by(SellerLocation.id)
        )
    )


@router.post("/me/locations", response_model=LocationOut, status_code=201)
def create_location(
    payload: LocationIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    shop_id = employee.shop_id
    duplicate = db.scalar(
        select(SellerLocation).where(
            SellerLocation.shop_id == shop_id, SellerLocation.name == payload.name
        )
    )
    if duplicate is not None:
        raise HTTPException(status_code=409, detail="Location name already exists")

    location = SellerLocation(shop_id=shop_id, **payload.model_dump())
    db.add(location)
    db.flush()
    record_audit(
        db,
        action="seller.location.create",
        entity_type="seller_location",
        entity_id=str(location.id),
        actor_id=employee.id,
        shop_id=shop_id,
        after={
            "name": location.name,
            "city": location.city,
            "timezone": location.timezone,
        },
    )
    db.commit()
    db.refresh(location)
    return location


@router.patch("/me/locations/{location_id}", response_model=LocationOut)
def update_location(
    location_id: int,
    payload: LocationUpdate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    location = db.get(SellerLocation, location_id)
    if location is None or location.shop_id != employee.shop_id:
        raise HTTPException(status_code=404, detail="Location not found")

    updates = payload.model_dump(exclude_unset=True)
    if "timezone" in updates and updates["timezone"]:
        _validate_timezone(updates["timezone"])
    for key, value in updates.items():
        setattr(location, key, value)

    record_audit(
        db,
        action="seller.location.update",
        entity_type="seller_location",
        entity_id=str(location.id),
        actor_id=employee.id,
        shop_id=employee.shop_id,
        after=updates,
    )
    db.commit()
    db.refresh(location)
    return location


@router.put("/me/payout", response_model=PayoutOut)
def upsert_payout(
    payload: PayoutIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    shop_id = employee.shop_id
    payout = db.get(PayoutProfile, shop_id)
    if payout is None:
        payout = PayoutProfile(shop_id=shop_id)
        db.add(payout)
        action = "seller.payout.create"
    else:
        action = "seller.payout.update"

    payout.method = payload.method
    payout.account_name = payload.account_name.strip()
    payout.account_number_masked = _mask_account(payload.account_number)
    payout.ifsc = payload.ifsc.strip().upper()
    payout.upi_id = payload.upi_id.strip()
    payout.gstin = payload.gstin.strip().upper()

    record_audit(
        db,
        action=action,
        entity_type="payout_profile",
        entity_id=shop_id,
        actor_id=employee.id,
        shop_id=shop_id,
        after={
            "method": payout.method,
            "verification_status": payout.verification_status,
        },
    )
    db.commit()
    db.refresh(payout)
    return payout


@router.get("/me/onboarding", response_model=OnboardingOut)
def get_onboarding(
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    return onboarding_summary(db, employee.shop_id)


@router.post("/me/onboarding/recompute", response_model=OnboardingOut)
def recompute_onboarding(
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    return onboarding_summary(db, employee.shop_id)
