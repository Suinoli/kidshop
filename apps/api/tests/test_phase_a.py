"""Phase A foundation tests: tenancy, RBAC helper, audit, outbox, taxonomy."""

import pytest
from fastapi import HTTPException

from app.deps import ensure_shop_access
from app.models import AuditEvent, Employee, EventOutbox, SellerLocation, SizeTaxonomy
from app.seed import seed_database
from app.services.audit import record_audit
from app.services.events import (
    MAX_EVENT_ATTEMPTS,
    enqueue_event,
    get_pending,
    process_pending,
)
from app.services.taxonomy import resolve_canonical_size, seed_size_taxonomy


def _emp(shop_id: str) -> Employee:
    return Employee(
        shop_id=shop_id, name="X", email=f"{shop_id}@t.test", role="manager"
    )


def test_ensure_shop_access_allows_own_shop():
    ensure_shop_access(_emp("s1"), "s1")  # no raise


def test_ensure_shop_access_blocks_cross_shop():
    with pytest.raises(HTTPException) as exc:
        ensure_shop_access(_emp("s1"), "s2")
    assert exc.value.status_code == 403


def test_record_audit_persists(db):
    record_audit(
        db,
        action="staff.create",
        entity_type="employee",
        entity_id="7",
        actor_id=1,
        shop_id="s1",
        after={"email": "a@b.test"},
    )
    db.commit()
    rows = list(db.query(AuditEvent))
    assert len(rows) == 1
    assert rows[0].action == "staff.create"
    assert rows[0].after == {"email": "a@b.test"}


def test_enqueue_event_is_idempotent(db):
    e1 = enqueue_event(
        db, topic="staff.invited", payload={"a": 1}, idempotency_key="k1"
    )
    e2 = enqueue_event(
        db, topic="staff.invited", payload={"a": 2}, idempotency_key="k1"
    )
    db.commit()
    assert e1.id == e2.id
    assert db.query(EventOutbox).count() == 1


def test_process_pending_marks_done(db):
    enqueue_event(db, topic="t", payload={"ok": True})
    db.commit()
    seen = []
    result = process_pending(db, lambda e: seen.append(e.topic))
    assert result == {"processed": 1, "failed": 0}
    assert seen == ["t"]
    assert db.query(EventOutbox).one().status == "done"


def test_process_pending_moves_to_dlq_after_max_attempts(db):
    enqueue_event(db, topic="t", payload={})
    db.commit()

    def boom(_event):
        raise RuntimeError("handler down")

    for _ in range(MAX_EVENT_ATTEMPTS):
        process_pending(db, boom)

    row = db.query(EventOutbox).one()
    assert row.status == "dlq"
    assert row.attempts == MAX_EVENT_ATTEMPTS
    assert "handler down" in (row.last_error or "")
    # No longer picked up while in dlq
    assert get_pending(db) == []


def test_seed_size_taxonomy_idempotent(db):
    created = seed_size_taxonomy(db)
    assert created > 0
    assert seed_size_taxonomy(db) == 0  # second run adds nothing
    assert db.query(SizeTaxonomy).count() == created
    assert resolve_canonical_size(db, "IN_KIDS", "2-3Y") == "2-3Y"


def test_seed_database_creates_locations_flags_and_taxonomy(db):
    seed_database(db)
    assert db.query(SellerLocation).count() == 5
    assert db.query(SizeTaxonomy).count() > 0
    # Idempotent: a second seed should not duplicate locations.
    seed_database(db)
    assert db.query(SellerLocation).count() == 5
