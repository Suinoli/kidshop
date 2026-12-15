"""Marketing hub: provider connections, settings, and scheduler trigger."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee
from app.models import Employee, MarketingConnection, MarketingSetting
from app.schemas import (
    MarketingConnectionOut,
    MarketingConnectionUpdate,
    MarketingSettingOut,
    MarketingSettingUpdate,
    MarketingTestIn,
    MarketingTestOut,
)
from app.services.marketing_dispatch import get_connection, run_due_tasks
from app.services.messaging import (
    DEFAULT_GOOGLE_TEMPLATE,
    DEFAULT_PROVIDER,
    DEFAULT_REBUY_TEMPLATE,
    MessagingError,
    mask_config,
    merge_config,
    send_via_connection,
)

router = APIRouter(prefix="/marketing", tags=["marketing"])

VALID_CHANNELS = ("whatsapp", "sms")
REQUIRED_CONFIG = {
    "whatsapp": ("phone_number_id", "access_token"),
    "sms": ("account_sid", "auth_token", "from_number"),
}


def _connection_out(conn: MarketingConnection) -> MarketingConnectionOut:
    return MarketingConnectionOut(
        id=conn.id,
        shop_id=conn.shop_id,
        channel=conn.channel,
        provider=conn.provider or "",
        status=conn.status or "disconnected",
        account_ref=conn.account_ref or "",
        phone_number=conn.phone_number or "",
        config=mask_config(conn.channel, conn.config or {}),
        connected=(conn.status == "connected"),
        last_tested_at=conn.last_tested_at,
        last_error=conn.last_error,
    )


def setting_out(shop_id: str, setting: MarketingSetting | None) -> MarketingSettingOut:
    if setting is None:
        return MarketingSettingOut(
            shop_id=shop_id,
            google_message_template=DEFAULT_GOOGLE_TEMPLATE,
            rebuy_message_template=DEFAULT_REBUY_TEMPLATE,
        )
    return MarketingSettingOut(
        shop_id=shop_id,
        google_review_link=setting.google_review_link or "",
        google_message_template=setting.google_message_template
        or DEFAULT_GOOGLE_TEMPLATE,
        google_default_channel=setting.google_default_channel or "whatsapp",
        rebuy_recurrence_days=setting.rebuy_recurrence_days or 365,
        rebuy_first_lead_days=(
            25
            if setting.rebuy_first_lead_days is None
            else setting.rebuy_first_lead_days
        ),
        rebuy_second_lead_days=(
            14
            if setting.rebuy_second_lead_days is None
            else setting.rebuy_second_lead_days
        ),
        rebuy_default_channel=setting.rebuy_default_channel or "whatsapp",
        rebuy_message_template=setting.rebuy_message_template or DEFAULT_REBUY_TEMPLATE,
    )


def get_setting(db: Session, shop_id: str) -> MarketingSetting | None:
    return db.scalar(
        select(MarketingSetting).where(MarketingSetting.shop_id == shop_id)
    )


@router.get("/connections", response_model=list[MarketingConnectionOut])
def list_connections(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    rows = db.scalars(
        select(MarketingConnection)
        .where(MarketingConnection.shop_id == shop_id)
        .order_by(MarketingConnection.channel)
    )
    return [_connection_out(row) for row in rows]


@router.put("/connections/{channel}", response_model=MarketingConnectionOut)
def save_connection(
    channel: str,
    payload: MarketingConnectionUpdate,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    if channel not in VALID_CHANNELS:
        raise HTTPException(status_code=400, detail="Unknown marketing channel")

    existing = get_connection(db, shop_id, channel)
    merged = merge_config(
        channel, existing.config if existing else {}, payload.config or {}
    )
    if payload.status == "connected":
        missing = [
            key
            for key in REQUIRED_CONFIG[channel]
            if not str(merged.get(key) or "").strip()
        ]
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"Missing required field(s): {', '.join(missing)}",
            )

    account_ref = payload.account_ref.strip()
    phone_number = payload.phone_number.strip()
    if channel == "whatsapp":
        account_ref = account_ref or str(merged.get("phone_number_id") or "")
    else:
        phone_number = phone_number or str(merged.get("from_number") or "")
        account_ref = account_ref or str(merged.get("account_sid") or "")

    if existing is None:
        existing = MarketingConnection(shop_id=shop_id, channel=channel)
        db.add(existing)
    existing.provider = payload.provider.strip() or DEFAULT_PROVIDER[channel]
    existing.account_ref = account_ref
    existing.phone_number = phone_number
    existing.config = merged
    existing.status = payload.status
    existing.last_error = None
    db.commit()
    db.refresh(existing)
    return _connection_out(existing)


@router.delete("/connections/{channel}", status_code=204)
def disconnect(
    channel: str,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    existing = get_connection(db, shop_id, channel)
    if existing is not None:
        db.delete(existing)
        db.commit()


@router.post("/connections/{channel}/test", response_model=MarketingTestOut)
def test_connection(
    channel: str,
    payload: MarketingTestIn,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    if channel not in VALID_CHANNELS:
        raise HTTPException(status_code=400, detail="Unknown marketing channel")
    connection = get_connection(db, shop_id, channel)
    if connection is None or connection.status != "connected":
        raise HTTPException(
            status_code=400, detail=f"{channel} is not connected for this shop"
        )
    connection.last_tested_at = datetime.now(timezone.utc)
    try:
        result = send_via_connection(connection, channel, payload.to, payload.message)
        connection.last_error = None
        db.commit()
        return MarketingTestOut(
            ok=True,
            provider_message_id=result.provider_message_id,
            simulated=result.simulated,
        )
    except MessagingError as exc:
        connection.last_error = str(exc)[:255]
        db.commit()
        return MarketingTestOut(ok=False, error=str(exc))


@router.get("/settings", response_model=MarketingSettingOut)
def read_settings(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    return setting_out(shop_id, get_setting(db, shop_id))


@router.put("/settings", response_model=MarketingSettingOut)
def update_settings(
    payload: MarketingSettingUpdate,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    setting = get_setting(db, shop_id)
    if setting is None:
        setting = MarketingSetting(shop_id=shop_id)
        db.add(setting)
    for field in (
        "google_review_link",
        "google_message_template",
        "google_default_channel",
        "rebuy_recurrence_days",
        "rebuy_first_lead_days",
        "rebuy_second_lead_days",
        "rebuy_default_channel",
        "rebuy_message_template",
    ):
        value = getattr(payload, field)
        if value is not None:
            setattr(setting, field, value)
    db.commit()
    db.refresh(setting)
    return setting_out(shop_id, setting)


@router.post("/run-due")
def run_due(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    """Dispatch any scheduled campaigns/reminders that are due (also runs on a loop)."""
    ensure_shop_access(employee, shop_id)
    return run_due_tasks(db, shop_id)
