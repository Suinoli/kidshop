"""Immutable audit trail helpers (FR-X-3).

Usage — call inside the same transaction as the business change, then commit:

    record_audit(
        db, action="staff.create", entity_type="employee", entity_id=str(rec.id),
        actor_id=employee.id, shop_id=employee.shop_id, after={"email": email},
    )
    db.commit()
"""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.models import AuditEvent


def record_audit(
    db: Session,
    *,
    action: str,
    entity_type: str,
    entity_id: str,
    actor_id: int | None = None,
    shop_id: str | None = None,
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
    reason: str | None = None,
) -> AuditEvent:
    """Add (but do not commit) an AuditEvent to the session."""
    event = AuditEvent(
        shop_id=shop_id,
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        before=before,
        after=after,
        reason=reason,
    )
    db.add(event)
    return event
