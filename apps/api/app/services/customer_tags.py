"""Helpers for normalising and applying customer tags.

A customer can carry many free-form tags (e.g. "man", "women", "top",
"medium", "varthur", "SDA", "PLH"). Tags are stored as rows in
``customer_tags`` for reliable filtering/segmentation, while the legacy
comma-separated ``customers.tags`` column is kept in sync for backwards
compatibility.
"""

from __future__ import annotations

from collections.abc import Iterable

from app.models import Customer, CustomerTag

MAX_TAG_LENGTH = 60


def normalize_tags(raw: object) -> list[str]:
    """Coerce a comma string or iterable into a clean, de-duplicated list."""
    if raw is None:
        return []
    if isinstance(raw, str):
        items: Iterable[object] = raw.split(",")
    elif isinstance(raw, (list, tuple, set)):
        items = raw
    else:
        items = [raw]

    seen: set[str] = set()
    cleaned: list[str] = []
    for item in items:
        tag = str(item).strip()[:MAX_TAG_LENGTH]
        if not tag:
            continue
        key = tag.lower()
        if key in seen:
            continue
        seen.add(key)
        cleaned.append(tag)
    return cleaned


def apply_customer_tags(customer: Customer, tags: list[str]) -> None:
    """Replace a customer's tags with the given normalised list."""
    cleaned = normalize_tags(tags)
    customer.tags_text = ", ".join(cleaned) or None

    desired = {tag.lower() for tag in cleaned}
    for row in list(customer.tag_rows):
        if row.tag.lower() not in desired:
            customer.tag_rows.remove(row)

    existing = {row.tag.lower() for row in customer.tag_rows}
    for tag in cleaned:
        if tag.lower() not in existing:
            customer.tag_rows.append(CustomerTag(tag=tag))
            existing.add(tag.lower())
