"""Vendor purchases: CRUD with status/category filters and pagination."""

from datetime import date
from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee
from app.models import Employee, Purchase
from app.schemas import (
    PurchaseIn,
    PurchaseOut,
    PurchasePage,
    PurchaseSummaryOut,
)
from app.services.common import normalize_phone

router = APIRouter(prefix="/purchases", tags=["purchases"])

MONEY = Decimal("0.01")
PURCHASE_PERMISSIONS = {"inventory.manage", "orders.manage"}


def _require_access(employee: Employee, shop_id: str) -> None:
    if employee.shop_id != shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    if not PURCHASE_PERMISSIONS.intersection(employee.permissions or []):
        raise HTTPException(
            status_code=403, detail="Missing permission to manage purchases"
        )


def _money(value: object) -> Decimal:
    return Decimal(str(value)).quantize(MONEY)


def _conditions(
    shop_id: str,
    q: str = "",
    status: str = "",
    category: str = "",
) -> list:
    conditions = [Purchase.shop_id == shop_id]
    if status:
        conditions.append(Purchase.status == status)
    if category:
        conditions.append(Purchase.category == category)
    needle = q.strip()
    if needle:
        pattern = f"%{needle}%"
        conditions.append(
            or_(
                Purchase.reference.ilike(pattern),
                Purchase.vendor_name.ilike(pattern),
                Purchase.vendor_phone.ilike(pattern),
                Purchase.description.ilike(pattern),
                Purchase.bill_number.ilike(pattern),
                Purchase.notes.ilike(pattern),
            )
        )
    return conditions


def _apply_payload(purchase: Purchase, payload: PurchaseIn) -> None:
    purchase.vendor_name = payload.vendor_name.strip()[:160]
    purchase.vendor_phone = normalize_phone(payload.vendor_phone)
    purchase.category = payload.category
    purchase.description = (payload.description or "").strip()
    purchase.bill_number = (payload.bill_number or "").strip()[:64]
    purchase.amount = _money(payload.amount)
    purchase.status = payload.status
    purchase.purchase_date = payload.purchase_date or date.today()
    purchase.payment_method = (payload.payment_method or "").strip()[:24]
    purchase.notes = (payload.notes or "").strip()


@router.get("", response_model=PurchasePage)
def list_purchases(
    shop_id: str = Query("s1"),
    q: str = Query("", max_length=120),
    status: str | None = Query(None, pattern="^(paid|pending|cancelled|draft)$"),
    category: str | None = Query(None, pattern="^(store|assets|miscellaneous)$"),
    limit: int = Query(25, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    _require_access(employee, shop_id)
    conditions = _conditions(shop_id, q, status or "", category or "")

    total = (
        db.scalar(select(func.count()).select_from(Purchase).where(*conditions)) or 0
    )
    total_value = (
        db.scalar(
            select(func.coalesce(func.sum(Purchase.amount), 0)).where(*conditions)
        )
        or 0
    )
    order_day = func.coalesce(Purchase.purchase_date, func.date(Purchase.created_at))
    stmt = (
        select(Purchase)
        .where(*conditions)
        .order_by(order_day.desc(), Purchase.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return PurchasePage(
        items=list(db.scalars(stmt)),
        total=int(total),
        total_value=float(total_value),
        limit=limit,
        offset=offset,
    )


@router.get("/summary", response_model=PurchaseSummaryOut)
def purchase_summary(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    _require_access(employee, shop_id)
    base = [Purchase.shop_id == shop_id]
    total = db.scalar(select(func.count()).select_from(Purchase).where(*base)) or 0
    total_value = (
        db.scalar(select(func.coalesce(func.sum(Purchase.amount), 0)).where(*base)) or 0
    )

    def _status_sum(status: str) -> Decimal:
        return db.scalar(
            select(func.coalesce(func.sum(Purchase.amount), 0)).where(
                *base, Purchase.status == status
            )
        ) or Decimal("0")

    def _status_count(status: str) -> int:
        return int(
            db.scalar(
                select(func.count())
                .select_from(Purchase)
                .where(*base, Purchase.status == status)
            )
            or 0
        )

    return PurchaseSummaryOut(
        total=int(total),
        total_value=float(total_value),
        paid_value=float(_status_sum("paid")),
        pending_value=float(_status_sum("pending")),
        drafts_value=float(_status_sum("draft")),
        paid_count=_status_count("paid"),
        pending_count=_status_count("pending"),
        draft_count=_status_count("draft"),
        cancelled_count=_status_count("cancelled"),
    )


@router.get("/{purchase_id}", response_model=PurchaseOut)
def get_purchase(
    purchase_id: int,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    _require_access(employee, shop_id)
    purchase = db.get(Purchase, purchase_id)
    if purchase is None or purchase.shop_id != shop_id:
        raise HTTPException(status_code=404, detail="Purchase not found")
    return purchase


@router.post("", response_model=PurchaseOut, status_code=201)
def create_purchase(
    payload: PurchaseIn,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    _require_access(employee, shop_id)
    purchase = Purchase(
        reference=f"TMP-{uuid4().hex[:12]}",
        shop_id=shop_id,
        created_by_employee_id=employee.id,
    )
    _apply_payload(purchase, payload)
    db.add(purchase)
    db.flush()
    purchase.reference = f"PUR-{1000 + purchase.id}"
    db.commit()
    db.refresh(purchase)
    return purchase


@router.put("/{purchase_id}", response_model=PurchaseOut)
def update_purchase(
    purchase_id: int,
    payload: PurchaseIn,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    _require_access(employee, shop_id)
    purchase = db.get(Purchase, purchase_id)
    if purchase is None or purchase.shop_id != shop_id:
        raise HTTPException(status_code=404, detail="Purchase not found")
    _apply_payload(purchase, payload)
    db.commit()
    db.refresh(purchase)
    return purchase
