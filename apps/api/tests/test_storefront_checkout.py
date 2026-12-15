from decimal import Decimal

import pytest
from fastapi import HTTPException

from app.models import Product, ProductVariant
from app.routers.storefront import (
    cancel_order,
    checkout_quote,
    get_order,
    place_order,
)
from app.schemas_storefront import StoreCheckoutIn, StorePlaceIn


def _product(db, stock: int = 5) -> Product:
    product = Product(
        shop_id="s1",
        name="Checkout Frock",
        category="Girls",
        unit_price=Decimal("100"),
        price_with_tax=Decimal("105"),
        status="active",
        is_online=True,
    )
    product.variants.append(
        ProductVariant(size="3Y", stock=stock, raw_qty=stock, unit_price=100)
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


def _place_payload(product_id: int, qty: int = 2) -> StorePlaceIn:
    return StorePlaceIn(
        items=[{"product_id": product_id, "size": "3Y", "qty": qty}],
        customer={
            "name": "Guest Buyer",
            "phone": "9876543210",
            "email": "guest@example.test",
            "address_line1": "12 Bandra Road",
            "city": "Mumbai",
            "state": "MH",
            "pincode": "400050",
        },
    )


def test_quote_and_place_order_idempotent_and_cancel(db):
    product = _product(db)

    quote = checkout_quote(
        StoreCheckoutIn(items=[{"product_id": product.id, "size": "3Y", "qty": 2}]),
        db=db,
    )
    assert len(quote.groups) == 1
    assert quote.subtotal == 200
    assert quote.delivery_fee == 49
    assert quote.tax == 10
    assert quote.total == 259
    assert quote.conflicts == []

    payload = _place_payload(product.id)
    order = place_order(payload, idempotency_key="idem-1", db=db)
    assert order.reference.startswith("ORD-")
    assert order.status == "created"
    assert order.groups[0].shop.id == "s1"
    assert order.total == 259

    db.refresh(product)
    assert product.variants[0].stock == 3

    # Replaying the same idempotency key must not deduct stock again.
    again = place_order(payload, idempotency_key="idem-1", db=db)
    assert again.reference == order.reference
    db.refresh(product)
    assert product.variants[0].stock == 3

    fetched = get_order(order.reference, phone="9876543210", db=db)
    assert fetched.reference == order.reference

    cancelled = cancel_order(order.reference, phone="9876543210", db=db)
    assert cancelled.status == "cancelled"
    db.refresh(product)
    assert product.variants[0].stock == 5


def test_checkout_blocks_when_stock_changed(db):
    product = _product(db, stock=1)

    quote = checkout_quote(
        StoreCheckoutIn(items=[{"product_id": product.id, "size": "3Y", "qty": 2}]),
        db=db,
    )
    assert quote.conflicts

    with pytest.raises(HTTPException) as raised:
        place_order(_place_payload(product.id), idempotency_key="idem-2", db=db)
    assert raised.value.status_code == 409
