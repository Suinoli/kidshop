"""Internal operations surface for Phase A foundation (audit, events, config).

All routes require the ``settings.manage`` permission (owner/admin level).
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_permission
from app.models import AuditEvent, Employee, EventOutbox, FeatureFlag, SizeTaxonomy
from app.schemas import (
    AuditEventOut,
    EventOutboxOut,
    FeatureFlagOut,
    FeatureFlagUpdateIn,
    SizeTaxonomyOut,
)
from app.services.events import requeue

router = APIRouter(prefix="/ops", tags=["ops"])

_admin = require_permission("settings.manage")


@router.get("/audit", response_model=list[AuditEventOut])
def list_audit(
    entity_type: str | None = None,
    entity_id: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    employee: Employee = Depends(_admin),
):
    stmt = select(AuditEvent).where(AuditEvent.shop_id == employee.shop_id)
    if entity_type:
        stmt = stmt.where(AuditEvent.entity_type == entity_type)
    if entity_id:
        stmt = stmt.where(AuditEvent.entity_id == entity_id)
    stmt = stmt.order_by(AuditEvent.id.desc()).limit(limit)
    return list(db.scalars(stmt))


@router.get("/events", response_model=list[EventOutboxOut])
def list_events(
    status: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    employee: Employee = Depends(_admin),
):
    stmt = select(EventOutbox)
    if status:
        stmt = stmt.where(EventOutbox.status == status)
    stmt = stmt.order_by(EventOutbox.id.desc()).limit(limit)
    return list(db.scalars(stmt))


@router.post("/events/{event_id}/requeue", response_model=EventOutboxOut)
def requeue_event(
    event_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_admin),
):
    event = db.get(EventOutbox, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    requeue(db, event)
    db.commit()
    db.refresh(event)
    return event


@router.get("/taxonomy", response_model=list[SizeTaxonomyOut])
def list_taxonomy(
    size_system: str = "IN_KIDS",
    db: Session = Depends(get_db),
    employee: Employee = Depends(_admin),
):
    return list(
        db.scalars(
            select(SizeTaxonomy)
            .where(SizeTaxonomy.size_system == size_system)
            .order_by(SizeTaxonomy.sort_order)
        )
    )


@router.get("/feature-flags", response_model=list[FeatureFlagOut])
def list_feature_flags(
    db: Session = Depends(get_db),
    employee: Employee = Depends(_admin),
):
    return list(db.scalars(select(FeatureFlag).order_by(FeatureFlag.key)))


@router.patch("/feature-flags/{key}", response_model=FeatureFlagOut)
def update_feature_flag(
    key: str,
    payload: FeatureFlagUpdateIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_admin),
):
    flag = db.scalar(select(FeatureFlag).where(FeatureFlag.key == key))
    if flag is None:
        raise HTTPException(status_code=404, detail="Feature flag not found")
    flag.enabled = payload.enabled
    db.commit()
    db.refresh(flag)
    return flag
