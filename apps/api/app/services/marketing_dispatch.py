"""Campaign + repeat-purchase reminder dispatch and the background scheduler."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Campaign,
    CampaignRecipient,
    MarketingConnection,
    RebuyReminder,
)
from app.services.messaging import send_or_simulate
from app.services.segments import list_audience

MAX_AUDIENCE = 5000


def get_connection(
    db: Session, shop_id: str, channel: str
) -> MarketingConnection | None:
    return db.scalar(
        select(MarketingConnection).where(
            MarketingConnection.shop_id == shop_id,
            MarketingConnection.channel == channel,
        )
    )


def dispatch_campaign_record(db: Session, campaign: Campaign) -> tuple[int, int, int]:
    """Materialise the audience (if needed) and deliver pending recipients."""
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
    channel = (campaign.channel or "whatsapp").strip()
    connection = (
        get_connection(db, campaign.shop_id, channel)
        if channel in ("whatsapp", "sms")
        else None
    )
    sent = 0
    failed = 0
    for recipient in recipients:
        if recipient.status != "pending":
            continue
        contact = recipient.email if channel == "email" else recipient.phone
        if not contact:
            recipient.status = "failed"
            recipient.error = "Missing contact for channel"
            failed += 1
            continue
        if channel in ("whatsapp", "sms"):
            result = send_or_simulate(
                connection, channel, contact, campaign.message or ""
            )
            if result.ok:
                recipient.status = "sent"
                recipient.sent_at = now
                recipient.provider_message_id = result.provider_message_id
                recipient.error = None
                sent += 1
            else:
                recipient.status = "failed"
                recipient.error = result.error or "Send failed"
                failed += 1
        else:
            # email / in-store have no live provider yet — record as sent.
            recipient.status = "sent"
            recipient.sent_at = now
            recipient.error = None
            sent += 1

    campaign.status = "completed"
    db.commit()
    db.refresh(campaign)
    return len(recipients), sent, failed


def dispatch_rebuy_reminder(db: Session, reminder: RebuyReminder) -> RebuyReminder:
    connection = get_connection(db, reminder.shop_id, reminder.channel)
    result = send_or_simulate(
        connection, reminder.channel, reminder.phone, reminder.message or ""
    )
    now = datetime.now(timezone.utc)
    if result.ok:
        reminder.status = "sent"
        reminder.sent_at = now
        reminder.provider_message_id = result.provider_message_id
        reminder.error = None
    else:
        reminder.status = "failed"
        reminder.sent_at = now
        reminder.error = (result.error or "Send failed")[:255]
    return reminder


def dispatch_due_campaigns(db: Session, shop_id: str | None = None) -> int:
    now = datetime.now(timezone.utc)
    conditions = [
        Campaign.status == "scheduled",
        Campaign.scheduled_at.is_not(None),
        Campaign.scheduled_at <= now,
    ]
    if shop_id:
        conditions.append(Campaign.shop_id == shop_id)
    campaigns = list(db.scalars(select(Campaign).where(*conditions)))
    processed = 0
    for campaign in campaigns:
        try:
            dispatch_campaign_record(db, campaign)
            processed += 1
        except Exception:  # pragma: no cover - defensive scheduler guard
            db.rollback()
    return processed


def dispatch_due_rebuy_reminders(db: Session, shop_id: str | None = None) -> int:
    now = datetime.now(timezone.utc)
    conditions = [
        RebuyReminder.status == "scheduled",
        RebuyReminder.scheduled_for.is_not(None),
        RebuyReminder.scheduled_for <= now,
    ]
    if shop_id:
        conditions.append(RebuyReminder.shop_id == shop_id)
    reminders = list(db.scalars(select(RebuyReminder).where(*conditions)))
    processed = 0
    for reminder in reminders:
        try:
            dispatch_rebuy_reminder(db, reminder)
            db.commit()
            processed += 1
        except Exception:  # pragma: no cover - defensive scheduler guard
            db.rollback()
    return processed


def run_due_tasks(db: Session, shop_id: str | None = None) -> dict[str, int]:
    campaigns = dispatch_due_campaigns(db, shop_id)
    reminders = dispatch_due_rebuy_reminders(db, shop_id)
    return {"campaigns": campaigns, "reminders": reminders}
