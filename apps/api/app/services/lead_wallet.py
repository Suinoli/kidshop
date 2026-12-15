"""Lead credit wallet: balance + append-only ledger."""

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import LeadCreditLedger, LeadWallet


def get_or_create_wallet(db: Session, shop_id: str) -> LeadWallet:
    wallet = db.scalar(select(LeadWallet).where(LeadWallet.shop_id == shop_id))
    if wallet is None:
        wallet = LeadWallet(shop_id=shop_id, balance=0)
        db.add(wallet)
        db.flush()
    return wallet


def add_credits(
    db: Session,
    shop_id: str,
    delta: int,
    *,
    reason: str = "topup",
    note: str = "",
    ref_type: str = "",
    ref_id: str = "",
    employee_id: int | None = None,
) -> tuple[LeadWallet, LeadCreditLedger]:
    """Apply a positive/negative ledger entry atomically; never goes negative."""
    wallet = db.scalar(
        select(LeadWallet).where(LeadWallet.shop_id == shop_id).with_for_update()
    )
    if wallet is None:
        wallet = LeadWallet(shop_id=shop_id, balance=0)
        db.add(wallet)
        db.flush()
    new_balance = int(wallet.balance or 0) + int(delta)
    if new_balance < 0:
        raise ValueError("Insufficient credits")
    wallet.balance = new_balance
    entry = LeadCreditLedger(
        shop_id=shop_id,
        delta=int(delta),
        reason=reason,
        balance_after=new_balance,
        ref_type=ref_type,
        ref_id=ref_id,
        note=(note or "").strip(),
        created_by_employee_id=employee_id,
    )
    db.add(entry)
    db.flush()
    return wallet, entry


def wallet_balance(db: Session, shop_id: str) -> int:
    wallet = db.scalar(select(LeadWallet).where(LeadWallet.shop_id == shop_id))
    return int(wallet.balance) if wallet else 0


def ledger_entries(
    db: Session, shop_id: str, limit: int = 100
) -> list[LeadCreditLedger]:
    return list(
        db.scalars(
            select(LeadCreditLedger)
            .where(LeadCreditLedger.shop_id == shop_id)
            .order_by(LeadCreditLedger.id.desc())
            .limit(limit)
        )
    )


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)
