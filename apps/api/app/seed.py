from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    Employee,
    FeatureFlag,
    SellerLocation,
    SellerProfile,
    Shop,
)
from app.permissions import ROLE_PERMISSIONS
from app.security import hash_password
from app.services.onboarding import ensure_tasks
from app.services.taxonomy import seed_size_taxonomy

DEMO_PASSWORD = "demo1234"

FEATURE_FLAGS = [
    ("external_channels", "Enable external marketplace channel listings"),
    ("channel.amazon", "Amazon listings (requires partner approval)"),
    ("channel.flipkart", "Flipkart listings (requires partner approval)"),
    ("channel.myntra", "Myntra listings (requires partner approval)"),
]

SHOPS = [
    {
        "id": "s1",
        "name": "Little Bloom Boutique",
        "area": "Bandra West",
        "distance_km": Decimal("2.1"),
    },
    {
        "id": "s2",
        "name": "Tinkle Tots Kids Wear",
        "area": "Andheri East",
        "distance_km": Decimal("4.5"),
    },
    {
        "id": "s3",
        "name": "Chhota Trends",
        "area": "Powai",
        "distance_km": Decimal("6.2"),
    },
    {
        "id": "s4",
        "name": "Mini Munchkin Store",
        "area": "Juhu",
        "distance_km": Decimal("3.4"),
    },
    {
        "id": "s5",
        "name": "Angelic Kids Couture",
        "area": "Dadar West",
        "distance_km": Decimal("5.1"),
    },
]

EMPLOYEES = [
    {
        "shop_id": "s1",
        "name": "Priya Sharma",
        "email": "admin@s1.shopkid.test",
        "phone": "+91 90000 11111",
        "role": "store_admin",
    },
    {
        "shop_id": "s1",
        "name": "Rohit Verma",
        "email": "cashier@s1.shopkid.test",
        "phone": "+91 90000 11112",
        "role": "cashier",
    },
    {
        "shop_id": "s1",
        "name": "Neha Iyer",
        "email": "manager@s1.shopkid.test",
        "phone": "+91 90000 11113",
        "role": "manager",
    },
    {
        "shop_id": "s2",
        "name": "Amit Verma",
        "email": "admin@s2.shopkid.test",
        "phone": "+91 90000 22221",
        "role": "store_admin",
    },
]


def seed_database(db: Session) -> None:
    for data in SHOPS:
        if db.get(Shop, data["id"]) is None:
            db.add(Shop(**data))
    db.flush()

    # Default location per shop so inventory/POS can be location-scoped.
    for shop in SHOPS:
        has_location = db.scalar(
            select(SellerLocation).where(SellerLocation.shop_id == shop["id"])
        )
        if has_location is None:
            db.add(
                SellerLocation(
                    shop_id=shop["id"],
                    name="Main Store",
                    city=shop["area"],
                    timezone="Asia/Kolkata",
                    fulfillment_options=["pickup", "ship_from_store"],
                )
            )

    # Feature flags (external channels disabled until partner approval).
    for key, description in FEATURE_FLAGS:
        if db.scalar(select(FeatureFlag).where(FeatureFlag.key == key)) is None:
            db.add(FeatureFlag(key=key, description=description, enabled=False))

    for data in EMPLOYEES:
        exists = db.scalar(select(Employee).where(Employee.email == data["email"]))
        if exists is None:
            db.add(
                Employee(
                    **data,
                    permissions=ROLE_PERMISSIONS.get(data["role"], []),
                    status="active",
                    password_hash=hash_password(DEMO_PASSWORD),
                )
            )

    # Seller business profiles for the demo shops.
    for shop in SHOPS:
        if db.get(SellerProfile, shop["id"]) is None:
            db.add(
                SellerProfile(
                    shop_id=shop["id"],
                    business_name=shop["name"],
                    business_type="store",
                    contact_email=f"admin@{shop['id']}.shopkid.test",
                    status="active",
                    payout_status="unverified",
                )
            )
    db.flush()

    # Onboarding task scaffolding per seller.
    for shop in SHOPS:
        ensure_tasks(db, shop["id"])

    db.commit()

    # Normalised kids size taxonomy (idempotent).
    seed_size_taxonomy(db)
