from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee
from app.models import Employee, Segment
from app.schemas import (
    SegmentCreate,
    SegmentMemberOut,
    SegmentOut,
    SegmentPreviewIn,
    SegmentPreviewOut,
    SegmentUpdate,
)
from app.services.segments import count_audience, list_audience, member_dict

router = APIRouter(prefix="/segments", tags=["segments"])


def _segment_out(db: Session, segment: Segment) -> SegmentOut:
    audience = segment.audience or "customers"
    filters = segment.filters or {}
    return SegmentOut(
        id=segment.id,
        shop_id=segment.shop_id,
        name=segment.name,
        description=segment.description or "",
        audience=audience,
        filters=filters,
        member_count=count_audience(db, segment.shop_id, audience, filters),
        created_at=segment.created_at,
    )


def _members(
    db: Session, shop_id: str, audience: str, filters: dict, limit: int
) -> SegmentPreviewOut:
    total = count_audience(db, shop_id, audience, filters)
    members = list_audience(db, shop_id, audience, filters, limit=limit, offset=0)
    return SegmentPreviewOut(
        total=total,
        items=[SegmentMemberOut(**member_dict(m, audience)) for m in members],
    )


@router.get("", response_model=list[SegmentOut])
def list_segments(shop_id: str = Query("s1"), db: Session = Depends(get_db)):
    stmt = (
        select(Segment)
        .where(Segment.shop_id == shop_id)
        .order_by(Segment.created_at.desc(), Segment.id.desc())
    )
    return [_segment_out(db, segment) for segment in db.scalars(stmt)]


@router.post("/preview", response_model=SegmentPreviewOut)
def preview_segment(
    payload: SegmentPreviewIn,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
):
    return _members(
        db,
        shop_id,
        payload.audience,
        payload.filters.model_dump(),
        payload.limit,
    )


@router.post("", response_model=SegmentOut, status_code=201)
def create_segment(
    payload: SegmentCreate,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(
            status_code=403, detail="Cannot add segments to another shop"
        )
    name = payload.name.strip()
    existing = db.scalar(
        select(Segment).where(Segment.shop_id == shop_id, Segment.name == name)
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="A segment with this name exists")

    segment = Segment(
        shop_id=shop_id,
        name=name,
        description=(payload.description or "").strip(),
        audience=payload.audience,
        filters=payload.filters.model_dump(),
    )
    db.add(segment)
    db.commit()
    db.refresh(segment)
    return _segment_out(db, segment)


@router.get("/{segment_id}", response_model=SegmentOut)
def get_segment(segment_id: int, db: Session = Depends(get_db)):
    segment = db.get(Segment, segment_id)
    if segment is None:
        raise HTTPException(status_code=404, detail="Segment not found")
    return _segment_out(db, segment)


@router.get("/{segment_id}/members", response_model=SegmentPreviewOut)
def segment_members(
    segment_id: int,
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    segment = db.get(Segment, segment_id)
    if segment is None:
        raise HTTPException(status_code=404, detail="Segment not found")
    return _members(
        db,
        segment.shop_id,
        segment.audience or "customers",
        segment.filters or {},
        limit,
    )


@router.patch("/{segment_id}", response_model=SegmentOut)
def update_segment(
    segment_id: int,
    payload: SegmentUpdate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    segment = db.get(Segment, segment_id)
    if segment is None:
        raise HTTPException(status_code=404, detail="Segment not found")
    if segment.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")

    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Name cannot be empty")
        duplicate = db.scalar(
            select(Segment).where(
                Segment.shop_id == segment.shop_id,
                Segment.name == name,
                Segment.id != segment.id,
            )
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=409, detail="A segment with this name exists"
            )
        segment.name = name
    if payload.description is not None:
        segment.description = payload.description.strip()
    if payload.audience is not None:
        segment.audience = payload.audience
    if payload.filters is not None:
        segment.filters = payload.filters.model_dump()

    db.commit()
    db.refresh(segment)
    return _segment_out(db, segment)


@router.delete("/{segment_id}", status_code=204)
def delete_segment(
    segment_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    segment = db.get(Segment, segment_id)
    if segment is None:
        raise HTTPException(status_code=404, detail="Segment not found")
    if segment.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    db.delete(segment)
    db.commit()
