from decimal import Decimal

import pytest
from fastapi import HTTPException

from app.models import (
    Category,
    Employee,
    PosSetting,
    Product,
    ProductVariant,
    Tag,
)
from app.routers.catalog_meta import create_category, create_tag, list_categories
from app.routers.products import update_product
from app.routers.storefront import (
    get_product,
    list_products,
    place_order,
    transition_order,
)
from app.schemas import CategoryIn, ProductUpdate, TagIn
from app.schemas_storefront import StoreOrderTransitionIn, StorePlaceIn


def _employee(db, permissions: list[str], email: str) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Meta Manager",
        email=email,
        role="manager",
        permissions=permissions,
        status="active",
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def _product(db, stock: int = 5) -> Product:
    product = Product(
        shop_id="s1",
        name="Tagged Tee",
        category="Tops",
        unit_price=Decimal("300"),
        safety_info="Wash before use",
        status="active",
        is_online=True,
    )
    product.variants.append(
        ProductVariant(size="3Y", stock=stock, raw_qty=stock, unit_price=300)
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


def test_categories_and_tags_attach_to_product(db):
    employee = _employee(db, ["products.manage"], "meta@example.test")

    category = create_category(
        CategoryIn(name="Ethnic"), shop_id="s1", db=db, employee=employee
    )
    assert category.name == "Ethnic"
    assert [
        c.name for c in list_categories(shop_id="s1", db=db, employee=employee)
    ] == ["Ethnic"]

    tag = create_tag(TagIn(name="Festive"), shop_id="s1", db=db, employee=employee)
    assert tag.name == "Festive"
    assert db.query(Tag).count() == 1

    product = _product(db)
    update_product(
        product.id,
        ProductUpdate(category="Ethnic", tags=["Festive", "New Arrival"]),
        db=db,
        employee=employee,
    )
    db.refresh(product)
    assert product.category == "Ethnic"
    assert {t.name for t in product.tags} == {"Festive", "New Arrival"}
    assert db.query(Tag).count() == 2

    detail = get_product(product.id, db=db)
    assert sorted(detail.tags) == ["Festive", "New Arrival"]


def test_hide_out_of_stock_shop_option(db):
    product = _product(db, stock=0)
    db.add(PosSetting(shop_id="s1", hide_out_of_stock_online=True))
    db.commit()

    page = list_products(
        q="",
        category="",
        brand="",
        color="",
        occasion="",
        age_range="",
        gender="",
        size="",
        tag="",
        min_price=None,
        max_price=None,
        shop_id="",
        in_stock=False,
        sort="recommended",
        limit=24,
        offset=0,
        db=db,
    )
    assert page.total == 0


def test_order_status_transitions_and_invalid_move(db):
    employee = _employee(db, ["orders.manage"], "orders@example.test")
    product = _product(db)

    order = place_order(
        StorePlaceIn(
            items=[{"product_id": product.id, "size": "3Y", "qty": 1}],
            customer={"name": "Trans Buyer", "phone": "9111111111"},
        ),
        idempotency_key="transition-1",
        db=db,
    )

    with pytest.raises(HTTPException) as invalid:
        transition_order(
            order.reference,
            StoreOrderTransitionIn(status="shipped"),
            db=db,
            employee=employee,
        )
    assert invalid.value.status_code == 400

    for status in [
        "paid",
        "reserved",
        "picked",
        "shipped",
        "delivered",
        "returned",
        "refunded",
    ]:
        order = transition_order(
            order.reference,
            StoreOrderTransitionIn(status=status),
            db=db,
            employee=employee,
        )
    assert order.status == "refunded"
    assert order.payment_status == "refunded"
    assert any(event.event == "order.shipped" for event in order.events)
