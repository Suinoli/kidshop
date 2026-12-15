"""Import shop leads (lead management) from CSV.

Supports the standard lead-management columns (Name, Phone, Email, Company,
City, Source, Stage, Notes, Tags) plus an optional Gender column which is
mapped to the shop's ``man`` / ``women`` tag convention.

Rules:
- Skip blank rows.
- Normalise phone to the last 10 digits; dedupe within the file.
- Upsert by (shop_id, phone); rows without a phone are deduped by name.
- Existing tags are merged with imported tags (gender adds ``man``/``women``).
- Platform lead snapshots (``lead_type='platform'``) are left untouched.
"""

from __future__ import annotations

import csv
import io

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ImportBatch, Lead, Shop
from app.schemas import ImportErrorItem, ImportReport
from app.services.common import clean, normalize_phone, text_or_none
from app.services.customer_tags import normalize_tags

MAX_ERRORS = 200
VALID_STAGES = {"new", "contacted", "qualified", "converted", "lost"}

HEADER_ALIASES: dict[str, tuple[str, ...]] = {
    "name": (
        "name",
        "full_name",
        "lead_name",
        "contact_name",
        "contact",
        "customer_name",
    ),
    "phone": (
        "phone",
        "mobile",
        "phone_number",
        "mobile_number",
        "whatsapp",
        "whatsapp_number",
        "contact_number",
    ),
    "email": ("email", "email_address", "mail"),
    "company": ("company", "organisation", "organization"),
    "city": ("city", "town", "location"),
    "source": ("source", "lead_source", "channel"),
    "stage": ("stage", "status", "lead_stage"),
    "notes": ("notes", "note", "remarks", "comment", "comments"),
    "tags": ("tags", "tag", "labels", "label", "groups", "group"),
    "gender": ("gender", "sex"),
}

GENDER_TAGS = {
    "male": "man",
    "man": "man",
    "m": "man",
    "boy": "man",
    "female": "women",
    "woman": "women",
    "women": "women",
    "f": "women",
    "girl": "women",
    "w": "women",
}


def _norm_header(value: str) -> str:
    return clean(value).lower().replace("-", "_").replace(" ", "_").strip("_")


def _reader(content: str) -> csv.DictReader:
    stream = io.StringIO(content.lstrip("\ufeff"))
    reader = csv.DictReader(stream)
    reader.fieldnames = [clean(name) for name in (reader.fieldnames or [])]
    return reader


def _value(row: dict, header_map: dict[str, str], field: str) -> str:
    header = header_map.get(field)
    if header is None:
        return ""
    return clean(row.get(header))


def _gender_tag(raw: object) -> str | None:
    key = clean(raw).lower()
    return GENDER_TAGS.get(key)


def _merge_tags(existing: list[str], incoming: list[str]) -> list[str]:
    return normalize_tags([*existing, *incoming])


def import_leads(
    db: Session,
    content: str,
    shop_id: str,
    filename: str = "",
    dry_run: bool = False,
) -> ImportReport:
    if db.get(Shop, shop_id) is None:
        raise ValueError(f"Unknown shop: {shop_id}")

    rows = list(_reader(content))
    report = ImportReport(
        kind="leads", shop_id=shop_id, filename=filename, dry_run=dry_run
    )
    report.rows_read = len(rows)

    header_map: dict[str, str] = {}
    if rows:
        normalized = {
            _norm_header(header): header for header in rows[0].keys() if header
        }
        for field, aliases in HEADER_ALIASES.items():
            for alias in aliases:
                if alias in normalized:
                    header_map[field] = normalized[alias]
                    break

    existing_leads = list(
        db.scalars(
            select(Lead).where(Lead.shop_id == shop_id, Lead.lead_type == "shop")
        )
    )
    by_phone = {lead.phone: lead for lead in existing_leads if lead.phone}
    by_name_no_phone = {
        lead.name.lower(): lead for lead in existing_leads if not lead.phone
    }
    seen_phones: set[str] = set()
    seen_names_without_phone: set[str] = set()

    created = 0
    updated = 0
    skipped = 0
    tags_added = 0

    for index, row in enumerate(rows, start=2):
        name = _value(row, header_map, "name")
        phone = normalize_phone(_value(row, header_map, "phone"))

        if not name and not phone:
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
            lead = by_phone.get(phone) if phone else by_name_no_phone.get(name.lower())
            is_new = lead is None
            if lead is None:
                lead = Lead(
                    shop_id=shop_id,
                    name=(name or phone or "Unknown")[:255],
                    lead_type="shop",
                )
                db.add(lead)
                if phone:
                    by_phone[phone] = lead
                else:
                    by_name_no_phone[name.lower()] = lead
                created += 1
            else:
                updated += 1

            if name:
                lead.name = name[:255]
            elif is_new and phone:
                lead.name = phone
            lead.phone = phone or lead.phone
            lead.email = text_or_none(_value(row, header_map, "email")) or lead.email
            lead.company = (
                text_or_none(_value(row, header_map, "company")) or lead.company
            )
            lead.city = text_or_none(_value(row, header_map, "city")) or lead.city
            lead.source = text_or_none(_value(row, header_map, "source")) or (
                lead.source or "csv-import"
            )
            stage = clean(_value(row, header_map, "stage")).lower()
            if stage in VALID_STAGES:
                lead.stage = stage
            elif is_new:
                lead.stage = "new"
            notes = text_or_none(_value(row, header_map, "notes"))
            if notes:
                lead.notes = notes
            # If the row was matched by phone but had a previously empty name,
            # fill it in from the CSV.

            incoming_tags = normalize_tags(_value(row, header_map, "tags"))
            gender_tag = _gender_tag(_value(row, header_map, "gender"))
            if gender_tag:
                incoming_tags = normalize_tags([*incoming_tags, gender_tag])
            merged_tags = _merge_tags(lead.tags, incoming_tags)
            tags_added += max(0, len(merged_tags) - len(lead.tags))
            lead.tags_text = ", ".join(merged_tags)[:255] or None
        except Exception as exc:  # noqa: BLE001 - report per-row errors
            if len(report.errors) < MAX_ERRORS:
                report.errors.append(ImportErrorItem(row=index, message=str(exc)))
            skipped += 1

    report.created = created
    report.updated = updated
    report.skipped = skipped
    report.details = {
        "leads_created": created,
        "leads_updated": updated,
        "tags_added": tags_added,
    }

    if dry_run:
        db.rollback()
        return report

    db.add(
        ImportBatch(
            shop_id=shop_id,
            kind="leads",
            filename=filename,
            dry_run=False,
            report=report.model_dump(),
        )
    )
    db.commit()
    return report
