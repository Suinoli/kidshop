from decimal import Decimal

from app.models import Employee, Product, ProductVariant, Tag, TagDiscount
from app.routers.products import bulk_tag_products
from app.routers.pos_sales import create_pos_sale
from app.routers.storefront import checkout_quote
from app.routers.tag_discounts import (
    delete_tag_discount,
    list_tag_discounts,
    upsert_tag_discount,
)
from app.schemas import BulkTagIn, PosSaleCreate, TagDiscountIn
from app.schemas_storefront import StoreCheckoutIn


def _employee(db, permissions=("products.manage", "pos.billing")) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Tag Manager",
        email="tag-manager@example.test",
        role="manager",
        permissions=list(permissions),
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def _product(db, name="Tagged Tee", price=Decimal("100"), tag: Tag | None = None):
    product = Product(
        shop_id="s1",
        name=name,
        category="Tops",
        unit_price=price,
        status="active",
        is_online=True,
        moderation_state="approved",
    )
    product.variants.append(
        ProductVariant(size="One Size", stock=20, raw_qty=20, unit_price=price)
    )
    if tag is not None:
        product.tags.append(tag)
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


def _tag(db, name="summer-sale") -> Tag:
    tag = Tag(shop_id="s1", name=name)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return tag


def _offer(db, tag, rule_type, tiers):
    return TagDiscount(
        shop_id="s1",
        tag_id=tag.id,
        rule_type=rule_type,
        tiers=tiers,
        status="active",
    )


def test_bulk_tag_selected_and_all_products(db):
    employee = _employee(db)
    p1 = _product(db, "Alpha Tee")
    p2 = _product(db, "Beta Fro ck")

    result = bulk_tag_products(
        BulkTagIn(tag="summer", product_ids=[p1.id]), db=db, employee=employee
    )
    assert result.updated == 1
    db.refresh(p1)
    db.refresh(p2)
    assert [t.name for t in p1.tags] == ["summer"]
    assert p2.tags == []

    result = bulk_tag_products(
        BulkTagIn(tag="summer", apply_to_all=True), db=db, employee=employee
    )
    assert result.total == 2
    assert result.updated == 1
    db.refresh(p2)
    assert [t.name for t in p2.tags] == ["summer"]

    # Removing the tag from all products works too.
    removed = bulk_tag_products(
        BulkTagIn(tag="summer", apply_to_all=True, remove=True),
        db=db,
        employee=employee,
    )
    assert removed.updated == 2


def test_tag_discount_crud(db):
    employee = _employee(db)
    tag = _tag(db)

    created = upsert_tag_discount(
        TagDiscountIn(
            tag_id=tag.id,
            rule_type="tiered",
            tiers=[{"min_qty": 1, "percent": 10}, {"min_qty": 2, "percent": 30}],
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert created.tag_name == "summer-sale"
    assert created.rule_type == "tiered"
    assert [t["percent"] for t in created.tiers] == [10, 30]

    # Upsert replaces the existing rule for the same tag.
    updated = upsert_tag_discount(
        TagDiscountIn(tag_id=tag.id, rule_type="bogo"),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert updated.id == created.id
    assert updated.rule_type == "bogo"

    listed = list_tag_discounts(shop_id="s1", db=db, employee=employee)
    assert len(listed) == 1

    delete_tag_discount(created.id, db=db, employee=employee)
    assert list_tag_discounts(shop_id="s1", db=db, employee=employee) == []


def test_pos_sale_auto_applies_tiered_tag_discount(db):
    employee = _employee(db)
    tag = _tag(db, "bundle")
    product = _product(db, "Tiered Frock", Decimal("1000"), tag)
    db.add(
        _offer(
            db,
            tag,
            "tiered",
            [{"min_qty": 1, "percent": 10}, {"min_qty": 2, "percent": 30}],
        )
    )
    db.commit()

    one = create_pos_sale(
        PosSaleCreate(items=[{"product_id": product.id, "size": "One Size", "qty": 1}]),
        db=db,
        employee=employee,
    )
    assert float(one.subtotal) == 1000.0
    assert float(one.tag_discount) == 100.0
    assert float(one.total) == 900.0
    assert one.tag_discounts[0]["tag_name"] == "bundle"
    assert one.tag_discounts[0]["percent"] == 10

    two = create_pos_sale(
        PosSaleCreate(items=[{"product_id": product.id, "size": "One Size", "qty": 2}]),
        db=db,
        employee=employee,
    )
    assert float(two.subtotal) == 2000.0
    assert float(two.tag_discount) == 600.0
    assert float(two.total) == 1400.0
    assert two.tag_discounts[0]["percent"] == 30


def test_pos_sale_auto_applies_bogo_tag_discount(db):
    employee = _employee(db)
    tag = _tag(db, "bogo-tag")
    product = _product(db, "Bogo Tee", Decimal("250"), tag)
    db.add(_offer(db, tag, "bogo", []))
    db.commit()

    sale = create_pos_sale(
        PosSaleCreate(items=[{"product_id": product.id, "size": "One Size", "qty": 3}]),
        db=db,
        employee=employee,
    )
    # 3 units -> 1 cheapest free (250 off), total 500.
    assert float(sale.subtotal) == 750.0
    assert float(sale.tag_discount) == 250.0
    assert float(sale.total) == 500.0
    assert sale.tag_discounts[0]["free_qty"] == 1


def test_storefront_quote_auto_applies_tag_discount(db):
    tag = _tag(db, "online-offer")
    product = _product(db, "Storefront Frock", Decimal("500"), tag)
    db.add(_offer(db, tag, "tiered", [{"min_qty": 2, "percent": 30}]))
    db.commit()

    quote = checkout_quote(
        StoreCheckoutIn(
            items=[{"product_id": product.id, "size": "One Size", "qty": 2}]
        ),
        db=db,
    )
    assert quote.subtotal == 1000
    assert quote.discount == 300
    # tax on 700 = 35, delivery 49
    assert quote.tax == 35
    assert quote.total == 700 + 49 + 35
