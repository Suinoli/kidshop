"""Inventory API (Phase D): availability, ledger, reservations, stock ops.

Tenant-scoped to the authenticated seller. Writes require ``inventory.manage``.
Service errors (e.g. insufficient stock) map to HTTP 409.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee, require_permission
from app.models import (
    Employee,
    Product,
    ProductVariant,
    Reservation,
    SellerLocation,
    StockLevel,
)
from app.schemas import (
    AdjustIn,
    AvailabilityOut,
    BackfillIn,
    DamageIn,
    LedgerOut,
    LowStockOut,
    ReceiveIn,
    ReserveIn,
    ReservationOut,
    StockLevelOut,
    StockRowOut,
    TransferIn,
)
from app.services import inventory as inv
from app.services.audit import record_audit

router = APIRouter(prefix="/inventory", tags=["inventory"])

_manage = require_permission("inventory.manage")


def _ensure_location(
    db: Session, location_id: int, employee: Employee
) -> SellerLocation:
    location = db.get(SellerLocation, location_id)
    if location is None or location.shop_id != employee.shop_id:
        raise HTTPException(status_code=404, detail="Location not found")
    return location


def _audit(
    db: Session, employee: Employee, action: str, ref_id: str, after: dict
) -> None:
    record_audit(
        db,
        action=action,
        entity_type="inventory",
        entity_id=ref_id,
        actor_id=employee.id,
        shop_id=employee.shop_id,
        after=after,
    )


@router.get("/availability/{variant_id}", response_model=AvailabilityOut)
def get_availability(
    variant_id: int,
    location_id: int = Query(...),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    _ensure_location(db, location_id, employee)
    level = db.scalar(
        select(StockLevel).where(
            StockLevel.variant_id == variant_id,
            StockLevel.location_id == location_id,
        )
    )
    if level is not None:
        on_hand, reserved = level.on_hand, level.reserved
    else:
        variant = db.get(ProductVariant, variant_id)
        if variant is None:
            raise HTTPException(status_code=404, detail="Variant not found")
        on_hand, reserved = variant.stock, 0
    return AvailabilityOut(
        variant_id=variant_id,
        location_id=location_id,
        on_hand=on_hand,
        reserved=reserved,
        available=on_hand - reserved,
    )


@router.get("/stock", response_model=list[StockRowOut])
def list_stock(
    location_id: int = Query(...),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    location = _ensure_location(db, location_id, employee)
    threshold = location.low_stock_threshold
    rows = db.execute(
        select(StockLevel, ProductVariant, Product)
        .join(ProductVariant, StockLevel.variant_id == ProductVariant.id)
        .join(Product, ProductVariant.product_id == Product.id)
        .where(StockLevel.location_id == location_id)
        .order_by(Product.name, ProductVariant.size)
    ).all()
    return [
        StockRowOut(
            variant_id=level.variant_id,
            product_id=product.id,
            product_name=product.name,
            size=variant.size,
            sku=variant.sku,
            location_id=level.location_id,
            on_hand=level.on_hand,
            reserved=level.reserved,
            available=level.available,
            damaged=level.damaged,
            in_transit=level.in_transit,
            low_stock=level.available <= threshold,
        )
        for level, variant, product in rows
    ]


@router.get("/ledger", response_model=list[LedgerOut])
def list_ledger(
    location_id: int = Query(...),
    variant_id: int | None = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    from app.models import InventoryLedger

    _ensure_location(db, location_id, employee)
    stmt = select(InventoryLedger).where(InventoryLedger.location_id == location_id)
    if variant_id is not None:
        stmt = stmt.where(InventoryLedger.variant_id == variant_id)
    stmt = stmt.order_by(InventoryLedger.id.desc()).limit(limit)
    return list(db.scalars(stmt))


@router.get("/low-stock", response_model=list[LowStockOut])
def low_stock(
    location_id: int = Query(...),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    location = _ensure_location(db, location_id, employee)
    threshold = location.low_stock_threshold
    rows = db.execute(
        select(StockLevel, ProductVariant, Product)
        .join(ProductVariant, StockLevel.variant_id == ProductVariant.id)
        .join(Product, ProductVariant.product_id == Product.id)
        .where(StockLevel.location_id == location_id)
    ).all()
    return [
        LowStockOut(
            variant_id=level.variant_id,
            location_id=level.location_id,
            available=level.available,
            threshold=threshold,
            product_name=product.name,
            size=variant.size,
        )
        for level, variant, product in rows
        if level.available <= threshold
    ]


@router.post("/receive", response_model=StockLevelOut)
def receive(
    payload: ReceiveIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    _ensure_location(db, payload.location_id, employee)
    try:
        level = inv.receive(
            db,
            payload.variant_id,
            payload.location_id,
            payload.qty,
            actor_id=employee.id,
            reason=payload.reason,
        )
    except inv.StockError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    _audit(
        db,
        employee,
        "inventory.receive",
        str(level.variant_id),
        {"qty": payload.qty, "on_hand": level.on_hand},
    )
    db.commit()
    db.refresh(level)
    return level


@router.post("/adjust", response_model=StockLevelOut)
def adjust(
    payload: AdjustIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    _ensure_location(db, payload.location_id, employee)
    try:
        level = inv.set_on_hand(
            db,
            payload.variant_id,
            payload.location_id,
            payload.new_on_hand,
            actor_id=employee.id,
            reason=payload.reason,
        )
    except inv.StockError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    _audit(
        db,
        employee,
        "inventory.adjust",
        str(level.variant_id),
        {"on_hand": level.on_hand, "reason": payload.reason},
    )
    db.commit()
    db.refresh(level)
    return level


@router.post("/damage", response_model=StockLevelOut)
def damage(
    payload: DamageIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    _ensure_location(db, payload.location_id, employee)
    try:
        level = inv.damage(
            db,
            payload.variant_id,
            payload.location_id,
            payload.qty,
            actor_id=employee.id,
            reason=payload.reason,
        )
    except inv.StockError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    _audit(
        db, employee, "inventory.damage", str(level.variant_id), {"qty": payload.qty}
    )
    db.commit()
    db.refresh(level)
    return level


@router.post("/transfer")
def transfer(
    payload: TransferIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    _ensure_location(db, payload.from_location_id, employee)
    _ensure_location(db, payload.to_location_id, employee)
    try:
        inv.transfer(
            db,
            payload.variant_id,
            payload.from_location_id,
            payload.to_location_id,
            payload.qty,
            actor_id=employee.id,
        )
    except inv.StockError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    _audit(
        db,
        employee,
        "inventory.transfer",
        str(payload.variant_id),
        {
            "from": payload.from_location_id,
            "to": payload.to_location_id,
            "qty": payload.qty,
        },
    )
    db.commit()
    return {"status": "ok"}


@router.post("/reserve", response_model=ReservationOut)
def reserve(
    payload: ReserveIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    _ensure_location(db, payload.location_id, employee)
    try:
        reservation = inv.reserve(
            db,
            payload.variant_id,
            payload.location_id,
            payload.qty,
            origin=payload.origin,
            order_ref=payload.order_ref,
            ttl_minutes=payload.ttl_minutes,
        )
    except inv.StockError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    _audit(
        db, employee, "inventory.reserve", str(payload.variant_id), {"qty": payload.qty}
    )
    db.commit()
    db.refresh(reservation)
    return reservation


@router.post("/reservations/{reservation_id}/release", response_model=ReservationOut)
def release_reservation(
    reservation_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    reservation = db.get(Reservation, reservation_id)
    if reservation is None:
        raise HTTPException(status_code=404, detail="Reservation not found")
    _ensure_location(db, reservation.location_id, employee)
    inv.release(db, reservation, reason="released")
    db.commit()
    db.refresh(reservation)
    return reservation


@router.post("/maintenance/release-expired")
def release_expired(
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    released = inv.release_expired(db)
    db.commit()
    return {"released": released}


@router.post("/backfill")
def backfill(
    payload: BackfillIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage),
):
    _ensure_location(db, payload.location_id, employee)
    created = inv.backfill(db, employee.shop_id, payload.location_id)
    db.commit()
    return {"created": created}
