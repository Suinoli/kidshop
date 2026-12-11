from fastapi import APIRouter, Depends, HTTPException, Query
from datetime import datetime, timezone
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee
from app.models import Customer, Employee
from app.schemas import (
    CustomerCreate,
    CustomerOut,
    CustomerPage,
    CustomerSummaryOut,
    CustomerUpdate,
)
from app.services.common import normalize_phone

router = APIRouter(prefix="/customers", tags=["customers"])


@router.get("", response_model=CustomerPage)
def list_customers(
    shop_id: str = Query("s1"),
    q: str = Query("", max_length=120),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = [Customer.shop_id == shop_id]
    if q:
        digits = normalize_phone(q)
        matches = [Customer.name.ilike(f"%{q}%")]
        if digits:
            matches.append(Customer.phone.ilike(f"%{digits}%"))
        conditions.append(or_(*matches))

    total = (
        db.scalar(select(func.count()).select_from(Customer).where(*conditions)) or 0
    )
    stmt = (
        select(Customer)
        .where(*conditions)
        .order_by(Customer.name)
        .limit(limit)
        .offset(offset)
    )
    return CustomerPage(
        items=list(db.scalars(stmt)),
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.get("/summary", response_model=CustomerSummaryOut)
def customer_summary(shop_id: str = Query("s1"), db: Session = Depends(get_db)):
    where = Customer.shop_id == shop_id
    total = db.scalar(select(func.count()).select_from(Customer).where(where)) or 0
    repeat = (
        db.scalar(
            select(func.count()).select_from(Customer).where(where, Customer.orders > 1)
        )
        or 0
    )
    avg_spend = db.scalar(select(func.avg(Customer.total_spend)).where(where)) or 0
    month_start = datetime.now(timezone.utc).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    )
    new_this_month = (
        db.scalar(
            select(func.count())
            .select_from(Customer)
            .where(
                where,
                Customer.last_visit.is_not(None),
                Customer.last_visit >= month_start,
            )
        )
        or 0
    )
    return CustomerSummaryOut(
        total=total,
        repeat_rate=round((repeat / total) * 100, 2) if total else 0.0,
        new_this_month=int(new_this_month),
        avg_spend=float(avg_spend),
    )


@router.get("/{customer_id}", response_model=CustomerOut)
def get_customer(customer_id: int, db: Session = Depends(get_db)):
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    return customer


@router.post("", response_model=CustomerOut, status_code=201)
def create_customer(
    payload: CustomerCreate,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(
            status_code=403, detail="Cannot add customers to another shop"
        )

    phone = normalize_phone(payload.phone)
    if phone:
        existing = db.scalar(
            select(Customer).where(Customer.shop_id == shop_id, Customer.phone == phone)
        )
        if existing:
            raise HTTPException(
                status_code=409, detail="Customer with this phone exists"
            )

    customer = Customer(
        shop_id=shop_id,
        name=payload.name.strip(),
        phone=phone,
        email=str(payload.email) if payload.email else None,
        notes=payload.notes,
        tags=payload.tags,
    )
    db.add(customer)
    db.commit()
    db.refresh(customer)
    return customer


@router.patch("/{customer_id}", response_model=CustomerOut)
def update_customer(
    customer_id: int,
    payload: CustomerUpdate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    """Edit a customer's contact details (name / phone)."""
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    if customer.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")

    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Name cannot be empty")
        customer.name = name

    if payload.phone is not None:
        phone = normalize_phone(payload.phone)
        if phone:
            existing = db.scalar(
                select(Customer).where(
                    Customer.shop_id == customer.shop_id,
                    Customer.phone == phone,
                    Customer.id != customer.id,
                )
            )
            if existing:
                raise HTTPException(
                    status_code=409, detail="Customer with this phone exists"
                )
        customer.phone = phone or None

    db.commit()
    db.refresh(customer)
    return customer
