"""Shop lead-credit wallet and ledger."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee, require_permission
from app.models import Employee
from app.schemas import (
    LeadCreditLedgerOut,
    LeadWalletOut,
    LeadWalletTopupIn,
)
from app.services.lead_wallet import (
    add_credits,
    get_or_create_wallet,
    ledger_entries,
)

router = APIRouter(prefix="/lead-wallet", tags=["lead-wallet"])


@router.get("", response_model=LeadWalletOut)
def read_wallet(
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    target_shop = shop_id or employee.shop_id
    ensure_shop_access(employee, target_shop)
    wallet = get_or_create_wallet(db, target_shop)
    db.commit()
    db.refresh(wallet)
    return LeadWalletOut(
        shop_id=target_shop,
        balance=int(wallet.balance or 0),
        updated_at=wallet.updated_at,
    )


@router.get("/ledger", response_model=list[LeadCreditLedgerOut])
def read_ledger(
    limit: int = Query(100, ge=1, le=500),
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    target_shop = shop_id or employee.shop_id
    ensure_shop_access(employee, target_shop)
    return ledger_entries(db, target_shop, limit=limit)


@router.post("/topup", response_model=LeadWalletOut)
def topup_wallet(
    payload: LeadWalletTopupIn,
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("settings.manage")),
):
    """Phase-1 credit grant (replace with a payment provider in Phase 2)."""
    target_shop = shop_id or employee.shop_id
    ensure_shop_access(employee, target_shop)
    wallet, _entry = add_credits(
        db,
        target_shop,
        payload.credits,
        reason="topup",
        note=payload.note or "Credit top-up",
        employee_id=employee.id,
    )
    db.commit()
    db.refresh(wallet)
    return LeadWalletOut(
        shop_id=target_shop,
        balance=int(wallet.balance or 0),
        updated_at=wallet.updated_at,
    )
