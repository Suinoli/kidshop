"""Import platform leads (global catalog) from a CSV file.

Normalises contacts, dedupes by external ref / phone hash / email hash, maps
values to taxonomy slugs, and writes multi-select facet values.
"""

from __future__ import annotations

import csv
import io
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    LeadFacet,
    LeadFacetValue,
    LeadTaxonomy,
    PlatformLead,
    PlatformLeadContact,
)
from app.schemas import ImportErrorItem, ImportReport
from app.services.common import clean, normalize_phone, text_or_none, to_decimal, to_int
from app.services.platform_leads import (
    FACET_LABELS,
    compute_age_band,
    hash_contact,
    slugify,
)

MAX_ERRORS = 200

FACET_COLUMNS = {
    "Languages": "languages",
    "Interests": "interests",
    "Purchase Categories": "purchase_categories",
    "Occasions": "occasions",
    "Life Events": "life_events",
    "Kids Age Bands": "kids_age_bands",
    "Brands": "brands",
    "Payment Methods": "payment_methods",
    "Shopping Channels": "shopping_channels",
}

TAXONOMY_FIELDS = {
    "gender": "gender",
    "income_group": "income_group",
    "occupation": "occupation",
    "occupation_level": "occupation_level",
    "education_level": "education_level",
    "ethnicity": "ethnicity",
    "primary_language": "language",
    "geo_tier": "geo_tier",
    "marital_status": "marital_status",
    "purchase_frequency": "purchase_frequency",
    "preferred_channel": "shopping_channel",
    "preferred_payment": "payment_method",
    "source_kind": "source_kind",
}


def _reader(content: str) -> csv.DictReader:
    stream = io.StringIO(content.lstrip("\ufeff"))
    reader = csv.DictReader(stream)
    reader.fieldnames = [clean(name) for name in (reader.fieldnames or [])]
    return reader


def _bool(value: object) -> bool:
    return clean(value).lower() in {"1", "true", "yes", "y", "t"}


def _date_or_none(value: object) -> date | None:
    text = clean(value)
    if not text:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d", "%m/%d/%Y"):
        try:
            return datetime.strptime(text[:10], fmt).date()
        except ValueError:
            continue
    return None


def _int_or_none(value: object) -> int | None:
    text = clean(value)
    if not text:
        return None
    try:
        return int(float(text))
    except ValueError:
        return None


def _split_multi(value: object) -> list[str]:
    text = clean(value)
    if not text:
        return []
    parts = []
    for chunk in text.replace("|", ",").replace(";", ",").split(","):
        item = chunk.strip()
        if item:
            parts.append(item)
    return parts


def _parse_consent_channels(value: object) -> dict:
    items = [part.lower() for part in _split_multi(value)]
    if not items:
        return {"whatsapp": True, "sms": True, "email": True, "call": False}
    channels = {"whatsapp": False, "sms": False, "email": False, "call": False}
    for item in items:
        key = "whatsapp" if item in ("wa", "whatsapp") else item
        if key in channels:
            channels[key] = True
    return channels


def import_platform_leads(
    db: Session,
    content: str,
    filename: str = "",
    dry_run: bool = False,
) -> ImportReport:
    rows = list(_reader(content))
    report = ImportReport(
        kind="platform_leads", shop_id="platform", filename=filename, dry_run=dry_run
    )
    report.rows_read = len(rows)

    by_external: dict[str, PlatformLead] = {
        lead.external_ref: lead
        for lead in db.scalars(
            select(PlatformLead).where(PlatformLead.external_ref != "")
        )
    }
    by_phone_hash: dict[str, PlatformLead] = {
        lead.phone_hash: lead
        for lead in db.scalars(
            select(PlatformLead).where(PlatformLead.phone_hash.is_not(None))
        )
    }
    by_email_hash: dict[str, PlatformLead] = {
        lead.email_hash: lead
        for lead in db.scalars(
            select(PlatformLead).where(PlatformLead.email_hash.is_not(None))
        )
    }
    taxonomies: dict[tuple[str, str], LeadTaxonomy] = {
        (row.kind, row.slug): row for row in db.scalars(select(LeadTaxonomy))
    }
    facet_defs: dict[str, LeadFacet] = {
        row.key: row for row in db.scalars(select(LeadFacet))
    }

    created = updated = skipped = 0
    taxonomies_created = 0
    facet_rows_created = 0

    def ensure_taxonomy(kind: str, slug: str, label: str) -> None:
        nonlocal taxonomies_created
        if not slug:
            return
        key = (kind, slug)
        if key in taxonomies:
            existing = taxonomies[key]
            if not existing.label and label:
                existing.label = label[:160]
            return
        row = LeadTaxonomy(kind=kind, slug=slug[:80], label=(label or slug)[:160])
        db.add(row)
        taxonomies[key] = row
        taxonomies_created += 1

    def ensure_facet_def(key: str) -> None:
        if key not in facet_defs:
            row = LeadFacet(
                key=key,
                label=FACET_LABELS.get(key, key.replace("_", " ").title()),
                kind="multi",
            )
            db.add(row)
            facet_defs[key] = row

    for index, row in enumerate(rows, start=2):
        try:
            external_ref = clean(row.get("External Ref"))[:80]
            first_name = clean(row.get("First Name"))[:120]
            last_name = clean(row.get("Last Name"))[:120]
            display_name = clean(
                row.get("Name") or f"{first_name} {last_name}"
            ).strip()[:255]

            phone = normalize_phone(row.get("Phone"))
            phone_e164 = (
                f"+91{phone}"
                if phone and len(phone) == 10
                else (f"+{phone}" if phone else None)
            )
            raw_whatsapp = normalize_phone(row.get("WhatsApp"))
            whatsapp = (
                f"+91{raw_whatsapp}"
                if raw_whatsapp and len(raw_whatsapp) == 10
                else (f"+{raw_whatsapp}" if raw_whatsapp else None)
            )
            email = clean(row.get("Email")).lower() or None
            phone_hash = hash_contact(phone)
            email_hash = hash_contact(email)

            if (
                not external_ref
                and not phone_hash
                and not email_hash
                and not display_name
            ):
                skipped += 1
                continue

            lead: PlatformLead | None = None
            if external_ref:
                lead = by_external.get(external_ref)
            if lead is None and phone_hash:
                lead = by_phone_hash.get(phone_hash)
            if lead is None and email_hash:
                lead = by_email_hash.get(email_hash)

            is_new = lead is None
            if lead is None:
                lead = PlatformLead(
                    external_ref=external_ref,
                    display_name=display_name or "Platform Lead",
                )
                db.add(lead)
                if external_ref:
                    by_external[external_ref] = lead
            else:
                updated += 1

            lead.external_ref = external_ref or lead.external_ref or ""
            lead.display_name = display_name or lead.display_name or "Platform Lead"
            lead.first_name = first_name[:120]
            lead.last_name = last_name[:120]
            lead.status = slugify(row.get("Status")) or "active"

            dob = _date_or_none(row.get("Date of Birth"))
            age = _int_or_none(row.get("Age"))
            if age is None and dob is not None:
                today = date.today()
                age = (
                    today.year
                    - dob.year
                    - ((today.month, today.day) < (dob.month, dob.day))
                )
            lead.date_of_birth = dob
            lead.age_years = age
            lead.age_band = clean(row.get("Age Band")) or compute_age_band(age)

            gender = slugify(row.get("Gender")) or "unknown"
            if gender in ("f", "woman"):
                gender = "female"
            elif gender in ("m", "man"):
                gender = "male"
            lead.gender = gender
            lead.income_group = slugify(row.get("Income Group"))
            lead.occupation = slugify(row.get("Occupation"))
            lead.occupation_level = slugify(row.get("Occupation Level"))
            lead.education_level = slugify(row.get("Education"))
            lead.ethnicity = slugify(row.get("Ethnicity"))
            lead.primary_language = slugify(row.get("Primary Language"))
            lead.city = clean(row.get("City"))[:120]
            lead.state = clean(row.get("State"))[:120]
            lead.pincode = clean(row.get("Pincode"))[:20]
            lead.country = clean(row.get("Country"))[:120] or "India"
            lead.geo_tier = slugify(row.get("Geo Tier"))
            lead.marital_status = slugify(row.get("Marital Status"))
            lead.has_kids = _bool(row.get("Has Kids"))
            lead.kids_count = to_int(row.get("Kids Count"), 0)
            lead.household_size = _int_or_none(row.get("Household Size"))

            lead.purchase_total_spend = to_decimal(row.get("Total Spend"))
            lead.purchase_order_count = to_int(row.get("Order Count"), 0)
            avg = to_decimal(row.get("Avg Order Value"))
            if avg == 0 and lead.purchase_order_count > 0:
                avg = (lead.purchase_total_spend / lead.purchase_order_count).quantize(
                    Decimal("0.01")
                )
            lead.purchase_avg_order_value = avg
            lead.last_purchase_at = _date_or_none(row.get("Last Purchase"))
            lead.purchase_frequency = slugify(row.get("Purchase Frequency"))
            lead.preferred_channel = slugify(row.get("Preferred Channel"))
            lead.preferred_payment = slugify(row.get("Preferred Payment"))
            lead.lead_score = max(0, min(100, to_int(row.get("Lead Score"), 50)))
            lead.quality_score = max(0, min(100, to_int(row.get("Quality Score"), 50)))
            lead.source_kind = slugify(row.get("Source Kind"))
            lead.source_name = clean(row.get("Source Name"))[:120]
            lead.source_ref = clean(row.get("Source Ref"))[:120]
            lead.tags = [tag[:60] for tag in _split_multi(row.get("Tags"))]
            lead.phone_hash = phone_hash
            lead.email_hash = email_hash
            lead.max_sales = _int_or_none(row.get("Max Sales"))

            contact = lead.contact
            if contact is None:
                contact = PlatformLeadContact()
                lead.contact = contact
            contact.phone = phone
            contact.phone_e164 = phone_e164
            contact.email = email
            contact.whatsapp = whatsapp
            contact.phone_verified = _bool(row.get("Phone Verified"))
            contact.email_verified = _bool(row.get("Email Verified"))
            contact.whatsapp_verified = _bool(row.get("WhatsApp Verified"))
            contact.do_not_call = _bool(row.get("Do Not Call"))
            consent_status = slugify(row.get("Consent Status")) or "opt_in"
            if consent_status in ("opt_in", "optin", "subscribed", "yes"):
                consent_status = "opt-in"
            elif consent_status in ("opt_out", "optout", "unsubscribed"):
                consent_status = "opt-out"
            contact.consent_status = consent_status
            contact.consent_channels = _parse_consent_channels(
                row.get("Consent Channels")
            )
            contact.consent_source = clean(row.get("Consent Source"))[:160]
            contact.consent_date = _date_or_none(row.get("Consent Date"))
            contact.consent_evidence_ref = clean(row.get("Consent Evidence Ref"))[:160]

            # Multi-select facets
            facet_values: dict[str, list[tuple[str, str]]] = {}
            for column, facet_key in FACET_COLUMNS.items():
                for raw in _split_multi(row.get(column)):
                    slug = slugify(raw)
                    if not slug:
                        continue
                    facet_values.setdefault(facet_key, []).append((slug, raw[:160]))
            if lead.primary_language:
                facet_values.setdefault("languages", []).append(
                    (
                        lead.primary_language,
                        row.get("Primary Language") or lead.primary_language,
                    )
                )
            if lead.facet_values:
                lead.facet_values.clear()
                # Flush deletes before inserting the new set (avoids unique clash).
                db.flush()
            seen_facets: set[tuple[str, str]] = set()
            for facet_key, values in facet_values.items():
                ensure_facet_def(facet_key)
                for slug, label in values:
                    if (facet_key, slug) in seen_facets:
                        continue
                    seen_facets.add((facet_key, slug))
                    lead.facet_values.append(
                        LeadFacetValue(
                            facet_key=facet_key, value_slug=slug, value_label=label
                        )
                    )
                    facet_rows_created += 1

            db.flush()

            for field_name, kind in TAXONOMY_FIELDS.items():
                value = getattr(lead, field_name)
                if value:
                    ensure_taxonomy(kind, value, value.replace("_", " ").title())

            if phone_hash:
                by_phone_hash[phone_hash] = lead
            if email_hash:
                by_email_hash[email_hash] = lead
            if is_new:
                created += 1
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
        "taxonomies_created": taxonomies_created,
        "facet_values": facet_rows_created,
    }
    if dry_run:
        db.rollback()
        return report
    db.commit()
    return report
