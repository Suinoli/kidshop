"""Phase D tests: ledger, availability, reservations, policy, expiry, backfill."""

import pytest
from sqlalchemy import select

from app.models import (
    Employee,
    InventoryLedger,
    Product,
    ProductVariant,
    SellerLocation,
    StockLevel,
)
from app.routers import inventory as inventory_api
from app.services import inventory as inv


def _setup(db, stock=10, allow_negative=False, low_stock=3):
    location = SellerLocation(
        shop_id="s1",
        name="Main",
        city="Mumbai",
        postal_code="400050",
        allow_negative_stock=allow_negative,
        low_stock_threshold=low_stock,
    )
    db.add(location)
    db.flush()
    product = Product(shop_id="s1", name="Blue Tee", unit_price=100)
    db.add(product)
    db.flush()
    variant = ProductVariant(
        product_id=product.id, size="2-3Y", sku="SKU1", stock=stock
    )
    db.add(variant)
    db.commit()
    return location, product, variant


def _admin():
    emp = Employee(
        shop_id="s1",
        name="Owner",
        email="o@s1.test",
        role="store_admin",
        permissions=["inventory.manage"],
    )
    emp.id = 1
    return emp


def test_receive_and_availability(db):
    loc, _p, var = _setup(db, stock=5)
    level = inv.receive(db, var.id, loc.id, 7, reason="PO")
    db.commit()
    assert level.on_hand == 12
    assert inv.available(db, var.id, loc.id) == 12


def test_reserve_reduces_available_and_release_restores(db):
    loc, _p, var = _setup(db, stock=5)
    reservation = inv.reserve(db, var.id, loc.id, 3, order_ref="o1")
    db.commit()
    assert inv.available(db, var.id, loc.id) == 2

    inv.release(db, reservation)
    db.commit()
    assert reservation.status == "released"
    assert inv.available(db, var.id, loc.id) == 5


def test_reserve_blocks_oversell_when_disallowed(db):
    loc, _p, var = _setup(db, stock=2, allow_negative=False)
    with pytest.raises(inv.StockError):
        inv.reserve(db, var.id, loc.id, 5)


def test_reserve_allows_oversell_when_policy_true(db):
    loc, _p, var = _setup(db, stock=2, allow_negative=True)
    inv.reserve(db, var.id, loc.id, 5)
    db.commit()
    assert inv.available(db, var.id, loc.id) == -3


def test_consume_sale_decrements_and_syncs_variant(db):
    loc, _p, var = _setup(db, stock=5)
    level = inv.consume_sale(db, var.id, loc.id, 2)
    db.commit()
    assert level.on_hand == 3
    db.refresh(var)
    assert var.stock == 3


def test_consume_sale_blocks_negative_when_disallowed(db):
    loc, _p, var = _setup(db, stock=1, allow_negative=False)
    with pytest.raises(inv.StockError):
        inv.consume_sale(db, var.id, loc.id, 2)


def test_expired_reservation_released(db):
    loc, _p, var = _setup(db, stock=5)
    reservation = inv.reserve(db, var.id, loc.id, 2, ttl_minutes=-1)
    db.commit()
    released = inv.release_expired(db)
    db.commit()
    assert released >= 1
    assert reservation.status == "expired"
    assert inv.available(db, var.id, loc.id) == 5


def test_ledger_records_events_and_snapshots(db):
    loc, _p, var = _setup(db, stock=3)
    inv.receive(db, var.id, loc.id, 4, reason="PO")
    db.commit()
    rows = list(
        db.scalars(
            select(InventoryLedger)
            .where(InventoryLedger.variant_id == var.id)
            .order_by(InventoryLedger.id)
        )
    )
    types = [r.event_type for r in rows]
    assert types == ["opening", "receipt"]
    assert rows[-1].on_hand_after == 7
    assert rows[-1].available_after == 7


def test_set_on_hand_requires_reason(db):
    loc, _p, var = _setup(db, stock=5)
    with pytest.raises(inv.StockError):
        inv.set_on_hand(db, var.id, loc.id, 9, reason="")
    level = inv.set_on_hand(db, var.id, loc.id, 9, reason="stock count")
    db.commit()
    assert level.on_hand == 9


def test_backfill_creates_opening_levels(db):
    loc, _p, var = _setup(db, stock=6)
    created = inv.backfill(db, "s1", loc.id)
    db.commit()
    assert created == 1
    level = db.scalar(
        select(StockLevel).where(
            StockLevel.variant_id == var.id, StockLevel.location_id == loc.id
        )
    )
    assert level is not None and level.on_hand == 6


def test_availability_endpoint(db):
    loc, _p, var = _setup(db, stock=4)
    result = inventory_api.get_availability(
        variant_id=var.id, location_id=loc.id, db=db, employee=_admin()
    )
    assert result.available == 4  # no StockLevel yet -> falls back to variant.stock


def test_low_stock_endpoint(db):
    loc, _p, var = _setup(db, stock=2, low_stock=3)
    inv.ensure_stock(db, var.id, loc.id)
    db.commit()
    rows = inventory_api.low_stock(location_id=loc.id, db=db, employee=_admin())
    assert any(r.variant_id == var.id for r in rows)
