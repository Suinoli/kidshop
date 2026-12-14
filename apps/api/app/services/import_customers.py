"""Import the legacy POS customer export.

Columns (24): Name, Phone, Email, GSTIN, Company, Billing Address 1..Pincode,
Country, Shipping fields..., Opening Balance, Credit Limit, Discount,
Default Due Date, Net Balance, Notes, Group.

Rules:
- Skip the placeholder "Default Customer".
- Normalise phone to the last 10 digits; dedupe within the file.
- Upsert by (shop_id, phone); rows without a phone are deduped by name.
- Balances/discounts are preserved as-is.
"""

from __future__ import annotations

import csv
import io

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Customer, ImportBatch, Shop
from app.services.customer_tags import apply_customer_tags, normalize_tags
from app.schemas import ImportErrorItem, ImportReport
from app.services.common import clean, normalize_phone, text_or_none, to_decimal

MAX_ERRORS = 200


def _reader(content: str) -> csv.DictReader:
    stream = io.StringIO(content.lstrip("\ufeff"))
    reader = csv.DictReader(stream)
    reader.fieldnames = [clean(name) for name in (reader.fieldnames or [])]
    return reader


def import_customers(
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
        kind="customers", shop_id=shop_id, filename=filename, dry_run=dry_run
    )
    report.rows_read = len(rows)

    all_customers = list(
        db.scalars(select(Customer).where(Customer.shop_id == shop_id))
    )
    by_phone = {c.phone: c for c in all_customers if c.phone}
    by_name_no_phone = {c.name.lower(): c for c in all_customers if not c.phone}
    seen_phones: set[str] = set()
    seen_names_without_phone: set[str] = set()
    created = 0
    updated = 0
    skipped = 0
    processed = 0

    for index, row in enumerate(rows, start=2):
        processed += 1
        # Commit in batches so a remote DB (Neon/Render) is not held in one
        # long-running transaction.
        if batch_size and not dry_run and processed % batch_size == 0:
            db.commit()
            print(f"  committed {processed}/{len(rows)} rows", flush=True)

        name = clean(row.get("Name"))
        phone = normalize_phone(row.get("Phone"))

        if not name and not phone:
            skipped += 1
            continue
        if name.lower() == "default customer":
            skipped += 1
            continue
        if phone:
            if phone in seen_phones:
                skipped += 1
                continue
            seen_phones.add(phone)
        else:
            key = name.lower()
            if key in seen_names_without_phone:
                skipped += 1
                continue
            seen_names_without_phone.add(key)

        try:
            customer = (
                by_phone.get(phone) if phone else by_name_no_phone.get(name.lower())
            )
            if customer is None:
                customer = Customer(shop_id=shop_id, name=name or (phone or "Unknown"))
                db.add(customer)
                if phone:
                    by_phone[phone] = customer
                else:
                    by_name_no_phone[name.lower()] = customer
                created += 1
            else:
                updated += 1

            customer.name = (name or customer.name)[:255]
            customer.phone = phone
            customer.email = text_or_none(row.get("Email"))
            customer.company = text_or_none(row.get("Company"))
            customer.address_line1 = text_or_none(row.get("Billing Address 1"))
            customer.address_line2 = text_or_none(row.get("Billing Address 2"))
            customer.city = text_or_none(row.get("Billing City"))
            customer.state = text_or_none(row.get("Billing State"))
            customer.pincode = text_or_none(row.get("Billing Pincode"))
            customer.country = text_or_none(row.get("Billing Country"))
            apply_customer_tags(
                customer, normalize_tags(text_or_none(row.get("Group")))
            )
            customer.notes = text_or_none(row.get("Notes"))
            customer.opening_balance = to_decimal(row.get("Opening Balance"))
            customer.net_balance = to_decimal(row.get("Net Balance"))
            customer.credit_limit = to_decimal(row.get("Credit Limit"))
            customer.discount_percent = to_decimal(row.get("Discount"))
        except Exception as exc:  # noqa: BLE001 - report per-row errors
            if len(report.errors) < MAX_ERRORS:
                report.errors.append(ImportErrorItem(row=index, message=str(exc)))
            skipped += 1

    report.created = created
    report.updated = updated
    report.skipped = skipped

    if dry_run:
        db.rollback()
        return report

    db.add(
        ImportBatch(
            shop_id=shop_id,
            kind="customers",
            filename=filename,
            dry_run=False,
            report=report.model_dump(),
        )
    )
    db.commit()
    return report
