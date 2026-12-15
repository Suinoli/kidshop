"""Platform lead marketplace: filtering, masking, quoting and atomic purchase."""

from __future__ import annotations

import hashlib
import re
from decimal import Decimal

from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.config import settings
from app.models import (
    Lead,
    LeadFacetValue,
    LeadPurchase,
    LeadPurchaseOrder,
    LeadSuppression,
    LeadWallet,
    PlatformLead,
    PlatformLeadContact,
)
from app.services.common import normalize_phone
from app.services.lead_merge import merge_lead_snapshot
from app.services.lead_wallet import add_credits, get_or_create_wallet

FACET_KEYS = (
    "languages",
    "interests",
    "purchase_categories",
    "occasions",
    "life_events",
    "kids_age_bands",
    "brands",
    "payment_methods",
    "shopping_channels",
)

FACET_LABELS = {
    "languages": "Languages",
    "interests": "Interests",
    "purchase_categories": "Purchase categories",
    "occasions": "Occasions",
    "life_events": "Life events",
    "kids_age_bands": "Kids age bands",
    "brands": "Brand affinity",
    "payment_methods": "Payment methods",
    "shopping_channels": "Shopping channels",
}

FIELD_FILTERS = {
    "gender": PlatformLead.gender,
    "income_group": PlatformLead.income_group,
    "occupation": PlatformLead.occupation,
    "occupation_level": PlatformLead.occupation_level,
    "education_level": PlatformLead.education_level,
    "ethnicity": PlatformLead.ethnicity,
    "primary_language": PlatformLead.primary_language,
    "city": PlatformLead.city,
    "state": PlatformLead.state,
    "pincode": PlatformLead.pincode,
    "geo_tier": PlatformLead.geo_tier,
    "marital_status": PlatformLead.marital_status,
    "age_band": PlatformLead.age_band,
    "purchase_frequency": PlatformLead.purchase_frequency,
    "preferred_channel": PlatformLead.preferred_channel,
    "preferred_payment": PlatformLead.preferred_payment,
    "source_kind": PlatformLead.source_kind,
}

SLUG_FIELDS = {
    "gender",
    "income_group",
    "occupation",
    "occupation_level",
    "education_level",
    "ethnicity",
    "primary_language",
    "geo_tier",
    "marital_status",
    "purchase_frequency",
    "preferred_channel",
    "preferred_payment",
    "source_kind",
}


def slugify(value: object) -> str:
    text = re.sub(r"[^a-z0-9]+", "_", str(value or "").strip().lower()).strip("_")
    return text


def humanize_slug(value: str) -> str:
    return " ".join(part.capitalize() for part in str(value or "").split("_") if part)


def hash_contact(value: object, salt: str = "") -> str | None:
    text = str(value or "").strip().lower()
    if not text:
        return None
    if salt:
        text = f"{salt}:{text}"
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def compute_age_band(age: int | None) -> str:
    if age is None:
        return ""
    if age < 18:
        return "under-18"
    if age <= 24:
        return "18-24"
    if age <= 34:
        return "25-34"
    if age <= 44:
        return "35-44"
    if age <= 54:
        return "45-54"
    if age <= 64:
        return "55-64"
    return "65+"


def mask_phone(phone: str | None) -> str:
    digits = re.sub(r"\D", "", phone or "")
    if not digits:
        return ""
    if len(digits) <= 4:
        return "••••"
    return f"{digits[:2]}{'•' * max(0, len(digits) - 4)}{digits[-2:]}"


def mask_email(email: str | None) -> str:
    text = (email or "").strip()
    if not text or "@" not in text:
        return ""
    local, _, domain = text.partition("@")
    visible = local[0] if local else ""
    return f"{visible}{'•' * max(1, len(local) - 1)}@{domain}"


def _normalize_filter_value(field: str, value: str) -> str:
    return slugify(value) if field in SLUG_FIELDS else value.strip()


def filter_conditions(filters: dict) -> list:
    """Translate a PlatformLeadFilter dict into SQLAlchemy conditions."""
    conditions = [PlatformLead.status == "active"]
    q = (filters.get("q") or "").strip()
    if q:
        pattern = f"%{q}%"
        conditions.append(
            or_(
                PlatformLead.display_name.ilike(pattern),
                PlatformLead.first_name.ilike(pattern),
                PlatformLead.last_name.ilike(pattern),
                PlatformLead.city.ilike(pattern),
                PlatformLead.external_ref.ilike(pattern),
                cast(PlatformLead.tags, String).ilike(pattern),
            )
        )
    for field, column in FIELD_FILTERS.items():
        value = (filters.get(field) or "").strip()
        if not value:
            continue
        normalized = _normalize_filter_value(field, value)
        if field in ("city", "state", "pincode"):
            conditions.append(func.lower(column) == normalized.lower())
        else:
            conditions.append(column == normalized)
    if filters.get("min_age") is not None:
        conditions.append(PlatformLead.age_years >= int(filters["min_age"]))
    if filters.get("max_age") is not None:
        conditions.append(PlatformLead.age_years <= int(filters["max_age"]))
    if filters.get("has_kids") is not None:
        conditions.append(PlatformLead.has_kids.is_(bool(filters["has_kids"])))
    if filters.get("min_spend") is not None:
        conditions.append(
            PlatformLead.purchase_total_spend >= Decimal(str(filters["min_spend"]))
        )
    if filters.get("max_spend") is not None:
        conditions.append(
            PlatformLead.purchase_total_spend <= Decimal(str(filters["max_spend"]))
        )
    if filters.get("min_order_count") is not None:
        conditions.append(
            PlatformLead.purchase_order_count >= int(filters["min_order_count"])
        )
    if filters.get("min_lead_score") is not None:
        conditions.append(PlatformLead.lead_score >= int(filters["min_lead_score"]))
    if filters.get("min_quality_score") is not None:
        conditions.append(
            PlatformLead.quality_score >= int(filters["min_quality_score"])
        )
    tag = (filters.get("tag") or "").strip()
    if tag:
        conditions.append(cast(PlatformLead.tags, String).ilike(f"%{tag}%"))
    for key, values in (filters.get("facets") or {}).items():
        cleaned = [slugify(v) for v in (values or []) if str(v).strip()]
        if not key or not cleaned:
            continue
        conditions.append(
            PlatformLead.facet_values.any(
                (LeadFacetValue.facet_key == key)
                & (LeadFacetValue.value_slug.in_(cleaned))
            )
        )
    return conditions


def _contact_out(lead: PlatformLead) -> PlatformLeadContact | None:
    return lead.contact


def lead_card(lead: PlatformLead, purchased: bool = False) -> dict:
    contact = _contact_out(lead)
    facets: dict[str, list[str]] = {}
    for value in lead.facet_values or []:
        facets.setdefault(value.facet_key, []).append(
            value.value_label or value.value_slug
        )
    return {
        "id": lead.id,
        "external_ref": lead.external_ref or "",
        "display_name": lead.display_name
        or " ".join(p for p in [lead.first_name, lead.last_name] if p)
        or f"Lead #{lead.id}",
        "gender": lead.gender or "unknown",
        "age_years": lead.age_years,
        "age_band": lead.age_band or "",
        "income_group": lead.income_group or "",
        "occupation": lead.occupation or "",
        "occupation_level": lead.occupation_level or "",
        "education_level": lead.education_level or "",
        "ethnicity": lead.ethnicity or "",
        "primary_language": lead.primary_language or "",
        "city": lead.city or "",
        "state": lead.state or "",
        "pincode": lead.pincode or "",
        "geo_tier": lead.geo_tier or "",
        "marital_status": lead.marital_status or "",
        "has_kids": bool(lead.has_kids),
        "kids_count": int(lead.kids_count or 0),
        "household_size": lead.household_size,
        "purchase_total_spend": float(lead.purchase_total_spend or 0),
        "purchase_order_count": int(lead.purchase_order_count or 0),
        "purchase_avg_order_value": float(lead.purchase_avg_order_value or 0),
        "last_purchase_at": lead.last_purchase_at,
        "purchase_frequency": lead.purchase_frequency or "",
        "preferred_channel": lead.preferred_channel or "",
        "preferred_payment": lead.preferred_payment or "",
        "lead_score": int(lead.lead_score or 0),
        "quality_score": int(lead.quality_score or 0),
        "source_kind": lead.source_kind or "",
        "source_name": lead.source_name or "",
        "tags": list(lead.tags or []),
        "facets": facets,
        "phone_hint": mask_phone(contact.phone if contact else None),
        "email_hint": mask_email(contact.email if contact else None),
        "phone_verified": bool(contact and contact.phone_verified),
        "email_verified": bool(contact and contact.email_verified),
        "whatsapp_verified": bool(contact and contact.whatsapp_verified),
        "consent_status": contact.consent_status if contact else "",
        "consent_channels": dict(contact.consent_channels or {}) if contact else {},
        "purchased": purchased,
    }


def owned_lead_ids(db: Session, shop_id: str) -> set[int]:
    return set(
        db.scalars(
            select(LeadPurchase.platform_lead_id).where(LeadPurchase.shop_id == shop_id)
        )
    )


def list_marketplace_leads(
    db: Session,
    shop_id: str,
    filters: dict,
    limit: int = 50,
    offset: int = 0,
) -> tuple[int, list[dict]]:
    conditions = filter_conditions(filters)
    total = int(
        db.scalar(select(func.count()).select_from(PlatformLead).where(*conditions))
        or 0
    )
    leads = list(
        db.scalars(
            select(PlatformLead)
            .where(*conditions)
            .options(
                joinedload(PlatformLead.contact),
                selectinload(PlatformLead.facet_values),
            )
            .order_by(
                PlatformLead.quality_score.desc(),
                PlatformLead.lead_score.desc(),
                PlatformLead.id.asc(),
            )
            .limit(limit)
            .offset(offset)
        )
    )
    owned = owned_lead_ids(db, shop_id)
    return total, [lead_card(lead, lead.id in owned) for lead in leads]


def _value_rows(stmt) -> list[dict]:
    return [
        {
            "value": value,
            "label": label or humanize_slug(str(value)),
            "count": int(total),
        }
        for value, label, total in stmt
    ]


def facets_for(db: Session) -> dict:
    total_active = int(
        db.scalar(
            select(func.count())
            .select_from(PlatformLead)
            .where(PlatformLead.status == "active")
        )
        or 0
    )
    field_columns = {
        "gender": PlatformLead.gender,
        "income_group": PlatformLead.income_group,
        "age_band": PlatformLead.age_band,
        "occupation": PlatformLead.occupation,
        "occupation_level": PlatformLead.occupation_level,
        "education_level": PlatformLead.education_level,
        "ethnicity": PlatformLead.ethnicity,
        "primary_language": PlatformLead.primary_language,
        "city": PlatformLead.city,
        "state": PlatformLead.state,
        "geo_tier": PlatformLead.geo_tier,
        "marital_status": PlatformLead.marital_status,
        "purchase_frequency": PlatformLead.purchase_frequency,
        "preferred_channel": PlatformLead.preferred_channel,
        "preferred_payment": PlatformLead.preferred_payment,
        "source_kind": PlatformLead.source_kind,
    }
    fields: dict[str, list[dict]] = {}
    for key, column in field_columns.items():
        rows = db.execute(
            select(column, func.count())
            .where(PlatformLead.status == "active", column != "")
            .group_by(column)
            .order_by(func.count().desc(), column)
        ).all()
        fields[key] = [
            {
                "value": value,
                "label": humanize_slug(str(value))
                if key not in ("city", "state")
                else str(value),
                "count": int(total),
            }
            for value, total in rows
            if value
        ]
    facet_rows = db.execute(
        select(
            LeadFacetValue.facet_key,
            LeadFacetValue.value_slug,
            func.max(LeadFacetValue.value_label),
            func.count(func.distinct(LeadFacetValue.lead_id)),
        )
        .join(PlatformLead, LeadFacetValue.lead_id == PlatformLead.id)
        .where(PlatformLead.status == "active")
        .group_by(LeadFacetValue.facet_key, LeadFacetValue.value_slug)
        .order_by(
            func.count(func.distinct(LeadFacetValue.lead_id)).desc(),
            LeadFacetValue.value_slug,
        )
    ).all()
    facets: dict[str, list[dict]] = {}
    for facet_key, value_slug, label, total in facet_rows:
        facets.setdefault(facet_key, []).append(
            {
                "value": value_slug,
                "label": label or humanize_slug(value_slug),
                "count": int(total),
            }
        )
    return {"total_active": total_active, "fields": fields, "facets": facets}


def _eligible_leads(
    db: Session, shop_id: str, filters: dict, lead_ids: list[int], max_leads: int | None
):
    conditions = filter_conditions(filters or {})
    if lead_ids:
        conditions.append(PlatformLead.id.in_(lead_ids))
    # Exclude already purchased for this shop.
    owned_subquery = select(LeadPurchase.platform_lead_id).where(
        LeadPurchase.shop_id == shop_id
    )
    conditions.append(~PlatformLead.id.in_(owned_subquery))

    stmt = (
        select(PlatformLead)
        .where(*conditions)
        .options(joinedload(PlatformLead.contact))
        .order_by(
            PlatformLead.quality_score.desc(),
            PlatformLead.lead_score.desc(),
            PlatformLead.id.asc(),
        )
    )
    if max_leads:
        # Fetch extra because ineligible rows may be filtered out in Python.
        stmt = stmt.limit(max_leads * 3 + 20)
    candidates = list(db.scalars(stmt))

    suppressed_phones = set(
        db.scalars(
            select(LeadSuppression.phone_hash).where(
                LeadSuppression.phone_hash.is_not(None)
            )
        )
    )
    suppressed_emails = set(
        db.scalars(
            select(LeadSuppression.email_hash).where(
                LeadSuppression.email_hash.is_not(None)
            )
        )
    )

    owned = owned_lead_ids(db, shop_id)
    eligible: list[PlatformLead] = []
    skipped_owned = 0
    skipped_ineligible = 0
    total_owned = 0
    for lead in candidates:
        if lead.id in owned:
            total_owned += 1
            skipped_owned += 1
            continue
        contact = lead.contact
        consent = (contact.consent_status or "").replace("_", "-") if contact else ""
        if (
            contact is None
            or not contact.phone
            or contact.do_not_call
            or consent != "opt-in"
            or (lead.phone_hash and lead.phone_hash in suppressed_phones)
            or (lead.email_hash and lead.email_hash in suppressed_emails)
            or (lead.max_sales is not None and lead.purchased_count >= lead.max_sales)
        ):
            skipped_ineligible += 1
            continue
        if max_leads and len(eligible) >= max_leads:
            break
        eligible.append(lead)
    return eligible, skipped_owned, skipped_ineligible


def quote_leads(
    db: Session,
    shop_id: str,
    filters: dict,
    lead_ids: list[int] | None = None,
    max_leads: int | None = None,
) -> dict:
    conditions = filter_conditions(filters or {})
    if lead_ids:
        conditions.append(PlatformLead.id.in_(lead_ids))
    total_matching = int(
        db.scalar(select(func.count()).select_from(PlatformLead).where(*conditions))
        or 0
    )
    owned_subquery = select(LeadPurchase.platform_lead_id).where(
        LeadPurchase.shop_id == shop_id
    )
    already_owned = int(
        db.scalar(
            select(func.count())
            .select_from(PlatformLead)
            .where(*conditions, PlatformLead.id.in_(owned_subquery))
        )
        or 0
    )
    eligible, _skipped_owned, _skipped_ineligible = _eligible_leads(
        db, shop_id, filters or {}, lead_ids or [], max_leads
    )
    purchasable = len(eligible)
    price = int(settings.platform_lead_price_credits)
    return {
        "total_matching": total_matching,
        "already_owned": already_owned,
        "purchasable": purchasable,
        "credits_per_lead": price,
        "credits_total": purchasable * price,
        "wallet_balance": int(
            (
                db.scalar(
                    select(LeadWallet.balance).where(LeadWallet.shop_id == shop_id)
                )
                or 0
            )
        ),
    }


def purchase_leads(
    db: Session,
    shop_id: str,
    employee_id: int | None,
    filters: dict | None,
    lead_ids: list[int] | None = None,
    max_leads: int | None = None,
) -> dict:
    """Atomically buy eligible platform leads with credits.

    Raises ValueError for insufficient credits.
    """
    lead_ids = lead_ids or []
    eligible, skipped_owned, skipped_ineligible = _eligible_leads(
        db, shop_id, filters or {}, lead_ids, max_leads
    )
    price = int(settings.platform_lead_price_credits)
    credits_total = len(eligible) * price

    wallet = get_or_create_wallet(db, shop_id)
    balance = int(wallet.balance or 0)
    if credits_total > balance:
        raise ValueError(f"Insufficient credits: need {credits_total}, have {balance}")

    order = LeadPurchaseOrder(
        shop_id=shop_id,
        filters=filters or ({"lead_ids": lead_ids} if lead_ids else {}),
        lead_count=len(eligible),
        credits_total=credits_total,
        status="completed",
        created_by_employee_id=employee_id,
    )
    db.add(order)
    db.flush()

    platform_lead_ids: list[int] = []
    shop_lead_ids: list[int] = []
    for lead in eligible:
        contact = lead.contact
        purchase = LeadPurchase(
            order_id=order.id,
            shop_id=shop_id,
            platform_lead_id=lead.id,
            credits_spent=price,
            status="active",
            created_by_employee_id=employee_id,
        )
        db.add(purchase)
        db.flush()

        lead_name = (
            lead.display_name
            or " ".join(part for part in [lead.first_name, lead.last_name] if part)
            or f"Platform Lead #{lead.id}"
        )
        tags = [str(tag) for tag in (lead.tags or [])]
        platform_note = (
            f"Purchased from Lead Marketplace · platform lead #{lead.id}"
            f" · {lead.source_kind or 'source'}:{lead.source_name or '-'}"
        )
        incoming = {
            "name": lead_name,
            "phone": contact.phone if contact else "",
            "email": contact.email if contact else "",
            "city": lead.city or "",
            "source": "platform",
            "stage": "new",
            "notes": platform_note,
            "tags": tags,
        }
        phone = normalize_phone(contact.phone) if contact else None
        existing_shop_lead = None
        if phone:
            existing_shop_lead = db.scalar(
                select(Lead)
                .where(
                    Lead.shop_id == shop_id,
                    Lead.lead_type == "shop",
                    Lead.phone == phone,
                )
                .order_by(Lead.id.asc())
            )
        if existing_shop_lead is not None:
            # Same person already exists from another source: merge, don't duplicate.
            shop_lead = existing_shop_lead
            merge_lead_snapshot(
                shop_lead,
                incoming,
                source="platform",
                default_source="platform",
            )
            if shop_lead.platform_lead_id is None:
                shop_lead.platform_lead_id = lead.id
        else:
            shop_lead = Lead(
                shop_id=shop_id,
                name="",
                lead_type="platform",
                platform_lead_id=lead.id,
            )
            db.add(shop_lead)
            merge_lead_snapshot(
                shop_lead,
                incoming,
                source="platform",
                default_source="platform",
            )
        db.flush()
        purchase.shop_lead_id = shop_lead.id
        lead.purchased_count = int(lead.purchased_count or 0) + 1
        platform_lead_ids.append(lead.id)
        shop_lead_ids.append(shop_lead.id)

    if credits_total > 0:
        add_credits(
            db,
            shop_id,
            -credits_total,
            reason="lead_purchase",
            note=f"Purchased {len(eligible)} platform lead(s)",
            ref_type="lead_purchase_order",
            ref_id=str(order.id),
            employee_id=employee_id,
        )
    db.commit()
    db.refresh(wallet)
    return {
        "order_id": order.id,
        "purchased": len(eligible),
        "skipped_owned": skipped_owned,
        "skipped_ineligible": skipped_ineligible,
        "credits_per_lead": price,
        "credits_spent": credits_total,
        "balance_after": int(wallet.balance or 0),
        "platform_lead_ids": platform_lead_ids,
        "shop_lead_ids": shop_lead_ids,
    }


def purchased_leads(
    db: Session, shop_id: str, limit: int = 50, offset: int = 0
) -> tuple[int, list[dict]]:
    total = int(
        db.scalar(
            select(func.count())
            .select_from(LeadPurchase)
            .where(LeadPurchase.shop_id == shop_id)
        )
        or 0
    )
    rows = db.execute(
        select(LeadPurchase, PlatformLead, PlatformLeadContact)
        .join(PlatformLead, LeadPurchase.platform_lead_id == PlatformLead.id)
        .outerjoin(PlatformLeadContact, PlatformLeadContact.lead_id == PlatformLead.id)
        .where(LeadPurchase.shop_id == shop_id)
        .order_by(LeadPurchase.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    items: list[dict] = []
    for purchase, lead, contact in rows:
        name = (
            lead.display_name
            or " ".join(part for part in [lead.first_name, lead.last_name] if part)
            or f"Platform Lead #{lead.id}"
        )
        items.append(
            {
                "purchase_id": purchase.id,
                "platform_lead_id": lead.id,
                "shop_lead_id": purchase.shop_lead_id,
                "name": name,
                "phone": contact.phone if contact else None,
                "email": contact.email if contact else None,
                "whatsapp": contact.whatsapp if contact else None,
                "gender": lead.gender or "",
                "age_years": lead.age_years,
                "age_band": lead.age_band or "",
                "income_group": lead.income_group or "",
                "occupation": lead.occupation or "",
                "education_level": lead.education_level or "",
                "primary_language": lead.primary_language or "",
                "city": lead.city or "",
                "state": lead.state or "",
                "pincode": lead.pincode or "",
                "purchase_total_spend": float(lead.purchase_total_spend or 0),
                "purchase_order_count": int(lead.purchase_order_count or 0),
                "lead_score": int(lead.lead_score or 0),
                "source_kind": lead.source_kind or "",
                "source_name": lead.source_name or "",
                "consent_channels": dict(contact.consent_channels or {})
                if contact
                else {},
                "credits_spent": int(purchase.credits_spent or 0),
                "status": purchase.status or "active",
                "purchased_at": purchase.created_at,
            }
        )
    return total, items
