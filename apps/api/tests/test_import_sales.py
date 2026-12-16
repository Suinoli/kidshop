from datetime import date, timedelta
from decimal import Decimal

from app.models import Customer, PosSale, Product, ProductVariant
from app.routers.rebuy import _build_predictions
from app.services import import_sales


def _csv(rows: list[list[str]], header: list[str]) -> str:
    return "\n".join([",".join(header), *[",".join(row) for row in rows]])


def test_import_sales_creates_customers_lines_and_rebuy_predictions(db):
    product = Product(shop_id="s1", name="Boys Kurta", unit_price=Decimal("50"))
    product.variants.append(
        ProductVariant(size="2-3Y", sku="SKU-1", unit_price=Decimal("50"))
    )
    db.add(product)
    db.commit()
    product_id = product.id
    variant_id = product.variants[0].id

    sold_day = date.today() - timedelta(days=335)
    sales_csv = _csv(
        [
            [
                "sale-uuid-1",
                "shopify",
                "Ch1",
                "cust-uuid-1",
                "Asha",
                "98765 43210",
                "200.00",
                f"{sold_day.isoformat()} 10:00:00+00",
                '{"discount":0,"financialStatus":"paid"}',
                f"{sold_day.isoformat()} 10:00:00+00",
                "",
                "",
                "",
                "",
            ],
            [
                "sale-uuid-2",
                "shopify",
                "Ch2",
                "cust-uuid-2",
                "Guest Customer",
                "",
                "50.00",
                f"{sold_day.isoformat()} 11:00:00+00",
                '{"discount":0}',
                f"{sold_day.isoformat()} 11:00:00+00",
                "",
                "",
                "",
                "",
            ],
        ],
        [
            "id",
            "source",
            "external_id",
            "customer_id",
            "customer_name",
            "customer_phone",
            "total_amount",
            "sold_at",
            "raw_data",
            "created_at",
            "payment_method",
            "subtotal",
            "discount",
            "tax_amount",
        ],
    )
    items_csv = _csv(
        [
            ["sale-uuid-1", "SKU-1", "Boys Kurta - 2-3Y", "2", "50.00", "", ""],
            ["sale-uuid-1", "", "Hair Clip", "1", "100.00", "One Size", "Pink"],
            ["sale-uuid-2", "", "Toy Car", "1", "50.00", "", ""],
        ],
        ["sale_id", "sku", "product_name", "qty", "unit_price", "size", "color"],
    )

    report = import_sales(db, sales_csv, items_csv, "s1", dry_run=False)

    assert report.created == 2
    assert report.details["customers_created"] == 1
    assert report.details["sales_without_customer"] == 1
    assert report.details["lines_created"] == 3

    asha = db.query(Customer).filter_by(phone="9876543210").one()
    assert asha.orders == 1
    assert asha.total_spend == Decimal("200.00")

    sale = db.query(PosSale).filter_by(customer_id=asha.id).one()
    assert sale.status == "completed"
    assert sale.sale_date == sold_day
    assert sale.reference.startswith("IMP-")
    assert len(sale.lines) == 2
    matched_line = next(line for line in sale.lines if line.product_id is not None)
    assert matched_line.product_id == product_id
    assert matched_line.variant_id == variant_id
    assert matched_line.line_total == Decimal("100.00")
    unmatched_line = next(line for line in sale.lines if line.product_id is None)
    assert unmatched_line.product_name == "Hair Clip"

    predictions = _build_predictions(db, "s1", window_days=120, q="")
    by_product = {p.product_name: p for p in predictions}
    assert "Boys Kurta - 2-3Y" in by_product
    assert by_product["Boys Kurta - 2-3Y"].phone == "9876543210"
    assert "Hair Clip" in by_product
    assert all(p.customer_name == "Asha" for p in predictions)

    # Re-uploading the same files must not duplicate sales or lines.
    second = import_sales(db, sales_csv, items_csv, "s1", dry_run=False)
    assert second.created == 0
    assert second.skipped == 2
    assert db.query(PosSale).count() == 2
