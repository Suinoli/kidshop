from decimal import Decimal

from app.models import Employee, PosSetting, Product, ProductVariant
from app.routers.pos_sales import create_pos_sale
from app.schemas import PosSaleCreate


def _employee(db) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Tax Cashier",
        email="tax-cashier@example.test",
        role="cashier",
        permissions=["pos.billing"],
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def _product(db) -> Product:
    product = Product(
        shop_id="s1",
        name="Tax Tee",
        category="Tops",
        unit_price=Decimal("90"),
        mrp=Decimal("110"),
        tax_percent=Decimal("10"),
        status="active",
    )
    product.variants.append(
        ProductVariant(size="S", stock=5, raw_qty=5, unit_price=90, mrp=None)
    )
    product.variants.append(
        ProductVariant(size="XL", stock=5, raw_qty=5, unit_price=90, mrp=Decimal("220"))
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


def _sell(db, employee, product, size: str):
    return create_pos_sale(
        PosSaleCreate(items=[{"product_id": product.id, "size": size, "qty": 1}]),
        db=db,
        employee=employee,
    )


def test_inclusive_tax_uses_variant_mrp_and_extracts_tax(db):
    """Default tax-inclusive: MRP already contains tax from product.tax_percent."""
    employee = _employee(db)
    product = _product(db)

    sale = _sell(db, employee, product, "XL")
    # Variant MRP 220 @ 10% inclusive -> tax = 220 * 10 / 110 = 20.
    assert float(sale.subtotal) == 220.0
    assert float(sale.tax) == 20.0
    assert float(sale.total) == 220.0


def test_variant_without_mrp_falls_back_to_product_mrp(db):
    employee = _employee(db)
    product = _product(db)

    sale = _sell(db, employee, product, "S")
    # Product MRP 110 @ 10% inclusive -> tax = 10.
    assert float(sale.subtotal) == 110.0
    assert float(sale.tax) == 10.0
    assert float(sale.total) == 110.0


def test_exclusive_tax_adds_tax_on_top_of_mrp(db):
    employee = _employee(db)
    product = _product(db)
    db.add(PosSetting(shop_id="s1", tax_inclusive=False))
    db.commit()

    sale = _sell(db, employee, product, "XL")
    # Variant MRP 220 @ 10% exclusive -> tax = 22, total = 242.
    assert float(sale.subtotal) == 220.0
    assert float(sale.tax) == 22.0
    assert float(sale.total) == 242.0


def test_variant_tax_percent_overrides_product_tax(db):
    employee = _employee(db)
    product = _product(db)
    product.variants[1].tax_percent = Decimal("18")
    db.commit()

    sale = _sell(db, employee, product, "XL")
    # Variant MRP 220 with variant tax 18% inclusive -> 220 * 18 / 118.
    assert float(sale.subtotal) == 220.0
    assert float(sale.tax) == 33.56
    assert float(sale.lines[0].tax_percent) == 18.0


def test_line_price_and_tax_percent_override(db):
    employee = _employee(db)
    product = Product(
        shop_id="s1",
        name="No Tax Tee",
        category="Tops",
        unit_price=Decimal("100"),
        tax_percent=Decimal("0"),
        status="active",
    )
    product.variants.append(
        ProductVariant(size="S", stock=5, raw_qty=5, unit_price=100)
    )
    db.add(product)
    db.commit()
    db.refresh(product)

    sale = create_pos_sale(
        PosSaleCreate(
            items=[
                {
                    "product_id": product.id,
                    "size": "S",
                    "qty": 1,
                    "unit_price": 150,
                    "tax_percent": 18,
                }
            ]
        ),
        db=db,
        employee=employee,
    )

    assert float(sale.subtotal) == 150.0
    assert float(sale.tax) == 22.88  # 150 * 18 / 118 inclusive
    assert float(sale.lines[0].unit_price) == 150.0
    assert float(sale.lines[0].tax_percent) == 18.0


def test_variant_unit_price_is_used_when_no_mrp_exists(db):
    employee = _employee(db)
    product = Product(
        shop_id="s1",
        name="Legacy Imported Set",
        category="Sets",
        unit_price=Decimal("200"),
        mrp=None,
        tax_percent=Decimal("0"),
        status="active",
    )
    product.variants.append(
        ProductVariant(size="S", stock=5, raw_qty=5, unit_price=Decimal("100"))
    )
    product.variants.append(
        ProductVariant(size="XL", stock=5, raw_qty=5, unit_price=Decimal("200"))
    )
    db.add(product)
    db.commit()
    db.refresh(product)

    small = create_pos_sale(
        PosSaleCreate(items=[{"product_id": product.id, "size": "S", "qty": 1}]),
        db=db,
        employee=employee,
    )
    large = create_pos_sale(
        PosSaleCreate(items=[{"product_id": product.id, "size": "XL", "qty": 1}]),
        db=db,
        employee=employee,
    )

    assert float(small.subtotal) == 100.0
    assert float(large.subtotal) == 200.0


def test_custom_line_uses_fallback_tax_percent(db):
    employee = _employee(db)
    product = _product(db)
    sale = create_pos_sale(
        PosSaleCreate(
            tax_percent=12,
            items=[
                {
                    "product_name": "Custom Alteration",
                    "size": "One Size",
                    "qty": 1,
                    "unit_price": 100,
                }
            ],
        ),
        db=db,
        employee=employee,
    )
    assert float(sale.subtotal) == 100.0
    assert float(sale.tax) == 10.71  # 100 * 12 / 112 inclusive
    assert float(sale.lines[0].tax_percent) == 12.0
