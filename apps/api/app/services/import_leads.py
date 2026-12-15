"""Import shop leads (lead management) from CSV.

Supports the standard lead-management columns (Name, Phone, Email, Company,
City, Source, Stage, Notes, Tags) plus an optional Gender column which is
mapped to the shop's ``man`` / ``women`` tag convention.

Rules:
- Skip blank rows.
- Normalise phone to the last 10 digits; dedupe within the file.
- Match existing leads by phone, then email, then name-only lead.
- Merge non-destructively: keep canonical name/source and advanced stage, fill
  blank fields, union tags (with gender-conflict protection), and append notes
  with source labels. Alternate names are stored as alias lines in notes.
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
from app.services.lead_merge import merge_lead_snapshot

MAX_ERRORS = 200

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
    by_email = {lead.email.lower(): lead for lead in existing_leads if lead.email}
    by_name_no_phone = {
        lead.name.lower(): lead for lead in existing_leads if not lead.phone
    }
    seen_phones: set[str] = set()
    seen_emails: set[str] = set()
    seen_names_without_phone: set[str] = set()

    created = 0
    updated = 0
    skipped = 0
    tags_added = 0
    notes_added = 0
    aliases_added = 0
    fields_filled = 0

    for index, row in enumerate(rows, start=2):
        name = _value(row, header_map, "name")
        phone = normalize_phone(_value(row, header_map, "phone"))
        email = text_or_none(_value(row, header_map, "email"))
        email_key = email.lower() if email else None

        if not name and not phone and not email:
            skipped += 1
            continue
        if phone:
            if phone in seen_phones:
                skipped += 1
                continue
            seen_phones.add(phone)
        elif email_key:
            if email_key in seen_emails:
                skipped += 1
                continue
            seen_emails.add(email_key)
        else:
            key = name.lower()
            if key in seen_names_without_phone:
                skipped += 1
                continue
            seen_names_without_phone.add(key)

        try:
            lead = None
            if phone:
                lead = by_phone.get(phone)
            if lead is None and email_key:
                lead = by_email.get(email_key)
            if lead is None and name:
                candidate = by_name_no_phone.get(name.lower())
                if candidate is not None and not candidate.phone:
                    lead = candidate
            is_new = lead is None
            if lead is None:
                lead = Lead(shop_id=shop_id, name="", lead_type="shop")
                db.add(lead)
                created += 1
            else:
                updated += 1

            incoming_tags = normalize_tags(_value(row, header_map, "tags"))
            gender_tag = _gender_tag(_value(row, header_map, "gender"))
            if gender_tag:
                incoming_tags = normalize_tags([*incoming_tags, gender_tag])

            stats = merge_lead_snapshot(
                lead,
                {
                    "name": name,
                    "phone": phone or "",
                    "email": email or "",
                    "company": _value(row, header_map, "company"),
                    "city": _value(row, header_map, "city"),
                    "source": _value(row, header_map, "source"),
                    "stage": _value(row, header_map, "stage"),
                    "notes": _value(row, header_map, "notes"),
                    "tags": incoming_tags,
                },
                source=_value(row, header_map, "source") or "csv-import",
                default_source="csv-import",
            )
            tags_added += stats["tags_added"]
            notes_added += stats["notes_added"]
            aliases_added += stats["aliases_added"]
            fields_filled += stats["fields_filled"]

            if lead.phone:
                by_phone[lead.phone] = lead
            if lead.email:
                by_email[lead.email.lower()] = lead
            if not lead.phone and lead.name:
                by_name_no_phone[lead.name.lower()] = lead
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
        "notes_added": notes_added,
        "aliases_added": aliases_added,
        "fields_filled": fields_filled,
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
