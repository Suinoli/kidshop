"""Audience/segment evaluation helpers.

Segments store a JSON ``filters`` dict. These helpers translate that JSON into
SQLAlchemy conditions for either customers or leads so the same definition is
used for counts, previews, member lists and campaign audiences.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models import Customer, CustomerTag, Lead


def _as_list(value: Any) -> list[str]:
    if not value:
        return []
    if isinstance(value, str):
        return [part.strip() for part in value.split(",") if part.strip()]
    return [str(part).strip() for part in value if str(part).strip()]


def _cutoff(days: int) -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=int(days))


def _customer_tag_conditions(tags: list[str], tag_match: str) -> list:
    matches = [Customer.tag_rows.any(CustomerTag.tag.ilike(tag)) for tag in tags]
    if tag_match == "all":
        return [and_(*matches)]
    return [or_(*matches)]


def _lead_tag_conditions(tags: list[str], tag_match: str) -> list:
    matches = [Lead.tags_text.ilike(f"%{tag}%") for tag in tags]
    if tag_match == "all":
        return [and_(*matches)]
    return [or_(*matches)]


def customer_conditions(shop_id: str, filters: dict) -> list:
    conditions: list = [Customer.shop_id == shop_id]
    tags = _as_list(filters.get("tags"))
    if tags:
        conditions.extend(
            _customer_tag_conditions(tags, filters.get("tag_match", "any"))
        )
    city = (filters.get("city") or "").strip()
    if city:
        conditions.append(Customer.city.ilike(city))
    if filters.get("min_total_spend") is not None:
        conditions.append(Customer.total_spend >= filters["min_total_spend"])
    if filters.get("max_total_spend") is not None:
        conditions.append(Customer.total_spend <= filters["max_total_spend"])
    if filters.get("min_orders") is not None:
        conditions.append(Customer.orders >= filters["min_orders"])
    if filters.get("max_orders") is not None:
        conditions.append(Customer.orders <= filters["max_orders"])
    if filters.get("min_visits") is not None:
        conditions.append(Customer.visits >= filters["min_visits"])
    if filters.get("created_within_days") is not None:
        conditions.append(
            Customer.created_at >= _cutoff(filters["created_within_days"])
        )
    if filters.get("dormant_days") is not None:
        cutoff = _cutoff(filters["dormant_days"])
        conditions.append(
            or_(Customer.last_visit.is_(None), Customer.last_visit < cutoff)
        )
    return conditions


def lead_conditions(shop_id: str, filters: dict) -> list:
    conditions: list = [Lead.shop_id == shop_id]
    tags = _as_list(filters.get("tags"))
    if tags:
        conditions.extend(_lead_tag_conditions(tags, filters.get("tag_match", "any")))
    city = (filters.get("city") or "").strip()
    if city:
        conditions.append(Lead.city.ilike(city))
    stages = _as_list(filters.get("stages"))
    if stages:
        conditions.append(Lead.stage.in_(stages))
    sources = _as_list(filters.get("sources"))
    if sources:
        conditions.append(Lead.source.in_(sources))
    if filters.get("created_within_days") is not None:
        conditions.append(Lead.created_at >= _cutoff(filters["created_within_days"]))
    return conditions


def audience_conditions(shop_id: str, audience: str, filters: dict) -> list:
    if audience == "leads":
        return lead_conditions(shop_id, filters)
    return customer_conditions(shop_id, filters)


def _model(audience: str):
    return Lead if audience == "leads" else Customer


def count_audience(db: Session, shop_id: str, audience: str, filters: dict) -> int:
    model = _model(audience)
    conditions = audience_conditions(shop_id, audience, filters)
    return int(
        db.scalar(select(func.count()).select_from(model).where(*conditions)) or 0
    )


def list_audience(
    db: Session,
    shop_id: str,
    audience: str,
    filters: dict,
    limit: int = 50,
    offset: int = 0,
):
    model = _model(audience)
    conditions = audience_conditions(shop_id, audience, filters)
    stmt = (
        select(model)
        .where(*conditions)
        .order_by(model.name)
        .limit(limit)
        .offset(offset)
    )
    if model is Customer:
        stmt = stmt.options(selectinload(Customer.tag_rows))
    return list(db.scalars(stmt))


def member_dict(member, audience: str) -> dict:
    """Serialise a customer/lead member into the segment preview shape."""
    if audience == "leads":
        return {
            "id": member.id,
            "name": member.name,
            "phone": member.phone,
            "email": member.email,
            "city": member.city,
            "tags": member.tags,
            "detail": f"{member.stage} · {member.source}",
            "customer_id": member.customer_id,
        }
    return {
        "id": member.id,
        "name": member.name,
        "phone": member.phone,
        "email": member.email,
        "city": member.city,
        "tags": member.tags,
        "detail": f"{member.orders} orders · ₹{int(member.total_spend or 0)}",
        "customer_id": None,
    }
