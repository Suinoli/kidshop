"""Normalised kids size taxonomy (FR-X-5).

A small, seedable reference table so catalog and channel mapping can resolve a
seller's free-text size label to a canonical code. Idempotent seeding.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import SizeTaxonomy

# (size_system, label, canonical_code, age_min_months, age_max_months, sort_order)
DEFAULT_SIZE_TAXONOMY: list[tuple[str, str, str, int, int, int]] = [
    ("IN_KIDS", "0-6M", "0-6M", 0, 6, 10),
    ("IN_KIDS", "6-12M", "6-12M", 6, 12, 20),
    ("IN_KIDS", "1-2Y", "1-2Y", 12, 24, 30),
    ("IN_KIDS", "2-3Y", "2-3Y", 24, 36, 40),
    ("IN_KIDS", "3-4Y", "3-4Y", 36, 48, 50),
    ("IN_KIDS", "4-5Y", "4-5Y", 48, 60, 60),
    ("IN_KIDS", "5-6Y", "5-6Y", 60, 72, 70),
    ("IN_KIDS", "6-7Y", "6-7Y", 72, 84, 80),
    ("IN_KIDS", "7-8Y", "7-8Y", 84, 96, 90),
    ("IN_KIDS", "8-9Y", "8-9Y", 96, 108, 100),
    ("IN_KIDS", "9-10Y", "9-10Y", 108, 120, 110),
    ("IN_KIDS", "10-12Y", "10-12Y", 120, 144, 120),
    ("IN_KIDS", "12-14Y", "12-14Y", 144, 168, 130),
    ("IN_KIDS", "One Size", "ONE_SIZE", 0, 0, 999),
]


def seed_size_taxonomy(db: Session) -> int:
    """Insert missing taxonomy rows; return the number created. Commits."""
    created = 0
    for system, label, canonical, amin, amax, order in DEFAULT_SIZE_TAXONOMY:
        exists = db.scalar(
            select(SizeTaxonomy).where(
                SizeTaxonomy.size_system == system, SizeTaxonomy.label == label
            )
        )
        if exists is None:
            db.add(
                SizeTaxonomy(
                    size_system=system,
                    label=label,
                    canonical_code=canonical,
                    age_min_months=amin,
                    age_max_months=amax,
                    sort_order=order,
                )
            )
            created += 1
    db.commit()
    return created


def resolve_canonical_size(db: Session, size_system: str, label: str) -> str | None:
    row = db.scalar(
        select(SizeTaxonomy).where(
            SizeTaxonomy.size_system == size_system,
            SizeTaxonomy.label == label.strip(),
        )
    )
    return row.canonical_code if row else None
