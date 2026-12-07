from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Employee, Shop
from app.permissions import ROLE_PERMISSIONS
from app.security import hash_password

DEMO_PASSWORD = "demo1234"

SHOPS = [
    {"id": "s1", "name": "Little Bloom Boutique", "area": "Bandra West", "distance_km": Decimal("2.1")},
    {"id": "s2", "name": "Tinkle Tots Kids Wear", "area": "Andheri East", "distance_km": Decimal("4.5")},
    {"id": "s3", "name": "Chhota Trends", "area": "Powai", "distance_km": Decimal("6.2")},
    {"id": "s4", "name": "Mini Munchkin Store", "area": "Juhu", "distance_km": Decimal("3.4")},
    {"id": "s5", "name": "Angelic Kids Couture", "area": "Dadar West", "distance_km": Decimal("5.1")},
]

EMPLOYEES = [
    {"shop_id": "s1", "name": "Priya Sharma", "email": "admin@s1.shopkid.test", "phone": "+91 90000 11111", "role": "store_admin"},
    {"shop_id": "s1", "name": "Rohit Verma", "email": "cashier@s1.shopkid.test", "phone": "+91 90000 11112", "role": "cashier"},
    {"shop_id": "s1", "name": "Neha Iyer", "email": "manager@s1.shopkid.test", "phone": "+91 90000 11113", "role": "manager"},
    {"shop_id": "s2", "name": "Amit Verma", "email": "admin@s2.shopkid.test", "phone": "+91 90000 22221", "role": "store_admin"},
]


def seed_database(db: Session) -> None:
    for data in SHOPS:
        if db.get(Shop, data["id"]) is None:
            db.add(Shop(**data))
    db.flush()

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
    db.commit()
