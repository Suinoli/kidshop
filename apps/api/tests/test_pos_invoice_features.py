from datetime import date
from decimal import Decimal

from app.models import Employee, Product, ProductVariant
from app.routers.pos_sales import create_pos_sale, update_pos_sale
from app.schemas import PosSaleCreate


def _employee(db) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Cashier",
        email="cashier-features@example.test",
        role="cashier",
        permissions=["pos.billing"],
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def _product(db, stock: int) -> Product:
    product = Product(
        shop_id="s1",
        name="Test Tee",
        category="Tops",
        unit_price=Decimal("100"),
        status="active",
    )
    product.variants.append(
        ProductVariant(size="One Size", stock=stock, raw_qty=stock, unit_price=100)
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


def test_out_of_stock_and_custom_items_are_allowed(db):
    employee = _employee(db)
    product = _product(db, stock=0)

    sale = create_pos_sale(
        PosSaleCreate(
            sale_date=date(2026, 1, 15),
            note="back-dated",
            items=[
                {
                    "product_id": product.id,
                    "size": "One Size",
                    "qty": 2,
                    "allow_oversell": True,
                },
                {
                    "product_name": "Gift wrap",
                    "unit_price": 25,
                    "qty": 1,
                },
            ],
        ),
        db=db,
        employee=employee,
    )

    assert sale.sale_date == date(2026, 1, 15)
    assert sale.note == "back-dated"
    assert len(sale.lines) == 2
    assert any(line.product_id is None for line in sale.lines)
    # Out-of-stock line is recorded but stock stays at zero (no negative).
    db.refresh(product)
    assert product.variants[0].stock == 0


def test_edit_invoice_updates_lines_date_and_note(db):
    employee = _employee(db)
    product = _product(db, stock=5)

    sale = create_pos_sale(
        PosSaleCreate(
            items=[{"product_id": product.id, "size": "One Size", "qty": 2}],
        ),
        db=db,
        employee=employee,
    )
    db.refresh(product)
    assert product.variants[0].stock == 3

    updated = update_pos_sale(
        sale.id,
        PosSaleCreate(
            sale_date=date(2025, 12, 1),
            note="corrected",
            items=[
                {
                    "product_id": product.id,
                    "size": "One Size",
                    "qty": 1,
                    "unit_price": 90,
                    "discount_type": "percentage",
                    "discount_value": 10,
                }
            ],
        ),
        db=db,
        employee=employee,
    )

    assert updated.note == "corrected"
    assert updated.sale_date == date(2025, 12, 1)
    assert len(updated.lines) == 1
    assert updated.lines[0].qty == 1
    assert float(updated.lines[0].discount) == 9.0
    assert float(updated.lines[0].line_total) == 81.0
    db.refresh(product)
    # Restored the original 2, then deducted the edited 1.
    assert product.variants[0].stock == 4
