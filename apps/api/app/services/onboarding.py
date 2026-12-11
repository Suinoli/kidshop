"""Seller onboarding progress & gating (FR-SO-5).

Task status is derived from live data (profile, locations, payout, staff,
catalog) rather than being manually toggled, so the workspace always reflects
reality. ``ensure_tasks`` creates the fixed set of tasks per seller.
"""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Employee,
    OnboardingTask,
    PayoutProfile,
    Product,
    SellerLocation,
    SellerProfile,
)

# (key, label, sort_order)
ONBOARDING_STEPS: list[tuple[str, str, int]] = [
    ("profile", "Complete business profile", 10),
    ("locations", "Add a store location", 20),
    ("payout", "Add payout & tax details", 30),
    ("staff", "Invite a team member", 40),
    ("catalog", "Import or add products", 50),
]


def ensure_tasks(db: Session, shop_id: str) -> dict[str, OnboardingTask]:
    """Create any missing onboarding tasks; return key→task (not committed)."""
    existing = {
        t.key: t
        for t in db.scalars(
            select(OnboardingTask).where(OnboardingTask.shop_id == shop_id)
        )
    }
    for key, label, order in ONBOARDING_STEPS:
        if key not in existing:
            task = OnboardingTask(
                shop_id=shop_id, key=key, label=label, sort_order=order
            )
            db.add(task)
            existing[key] = task
    return existing


def _count(db: Session, model, *where) -> int:
    return int(db.scalar(select(func.count()).select_from(model).where(*where)) or 0)


def recompute(db: Session, shop_id: str) -> list[OnboardingTask]:
    """Recompute task statuses from current data, persist, and return ordered list."""
    tasks = ensure_tasks(db, shop_id)
    db.flush()

    profile = db.get(SellerProfile, shop_id)
    has_location = (
        _count(
            db,
            SellerLocation,
            SellerLocation.shop_id == shop_id,
            SellerLocation.is_active.is_(True),
        )
        > 0
    )
    payout = db.get(PayoutProfile, shop_id)
    has_payout = payout is not None and (
        (payout.method == "bank" and bool(payout.account_number_masked))
        or (payout.method == "upi" and bool(payout.upi_id))
    )
    staff_count = _count(db, Employee, Employee.shop_id == shop_id)
    product_count = _count(db, Product, Product.shop_id == shop_id)

    done: dict[str, bool] = {
        "profile": bool(profile and profile.business_name and profile.contact_email),
        "locations": has_location,
        "payout": has_payout,
        "staff": staff_count >= 2,  # owner + at least one invite/teammate
        "catalog": product_count > 0,
    }

    for key, _label, _order in ONBOARDING_STEPS:
        task = tasks[key]
        task.blocked_reason = None
        if key == "catalog" and profile is None:
            task.status = "blocked"
            task.blocked_reason = "Complete business profile first"
        else:
            task.status = "done" if done[key] else "pending"

    db.commit()
    return [tasks[key] for key, _l, _o in ONBOARDING_STEPS]


def onboarding_summary(db: Session, shop_id: str) -> dict:
    tasks = recompute(db, shop_id)
    total = len(tasks)
    completed = sum(1 for t in tasks if t.status == "done")
    percent = round(completed / total * 100) if total else 0
    return {"tasks": tasks, "completed": completed, "total": total, "percent": percent}
