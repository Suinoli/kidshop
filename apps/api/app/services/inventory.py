"""Inventory ledger, reservations and availability (Phase D: FR-INV-1..5).

StockLevel is a materialised view derived from the append-only InventoryLedger.
All mutations go through this module so every change is auditable. Callers own
the transaction (services add to the session; the router commits).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    InventoryLedger,
    Product,
    ProductVariant,
    Reservation,
    SellerLocation,
    StockLevel,
)


class StockError(Exception):
    """Raised when an inventory operation violates a rule (e.g. insufficient stock)."""


def get_location(db: Session, location_id: int) -> SellerLocation:
    location = db.get(SellerLocation, location_id)
    if location is None:
        raise StockError(f"Unknown location: {location_id}")
    return location


def default_location_id(db: Session, shop_id: str) -> int | None:
    location = db.scalar(
        select(SellerLocation)
        .where(SellerLocation.shop_id == shop_id, SellerLocation.is_active.is_(True))
        .order_by(SellerLocation.id)
        .limit(1)
    )
    return location.id if location else None


def _allow_negative(db: Session, location_id: int) -> bool:
    location = db.get(SellerLocation, location_id)
    return bool(location and location.allow_negative_stock)


def _write_ledger(
    db: Session,
    level: StockLevel,
    event_type: str,
    qty_delta: int,
    reserved_delta: int,
    *,
    reason: str = "",
    actor_id: int | None = None,
    ref_type: str | None = None,
    ref_id: str | None = None,
) -> None:
    db.add(
        InventoryLedger(
            variant_id=level.variant_id,
            location_id=level.location_id,
            event_type=event_type,
            qty_delta=qty_delta,
            reserved_delta=reserved_delta,
            on_hand_after=level.on_hand,
            reserved_after=level.reserved,
            available_after=level.available,
            reason=reason,
            actor_id=actor_id,
            ref_type=ref_type,
            ref_id=ref_id,
        )
    )


def _sync_variant(db: Session, level: StockLevel) -> None:
    variant = db.get(ProductVariant, level.variant_id)
    if variant is not None:
        variant.stock = level.available


def ensure_stock(db: Session, variant_id: int, location_id: int) -> StockLevel:
    """Return the StockLevel, creating it (opening balance) if missing."""
    level = db.scalar(
        select(StockLevel).where(
            StockLevel.variant_id == variant_id,
            StockLevel.location_id == location_id,
        )
    )
    if level is not None:
        return level
    variant = db.get(ProductVariant, variant_id)
    on_hand = variant.stock if variant else 0
    level = StockLevel(variant_id=variant_id, location_id=location_id, on_hand=on_hand)
    db.add(level)
    db.flush()
    _write_ledger(
        db,
        level,
        "opening",
        0,
        0,
        reason="initialised from variant.stock",
        ref_type="opening",
        ref_id=str(variant_id),
    )
    return level


def available(db: Session, variant_id: int, location_id: int) -> int:
    return ensure_stock(db, variant_id, location_id).available


def receive(
    db: Session,
    variant_id: int,
    location_id: int,
    qty: int,
    *,
    actor_id: int | None = None,
    reason: str = "",
) -> StockLevel:
    if qty <= 0:
        raise StockError("Quantity must be positive")
    level = ensure_stock(db, variant_id, location_id)
    level.on_hand += qty
    _write_ledger(
        db, level, "receipt", qty, 0, reason=reason or "receive", actor_id=actor_id
    )
    _sync_variant(db, level)
    return level


def set_on_hand(
    db: Session,
    variant_id: int,
    location_id: int,
    new_on_hand: int,
    *,
    actor_id: int | None = None,
    reason: str = "",
) -> StockLevel:
    if not reason.strip():
        raise StockError("An adjustment reason is required")
    level = ensure_stock(db, variant_id, location_id)
    delta = new_on_hand - level.on_hand
    level.on_hand = new_on_hand
    _write_ledger(db, level, "adjustment", delta, 0, reason=reason, actor_id=actor_id)
    _sync_variant(db, level)
    return level


def damage(
    db: Session,
    variant_id: int,
    location_id: int,
    qty: int,
    *,
    actor_id: int | None = None,
    reason: str = "",
) -> StockLevel:
    if qty <= 0:
        raise StockError("Quantity must be positive")
    level = ensure_stock(db, variant_id, location_id)
    if not _allow_negative(db, location_id) and level.on_hand - qty < level.reserved:
        raise StockError("Damaging this quantity would breach reserved stock")
    level.on_hand -= qty
    level.damaged += qty
    _write_ledger(
        db, level, "damage", -qty, 0, reason=reason or "damage", actor_id=actor_id
    )
    _sync_variant(db, level)
    return level


def transfer(
    db: Session,
    variant_id: int,
    from_location_id: int,
    to_location_id: int,
    qty: int,
    *,
    actor_id: int | None = None,
) -> None:
    if qty <= 0:
        raise StockError("Quantity must be positive")
    if from_location_id == to_location_id:
        raise StockError("Source and destination must differ")
    source = ensure_stock(db, variant_id, from_location_id)
    if (
        not _allow_negative(db, from_location_id)
        and source.on_hand - qty < source.reserved
    ):
        raise StockError("Insufficient stock to transfer")
    source.on_hand -= qty
    _write_ledger(
        db,
        source,
        "transfer",
        -qty,
        0,
        reason="transfer out",
        actor_id=actor_id,
        ref_type="location",
        ref_id=str(to_location_id),
    )
    _sync_variant(db, source)

    dest = ensure_stock(db, variant_id, to_location_id)
    dest.on_hand += qty
    _write_ledger(
        db,
        dest,
        "transfer",
        qty,
        0,
        reason="transfer in",
        actor_id=actor_id,
        ref_type="location",
        ref_id=str(from_location_id),
    )
    _sync_variant(db, dest)


def reserve(
    db: Session,
    variant_id: int,
    location_id: int,
    qty: int,
    *,
    origin: str = "web",
    order_ref: str | None = None,
    ttl_minutes: int = 15,
) -> Reservation:
    if qty <= 0:
        raise StockError("Quantity must be positive")
    level = ensure_stock(db, variant_id, location_id)
    if not _allow_negative(db, location_id) and qty > level.available:
        raise StockError(
            f"Insufficient available stock ({level.available} available, {qty} requested)"
        )
    level.reserved += qty
    _write_ledger(
        db,
        level,
        "reservation",
        0,
        qty,
        reason="reserve",
        ref_type="reservation",
        ref_id=order_ref,
    )
    _sync_variant(db, level)
    expires_at = (
        datetime.now(timezone.utc) + timedelta(minutes=ttl_minutes)
        if ttl_minutes is not None
        else None
    )
    reservation = Reservation(
        variant_id=variant_id,
        location_id=location_id,
        qty=qty,
        origin=origin,
        status="active",
        order_ref=order_ref,
        expires_at=expires_at,
    )
    db.add(reservation)
    db.flush()
    return reservation


def release(
    db: Session,
    reservation: Reservation,
    *,
    reason: str = "released",
    expired: bool = False,
) -> Reservation:
    if reservation.status != "active":
        return reservation
    level = ensure_stock(db, reservation.variant_id, reservation.location_id)
    level.reserved = max(level.reserved - reservation.qty, 0)
    reservation.status = "expired" if expired else "released"
    _write_ledger(
        db,
        level,
        "release",
        0,
        -reservation.qty,
        reason="expired" if expired else reason,
        ref_type="reservation",
        ref_id=str(reservation.id),
    )
    _sync_variant(db, level)
    return reservation


def consume_sale(
    db: Session,
    variant_id: int,
    location_id: int,
    qty: int,
    *,
    actor_id: int | None = None,
    ref_id: str | None = None,
) -> StockLevel:
    if qty <= 0:
        raise StockError("Quantity must be positive")
    level = ensure_stock(db, variant_id, location_id)
    if not _allow_negative(db, location_id) and level.on_hand - qty < 0:
        raise StockError(f"Insufficient stock for variant {variant_id}")
    level.on_hand -= qty
    _write_ledger(
        db,
        level,
        "sale",
        -qty,
        0,
        reason="sale",
        actor_id=actor_id,
        ref_type="pos_sale",
        ref_id=ref_id,
    )
    _sync_variant(db, level)
    return level


def release_expired(db: Session, now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    stmt = select(Reservation).where(
        Reservation.status == "active",
        Reservation.expires_at.is_not(None),
        Reservation.expires_at < now,
    )
    released = 0
    for reservation in db.scalars(stmt):
        release(db, reservation, reason="expired", expired=True)
        released += 1
    return released


def backfill(db: Session, shop_id: str, location_id: int) -> int:
    """Create opening StockLevels for shop variants lacking one. Returns count."""
    variants = db.scalars(
        select(ProductVariant)
        .join(Product, ProductVariant.product_id == Product.id)
        .where(Product.shop_id == shop_id)
    )
    created = 0
    for variant in variants:
        exists = db.scalar(
            select(StockLevel).where(
                StockLevel.variant_id == variant.id,
                StockLevel.location_id == location_id,
            )
        )
        if exists is None:
            level = StockLevel(
                variant_id=variant.id, location_id=location_id, on_hand=variant.stock
            )
            db.add(level)
            db.flush()
            _write_ledger(
                db,
                level,
                "opening",
                0,
                0,
                reason="backfill",
                ref_type="opening",
                ref_id=str(variant.id),
            )
            created += 1
    return created
