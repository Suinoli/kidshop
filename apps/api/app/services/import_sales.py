"""Import historical sales and sale-item exports into the POS tables.

The two CSV files are matched on ``sale_items.sale_id == sales.id``.

What is created:
- Missing customers are created (matched first by normalised phone, then by
  name when the sale has no phone).
- One completed ``PosSale`` per sale row, with a deterministic ``IMP-...``
  reference so re-uploading the same file is safe (duplicate references are
  skipped).
- ``PosSaleLine`` rows for the matching sale items. Items are linked to an
  existing product variant when the SKU/barcode matches; otherwise they are
  stored with ``product_id=None`` and the historical product name, which
  Rebuy Radar supports via its name-based product key.

Only completed sales are imported. This is enough for Rebuy Radar because it
reads customer + product + sale date from completed POS sales.
"""

from __future__ import annotations

import csv
import io
import json
from collections import defaultdict
from datetime import date, datetime, time, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    Customer,
    ImportBatch,
    PosSale,
    PosSaleLine,
    Product,
    ProductVariant,
    Shop,
)
from app.schemas import ImportErrorItem, ImportReport
from app.services.common import clean, normalize_phone, to_decimal, to_int

MAX_ERRORS = 200
GUEST_NAMES = {"", "guest", "guest customer", "walk-in", "walk in"}


def _reader(content: str) -> csv.DictReader:
    stream = io.StringIO(content.lstrip("\ufeff"))
    reader = csv.DictReader(stream)
    reader.fieldnames = [clean(name) for name in (reader.fieldnames or [])]
    return reader


def _parse_date(value: object) -> date | None:
    text = clean(value)
    if not text:
        return None
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).date()
    except ValueError:
        try:
            return date.fromisoformat(text[:10])
        except ValueError:
            return None


def _raw_discount(row: dict) -> Decimal:
    raw = clean(row.get("raw_data"))
    if not raw:
        return Decimal("0")
    try:
        data = json.loads(raw)
    except (TypeError, ValueError):
        return Decimal("0")
    if not isinstance(data, dict):
        return Decimal("0")
    return max(to_decimal(data.get("discount")), Decimal("0"))


def _sale_reference(sale_id: str, external_id: str, source: str) -> str:
    """Build a <=24-char stable reference; sale id is preferred."""
    base = sale_id or external_id
    if not base:
        base = f"{source or 'sale'}-{datetime.now(timezone.utc).timestamp():.0f}"
    base = "".join(ch for ch in base if ch.isalnum() or ch in "-_")
    return f"IMP-{base[:20]}" if base else "IMP-unknown"


def import_sales(
    db: Session,
    sales_content: str,
    items_content: str,
    shop_id: str,
    filename: str = "",
    dry_run: bool = False,
    employee_id: int | None = None,
    batch_size: int | None = None,
) -> ImportReport:
    if db.get(Shop, shop_id) is None:
        raise ValueError(f"Unknown shop: {shop_id}")

    sales_rows = list(_reader(sales_content))
    item_rows = list(_reader(items_content))
    report = ImportReport(
        kind="sales", shop_id=shop_id, filename=filename, dry_run=dry_run
    )
    report.rows_read = len(sales_rows)
    report.details = {
        "sales_rows": len(sales_rows),
        "sale_item_rows": len(item_rows),
        "sales_created": 0,
        "sales_skipped": 0,
        "lines_created": 0,
        "lines_skipped": 0,
        "customers_created": 0,
        "customers_matched": 0,
        "sales_without_customer": 0,
    }

    # Group items by their sale id.
    items_by_sale: dict[str, list[tuple[int, dict]]] = defaultdict(list)
    for index, row in enumerate(item_rows, start=2):
        sale_id = clean(row.get("sale_id"))
        if not sale_id:
            report.details["lines_skipped"] += 1
            if len(report.errors) < MAX_ERRORS:
                report.errors.append(
                    ImportErrorItem(row=index, message="Sale item has no sale_id")
                )
            continue
        items_by_sale[sale_id].append((index, row))

    existing_refs = set(
        db.scalars(select(PosSale.reference).where(PosSale.shop_id == shop_id))
    )
    customers = list(db.scalars(select(Customer).where(Customer.shop_id == shop_id)))
    by_phone: dict[str, Customer] = {}
    by_name_no_phone: dict[str, Customer] = {}
    for customer in customers:
        phone_key = normalize_phone(customer.phone)
        if phone_key:
            by_phone.setdefault(phone_key, customer)
        elif customer.name:
            by_name_no_phone.setdefault(customer.name.strip().lower(), customer)

    variant_rows = db.execute(
        select(
            ProductVariant.id,
            ProductVariant.product_id,
            ProductVariant.sku,
            ProductVariant.barcode,
        )
        .join(Product, Product.id == ProductVariant.product_id)
        .where(Product.shop_id == shop_id)
    ).all()
    variant_by_code: dict[str, tuple[int, int]] = {}
    for variant_id, product_id, sku, barcode in variant_rows:
        for code in (sku, barcode):
            key = clean(code).upper()
            if key:
                variant_by_code.setdefault(key, (int(product_id), int(variant_id)))

    # Aggregate customer stats so repeated historical sales increment once.
    customer_stats: dict[Customer, dict] = {}

    def _touch_customer(customer: Customer, total: Decimal, sale_day: date) -> None:
        stats = customer_stats.setdefault(
            customer, {"orders": 0, "spend": Decimal("0"), "last": None}
        )
        stats["orders"] += 1
        stats["spend"] += total
        if stats["last"] is None or sale_day > stats["last"]:
            stats["last"] = sale_day

    processed = 0
    for index, row in enumerate(sales_rows, start=2):
        processed += 1
        if batch_size and not dry_run and processed % batch_size == 0:
            db.commit()

        sale_id = clean(row.get("id"))
        source = clean(row.get("source"))
        external_id = clean(row.get("external_id"))
        reference = _sale_reference(sale_id, external_id, source)
        if reference in existing_refs:
            report.details["sales_skipped"] += 1
            report.skipped += 1
            continue

        sale_day = _parse_date(row.get("sold_at")) or _parse_date(row.get("created_at"))
        if sale_day is None:
            report.details["sales_skipped"] += 1
            report.skipped += 1
            if len(report.errors) < MAX_ERRORS:
                report.errors.append(
                    ImportErrorItem(row=index, message="Sale has no valid date")
                )
            continue

        name = clean(row.get("customer_name"))
        if name.lower() in GUEST_NAMES:
            name = ""
        phone = normalize_phone(row.get("customer_phone"))

        customer: Customer | None = None
        if phone:
            customer = by_phone.get(phone)
        elif name:
            customer = by_name_no_phone.get(name.lower())

        if customer is None and (phone or name):
            customer = Customer(
                shop_id=shop_id,
                name=(name or phone or "Unknown")[:255],
                phone=phone,
            )
            db.add(customer)
            if phone:
                by_phone[phone] = customer
            elif name:
                by_name_no_phone[name.lower()] = customer
            report.details["customers_created"] += 1
        elif customer is not None:
            report.details["customers_matched"] += 1
            # Fill in a better name for placeholder customers.
            if name and customer.name.strip().lower() in {
                "",
                "unknown",
                (customer.phone or "").lower(),
            }:
                customer.name = name[:255]
            if phone and not customer.phone:
                customer.phone = phone
                by_phone[phone] = customer

        if customer is None:
            report.details["sales_without_customer"] += 1

        # Build historical line rows for this sale.
        raw_items = items_by_sale.get(sale_id, [])
        lines: list[PosSaleLine] = []
        line_gross = Decimal("0")
        for item_index, item in raw_items:
            product_name = clean(item.get("product_name"))
            sku = clean(item.get("sku")).upper()
            if not product_name and not sku:
                report.details["lines_skipped"] += 1
                if len(report.errors) < MAX_ERRORS:
                    report.errors.append(
                        ImportErrorItem(
                            row=item_index, message="Sale item has no product name/SKU"
                        )
                    )
                continue

            qty = max(to_int(item.get("qty"), 1), 1)
            unit_price = to_decimal(item.get("unit_price"))
            line_total = (unit_price * qty).quantize(Decimal("0.01"))
            matched = variant_by_code.get(sku) if sku else None
            product_id = matched[0] if matched else None
            variant_id = matched[1] if matched else None
            size = clean(item.get("size")) or "One Size"

            lines.append(
                PosSaleLine(
                    product_id=product_id,
                    variant_id=variant_id,
                    product_name=(product_name or sku)[:255],
                    size=size[:60],
                    qty=qty,
                    unit_price=unit_price,
                    tax_percent=Decimal("0"),
                    discount_type="fixed",
                    discount_value=Decimal("0"),
                    discount=Decimal("0"),
                    line_total=line_total,
                    stock_qty=0,
                    returned_qty=0,
                )
            )
            line_gross += line_total
            report.details["lines_created"] += 1

        subtotal_text = clean(row.get("subtotal"))
        subtotal = to_decimal(subtotal_text) if subtotal_text else line_gross
        discount_text = clean(row.get("discount"))
        discount = to_decimal(discount_text) if discount_text else _raw_discount(row)
        tax_text = clean(row.get("tax_amount"))
        tax = to_decimal(tax_text) if tax_text else Decimal("0")
        total_text = clean(row.get("total_amount"))
        total = (
            to_decimal(total_text)
            if total_text
            else max(subtotal - discount + tax, Decimal("0"))
        ).quantize(Decimal("0.01"))

        payment_method = clean(row.get("payment_method")) or "Imported"
        note_bits = []
        if source:
            note_bits.append(f"source: {source}")
        if external_id:
            note_bits.append(f"order: {external_id}")
        if sale_id:
            note_bits.append(f"external sale: {sale_id}")

        sale = PosSale(
            reference=reference,
            shop_id=shop_id,
            subtotal=subtotal.quantize(Decimal("0.01")),
            discount=discount.quantize(Decimal("0.01")),
            discount_type="fixed",
            discount_value=discount.quantize(Decimal("0.01")),
            tag_discount=Decimal("0"),
            tag_discounts=[],
            payments=[{"method": payment_method, "amount": float(total)}],
            tax=tax.quantize(Decimal("0.01")),
            total=total,
            payment_method=payment_method,
            status="completed",
            sale_date=sale_day,
            note=" | ".join(note_bits)[:2000],
            google_review_status="none",
            sold_by_employee_id=employee_id,
            sales_employee_id=employee_id,
        )
        # New customers may not have an id yet; assign after flush below.
        if customer is not None:
            sale.customer = customer
        sale.lines.extend(lines)
        db.add(sale)
        existing_refs.add(reference)
        report.created += 1
        report.details["sales_created"] += 1
        if customer is not None:
            _touch_customer(customer, total, sale_day)

    # Apply aggregated customer stats.
    for customer, stats in customer_stats.items():
        customer.orders = (customer.orders or 0) + stats["orders"]
        customer.visits = (customer.visits or 0) + stats["orders"]
        customer.total_spend = (customer.total_spend or Decimal("0")) + stats["spend"]
        last_day: date | None = stats["last"]
        if last_day is not None:
            last_dt = datetime.combine(last_day, time.min, tzinfo=timezone.utc)
            if customer.last_visit is None or customer.last_visit < last_dt:
                customer.last_visit = last_dt

    if dry_run:
        db.rollback()
        return report

    db.add(
        ImportBatch(
            shop_id=shop_id,
            kind="sales",
            filename=filename,
            dry_run=False,
            report=report.model_dump(),
        )
    )
    db.commit()
    return report
