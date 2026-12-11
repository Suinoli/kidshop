"""Transactional outbox for async events (FR-X-4).

Events are written to the same transaction as the business change and drained
by a worker. Writes are idempotent via an optional ``idempotency_key``.
Failed events retry up to ``MAX_EVENT_ATTEMPTS`` then move to the ``dlq`` state
for inspection / requeue by ops.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import EventOutbox

MAX_EVENT_ATTEMPTS = 5


def enqueue_event(
    db: Session,
    *,
    topic: str,
    payload: dict[str, Any] | None = None,
    idempotency_key: str | None = None,
) -> EventOutbox:
    """Add (but do not commit) an outbox event, deduping by idempotency_key."""
    if idempotency_key:
        existing = db.scalar(
            select(EventOutbox).where(EventOutbox.idempotency_key == idempotency_key)
        )
        if existing is not None:
            return existing
    event = EventOutbox(
        topic=topic,
        payload=payload or {},
        status="pending",
        idempotency_key=idempotency_key,
    )
    db.add(event)
    return event


def get_pending(db: Session, limit: int = 100) -> list[EventOutbox]:
    return list(
        db.scalars(
            select(EventOutbox)
            .where(EventOutbox.status == "pending")
            .order_by(EventOutbox.id)
            .limit(limit)
        )
    )


def mark_done(db: Session, event: EventOutbox) -> None:
    event.status = "done"
    event.last_error = None


def mark_failed(db: Session, event: EventOutbox, error: str) -> None:
    event.attempts += 1
    event.last_error = error[:2000]
    event.status = "dlq" if event.attempts >= MAX_EVENT_ATTEMPTS else "pending"


def requeue(db: Session, event: EventOutbox) -> EventOutbox:
    """Move a failed/dlq event back to pending for another attempt."""
    event.status = "pending"
    return event


def process_pending(
    db: Session,
    handler: Callable[[EventOutbox], None],
    limit: int = 100,
) -> dict[str, int]:
    """Drain pending events through ``handler``; commit once at the end.

    Returns a small summary ({"processed", "failed"}).
    """
    processed = failed = 0
    for event in get_pending(db, limit=limit):
        try:
            handler(event)
            mark_done(db, event)
            processed += 1
        except Exception as exc:  # noqa: BLE001 - captured into the outbox
            mark_failed(db, event, str(exc))
            failed += 1
    db.commit()
    return {"processed": processed, "failed": failed}
