from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee
from app.models import Campaign, CampaignRecipient, Employee, Segment
from app.schemas import (
    CampaignCreate,
    CampaignDispatchOut,
    CampaignOut,
    CampaignRecipientOut,
    CampaignUpdate,
    SegmentMemberOut,
    SegmentPreviewOut,
)
from app.services.segments import count_audience, list_audience, member_dict

router = APIRouter(prefix="/campaigns", tags=["campaigns"])

MAX_AUDIENCE = 5000


def _recipient_counts(db: Session, campaign_id: int) -> dict[str, int]:
    rows = db.execute(
        select(CampaignRecipient.status, func.count())
        .where(CampaignRecipient.campaign_id == campaign_id)
        .group_by(CampaignRecipient.status)
    ).all()
    return {status: int(total) for status, total in rows}


def _campaign_out(db: Session, campaign: Campaign) -> CampaignOut:
    segment_name = None
    if campaign.segment_id is not None:
        segment = db.get(Segment, campaign.segment_id)
        segment_name = segment.name if segment else None
    counts = _recipient_counts(db, campaign.id)
    audience = campaign.audience or "customers"
    filters = campaign.filters or {}
    return CampaignOut(
        id=campaign.id,
        shop_id=campaign.shop_id,
        name=campaign.name,
        channel=campaign.channel or "whatsapp",
        segment_id=campaign.segment_id,
        segment_name=segment_name,
        audience=audience,
        filters=filters,
        message=campaign.message or "",
        offer_code=campaign.offer_code or "",
        status=campaign.status or "draft",
        scheduled_at=campaign.scheduled_at,
        notes=campaign.notes or "",
        audience_count=count_audience(db, campaign.shop_id, audience, filters),
        sent_count=counts.get("sent", 0),
        pending_count=counts.get("pending", 0),
        created_at=campaign.created_at,
    )


def _get_campaign(db: Session, campaign_id: int) -> Campaign:
    campaign = db.get(Campaign, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return campaign


def _resolve_segment(db: Session, shop_id: str, segment_id: int) -> Segment:
    segment = db.get(Segment, segment_id)
    if segment is None or segment.shop_id != shop_id:
        raise HTTPException(status_code=400, detail="Segment is not in this shop")
    return segment


@router.get("", response_model=list[CampaignOut])
def list_campaigns(
    shop_id: str = Query("s1"),
    status: str = Query("", max_length=24),
    db: Session = Depends(get_db),
):
    conditions = [Campaign.shop_id == shop_id]
    if status.strip():
        conditions.append(Campaign.status == status.strip())
    stmt = (
        select(Campaign)
        .where(*conditions)
        .order_by(Campaign.created_at.desc(), Campaign.id.desc())
    )
    return [_campaign_out(db, campaign) for campaign in db.scalars(stmt)]


@router.post("", response_model=CampaignOut, status_code=201)
def create_campaign(
    payload: CampaignCreate,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(
            status_code=403, detail="Cannot add campaigns to another shop"
        )

    audience = payload.audience
    filters = payload.filters.model_dump() if payload.filters else {}
    segment_id = payload.segment_id
    if segment_id is not None:
        segment = _resolve_segment(db, shop_id, segment_id)
        audience = segment.audience or "customers"
        filters = segment.filters or {}

    campaign = Campaign(
        shop_id=shop_id,
        name=payload.name.strip(),
        channel=payload.channel,
        segment_id=segment_id,
        audience=audience,
        filters=filters,
        message=payload.message or "",
        offer_code=(payload.offer_code or "").strip(),
        status="scheduled" if payload.scheduled_at else "draft",
        scheduled_at=payload.scheduled_at,
        notes=payload.notes or "",
        created_by_employee_id=employee.id,
    )
    db.add(campaign)
    db.commit()
    db.refresh(campaign)
    return _campaign_out(db, campaign)


@router.get("/{campaign_id}", response_model=CampaignOut)
def get_campaign(campaign_id: int, db: Session = Depends(get_db)):
    return _campaign_out(db, _get_campaign(db, campaign_id))


@router.patch("/{campaign_id}", response_model=CampaignOut)
def update_campaign(
    campaign_id: int,
    payload: CampaignUpdate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    campaign = _get_campaign(db, campaign_id)
    if campaign.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")

    provided = payload.model_fields_set
    if payload.name is not None:
        campaign.name = payload.name.strip()
    if payload.channel is not None:
        campaign.channel = payload.channel
    if "message" in provided:
        campaign.message = payload.message or ""
    if "offer_code" in provided:
        campaign.offer_code = (payload.offer_code or "").strip()
    if "notes" in provided:
        campaign.notes = payload.notes or ""
    if "scheduled_at" in provided:
        campaign.scheduled_at = payload.scheduled_at
    if payload.status is not None:
        campaign.status = payload.status

    if "segment_id" in provided:
        if payload.segment_id is None:
            campaign.segment_id = None
            if payload.audience is not None:
                campaign.audience = payload.audience
            # Clearing the segment drops its snapshot unless new filters are given.
            campaign.filters = (
                payload.filters.model_dump() if payload.filters is not None else {}
            )
        else:
            segment = _resolve_segment(db, campaign.shop_id, payload.segment_id)
            campaign.segment_id = segment.id
            campaign.audience = segment.audience or "customers"
            campaign.filters = segment.filters or {}
    else:
        if payload.audience is not None:
            campaign.audience = payload.audience
        if payload.filters is not None:
            campaign.filters = payload.filters.model_dump()

    db.commit()
    db.refresh(campaign)
    return _campaign_out(db, campaign)


@router.delete("/{campaign_id}", status_code=204)
def delete_campaign(
    campaign_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    campaign = _get_campaign(db, campaign_id)
    if campaign.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    db.execute(
        delete(CampaignRecipient).where(CampaignRecipient.campaign_id == campaign.id)
    )
    db.delete(campaign)
    db.commit()


@router.get("/{campaign_id}/preview", response_model=SegmentPreviewOut)
def preview_campaign_audience(
    campaign_id: int,
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    campaign = _get_campaign(db, campaign_id)
    audience = campaign.audience or "customers"
    filters = campaign.filters or {}
    total = count_audience(db, campaign.shop_id, audience, filters)
    members = list_audience(
        db, campaign.shop_id, audience, filters, limit=limit, offset=0
    )
    return SegmentPreviewOut(
        total=total,
        items=[SegmentMemberOut(**member_dict(m, audience)) for m in members],
    )


@router.get("/{campaign_id}/recipients", response_model=list[CampaignRecipientOut])
def list_campaign_recipients(
    campaign_id: int,
    db: Session = Depends(get_db),
):
    _get_campaign(db, campaign_id)
    stmt = (
        select(CampaignRecipient)
        .where(CampaignRecipient.campaign_id == campaign_id)
        .order_by(CampaignRecipient.id)
    )
    return list(db.scalars(stmt))


@router.post("/{campaign_id}/dispatch", response_model=CampaignDispatchOut)
def dispatch_campaign(
    campaign_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    """Materialise the audience and mark pending recipients as sent.

    Delivery is simulated (no external provider) so the workflow and tracking
    are in place for a later WhatsApp/SMS/email integration.
    """
    campaign = _get_campaign(db, campaign_id)
    if campaign.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")

    existing = int(
        db.scalar(
            select(func.count())
            .select_from(CampaignRecipient)
            .where(CampaignRecipient.campaign_id == campaign.id)
        )
        or 0
    )
    if existing == 0:
        members = list_audience(
            db,
            campaign.shop_id,
            campaign.audience or "customers",
            campaign.filters or {},
            limit=MAX_AUDIENCE,
            offset=0,
        )
        for member in members:
            db.add(
                CampaignRecipient(
                    campaign_id=campaign.id,
                    customer_id=None if campaign.audience == "leads" else member.id,
                    lead_id=member.id if campaign.audience == "leads" else None,
                    name=member.name,
                    phone=member.phone or "",
                    email=member.email or "",
                    status="pending",
                )
            )
        db.flush()

    recipients = list(
        db.scalars(
            select(CampaignRecipient).where(
                CampaignRecipient.campaign_id == campaign.id
            )
        )
    )
    now = datetime.now(timezone.utc)
    sent = 0
    failed = 0
    for recipient in recipients:
        if recipient.status != "pending":
            continue
        contact = recipient.email if campaign.channel == "email" else recipient.phone
        if not contact:
            recipient.status = "failed"
            recipient.error = "Missing contact for channel"
            failed += 1
        else:
            recipient.status = "sent"
            recipient.sent_at = now
            recipient.error = None
            sent += 1

    campaign.status = "completed"
    db.commit()
    db.refresh(campaign)
    return CampaignDispatchOut(
        campaign=_campaign_out(db, campaign),
        recipients_total=len(recipients),
        sent=sent,
        failed=failed,
    )
