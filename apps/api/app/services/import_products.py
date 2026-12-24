"""Import the legacy POS product export.

The export is variant-level: one row per product + size. Example columns:
Product, Variant, Category, Barcode, Unit Price, Price with Tax, Tax, Qty,
Show Online, Purchase Unit Price, Description, Sku Id, Product Code, Not For Sale.
"""

from __future__ import annotations

import csv
import io
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ImportBatch, Product, ProductVariant, Shop
from app.schemas import ImportErrorItem, ImportReport
from app.services.common import clean, to_decimal, to_int

MAX_ERRORS = 200


def _reader(content: str) -> csv.DictReader:
    stream = io.StringIO(content.lstrip("\ufeff"))
    reader = csv.DictReader(stream)
    reader.fieldnames = [clean(name) for name in (reader.fieldnames or [])]
    return reader


def _optional_decimal(raw: object) -> Decimal | None:
    """Parse an optional numeric column, returning None for blanks/invalid data."""
    text = clean(raw)
    if not text:
        return None
    try:
        return Decimal(text.replace(",", ""))
    except Exception:  # noqa: BLE001 - ignore malformed optional MRP
        return None


def import_products(
    db: Session,
    content: str,
    shop_id: str,
    filename: str = "",
    dry_run: bool = False,
    batch_size: int | None = None,
) -> ImportReport:
    if db.get(Shop, shop_id) is None:
        raise ValueError(f"Unknown shop: {shop_id}")

    rows = list(_reader(content))
    report = ImportReport(
        kind="products", shop_id=shop_id, filename=filename, dry_run=dry_run
    )
    report.rows_read = len(rows)

    existing = {
        product.name: product
        for product in db.scalars(select(Product).where(Product.shop_id == shop_id))
    }
    variants_cache: dict[int, dict[str, ProductVariant]] = {}

    products_created = 0
    products_updated = 0
    variants_created = 0
    variants_updated = 0
    skipped = 0
    seen_products: set[str] = set()
    processed = 0

    for index, row in enumerate(rows, start=2):
        processed += 1
        # Commit in batches so a remote DB (Neon/Render) is not held in one
        # long-running transaction with thousands of round-trips.
        if batch_size and not dry_run and processed % batch_size == 0:
            db.commit()
            print(f"  committed {processed}/{len(rows)} rows", flush=True)

        name = clean(row.get("Product"))
        if not name:
            skipped += 1
            continue

        try:
            product = existing.get(name)
            if product is None:
                product = Product(
                    shop_id=shop_id,
                    name=name,
                    category=clean(row.get("Category")),
                    legacy_product_name=name,
                )
                db.add(product)
                db.flush()
                existing[name] = product
                # Brand-new product has no existing variants - skip the SELECT.
                variants_cache[product.id] = {}
                products_created += 1
            elif name not in seen_products:
                products_updated += 1

            if name not in seen_products:
                seen_products.add(name)

            category = clean(row.get("Category"))
            description = clean(row.get("Description"))
            if category:
                product.category = category[:255]
            if description:
                product.description = description
            product.unit_price = to_decimal(row.get("Unit Price"))
            product.mrp = _optional_decimal(row.get("MRP"))
            product.price_with_tax = to_decimal(row.get("Price with Tax"))
            product.tax_percent = to_decimal(row.get("Tax"))
            product.discount_percent = to_decimal(row.get("Discount"))
            product.purchase_price = to_decimal(row.get("Purchase Unit Price"))
            show_online = clean(row.get("Show Online"))
            product.is_online = not show_online or show_online == "1"
            product.is_not_for_sale = clean(row.get("Not For Sale")) == "1"

            size = (clean(row.get("Variant")) or "One Size")[:60]
            barcode = clean(row.get("Barcode"))[:64] or None
            sku = (
                clean(row.get("Sku Id"))
                or clean(row.get("Product Code"))
                or barcode
                or None
            )
            sku = sku[:64] if sku else None
            raw_qty = to_int(row.get("Qty"), 0)
            stock = max(raw_qty, 0)

            if product.id not in variants_cache:
                variants_cache[product.id] = {
                    variant.size: variant
                    for variant in db.scalars(
                        select(ProductVariant).where(
                            ProductVariant.product_id == product.id
                        )
                    )
                }

            variant = variants_cache[product.id].get(size)
            if variant is None:
                variant = ProductVariant(product_id=product.id, size=size)
                db.add(variant)
                variants_cache[product.id][size] = variant
                variants_created += 1
            else:
                variants_updated += 1

            variant.barcode = barcode
            variant.sku = sku
            variant.raw_qty = raw_qty
            variant.stock = stock
            variant.unit_price = to_decimal(row.get("Unit Price"))
            variant.mrp = _optional_decimal(row.get("MRP"))
            variant.purchase_price = to_decimal(row.get("Purchase Unit Price"))
        except Exception as exc:  # noqa: BLE001 - report per-row errors
            if len(report.errors) < MAX_ERRORS:
                report.errors.append(ImportErrorItem(row=index, message=str(exc)))
            skipped += 1

    report.details = {
        "products_created": products_created,
        "products_updated": products_updated,
        "variants_created": variants_created,
        "variants_updated": variants_updated,
    }
    report.created = products_created + variants_created
    report.updated = products_updated + variants_updated
    report.skipped = skipped

    if dry_run:
        db.rollback()
        return report

    db.add(
        ImportBatch(
            shop_id=shop_id,
            kind="products",
            filename=filename,
            dry_run=False,
            report=report.model_dump(),
        )
    )
    db.commit()
    return report
