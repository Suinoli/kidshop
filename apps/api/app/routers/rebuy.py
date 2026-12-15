"""Repeat-purchase predictions ("Rebuy Radar") and reminder delivery."""

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee
from app.models import (
    Customer,
    Employee,
    PosSale,
    PosSaleLine,
    Product,
    RebuyReminder,
)
from app.routers.marketing import get_setting
from app.schemas import (
    RebuyPredictionOut,
    RebuyReminderIn,
    RebuyReminderOut,
)
from app.services.marketing_dispatch import (
    dispatch_due_rebuy_reminders,
    get_connection,
)
from app.services.messaging import (
    DEFAULT_REBUY_TEMPLATE,
    render_template,
    send_or_simulate,
)

router = APIRouter(prefix="/rebuy", tags=["rebuy"])


def _date_of(value) -> date | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _product_key(product_id: int | None, product_name: str | None) -> str:
    if product_id is not None:
        return f"p{product_id}"
    return "n:" + (product_name or "").strip().lower()


def _latest_purchase_date(
    db: Session, shop_id: str, customer_id: int, product_key: str
) -> date | None:
    sale_day = func.coalesce(PosSale.sale_date, func.date(PosSale.created_at))
    stmt = (
        select(func.max(sale_day))
        .join(PosSaleLine, PosSaleLine.sale_id == PosSale.id)
        .where(
            PosSale.shop_id == shop_id,
            PosSale.status == "completed",
            PosSale.customer_id == customer_id,
        )
    )
    if product_key.startswith("p") and product_key[1:].isdigit():
        stmt = stmt.where(PosSaleLine.product_id == int(product_key[1:]))
    else:
        stmt = stmt.where(
            func.lower(func.trim(PosSaleLine.product_name)) == product_key[2:]
        )
    return _date_of(db.scalar(stmt))


def _build_predictions(
    db: Session, shop_id: str, window_days: int, q: str
) -> list[RebuyPredictionOut]:
    setting = get_setting(db, shop_id)
    recurrence = (setting.rebuy_recurrence_days if setting else 365) or 365
    first_lead = (
        25
        if setting is None or setting.rebuy_first_lead_days is None
        else setting.rebuy_first_lead_days
    )
    second_lead = (
        14
        if setting is None or setting.rebuy_second_lead_days is None
        else setting.rebuy_second_lead_days
    )

    sale_day = func.coalesce(PosSale.sale_date, func.date(PosSale.created_at))
    rows = db.execute(
        select(
            PosSale.customer_id,
            Customer.name,
            Customer.phone,
            PosSaleLine.product_id,
            PosSaleLine.product_name,
            func.max(sale_day).label("last_date"),
        )
        .join(PosSaleLine, PosSaleLine.sale_id == PosSale.id)
        .join(Customer, Customer.id == PosSale.customer_id)
        .where(
            PosSale.shop_id == shop_id,
            PosSale.status == "completed",
            PosSale.customer_id.is_not(None),
        )
        .group_by(
            PosSale.customer_id,
            Customer.name,
            Customer.phone,
            PosSaleLine.product_id,
            PosSaleLine.product_name,
        )
    ).all()

    merged: dict[tuple[int, str], dict] = {}
    for row in rows:
        last_date = _date_of(row.last_date)
        if last_date is None:
            continue
        key = (int(row.customer_id), _product_key(row.product_id, row.product_name))
        existing = merged.get(key)
        if existing is None or last_date > existing["last_date"]:
            merged[key] = {
                "customer_id": int(row.customer_id),
                "customer_name": row.name or "",
                "phone": row.phone or "",
                "product_id": row.product_id,
                "product_key": key[1],
                "product_name": (row.product_name or "").strip(),
                "last_date": last_date,
            }

    reminders = {
        (r.customer_id, r.product_key, r.predicted_date, r.stage): r
        for r in db.scalars(
            select(RebuyReminder).where(RebuyReminder.shop_id == shop_id)
        )
    }
    today = date.today()
    now = datetime.now(timezone.utc)
    horizon = today + timedelta(days=window_days)
    needle = q.strip().lower()
    predictions: list[RebuyPredictionOut] = []

    for entry in merged.values():
        predicted = entry["last_date"] + timedelta(days=recurrence)
        while predicted < today:
            predicted += timedelta(days=recurrence)
        first_due = predicted - timedelta(days=first_lead)
        second_due = predicted - timedelta(days=second_lead)
        if first_due > horizon:
            continue
        if needle:
            haystack = (
                f"{entry['customer_name']} {entry['phone']} {entry['product_name']}"
            ).lower()
            if needle not in haystack:
                continue

        first = reminders.get(
            (entry["customer_id"], entry["product_key"], predicted, "first")
        )
        second = reminders.get(
            (entry["customer_id"], entry["product_key"], predicted, "second")
        )
        first_sent = bool(first and first.status == "sent")
        second_sent = bool(second and second.status == "sent")
        first_scheduled = bool(
            first
            and first.status == "scheduled"
            and (first.scheduled_for is None or _as_utc(first.scheduled_for) > now)
        )
        second_scheduled = bool(
            second
            and second.status == "scheduled"
            and (second.scheduled_for is None or _as_utc(second.scheduled_for) > now)
        )

        if second_sent:
            status = "second_sent"
        elif second_scheduled:
            status = "second_scheduled"
        elif first_sent and today >= second_due:
            status = "second_due"
        elif first_scheduled:
            status = "first_scheduled"
        elif first_sent:
            status = "first_sent"
        elif today >= first_due:
            status = "first_due"
        else:
            status = "upcoming"

        predictions.append(
            RebuyPredictionOut(
                customer_id=entry["customer_id"],
                customer_name=entry["customer_name"],
                phone=entry["phone"],
                product_id=entry["product_id"],
                product_key=entry["product_key"],
                product_name=entry["product_name"],
                last_purchase_date=entry["last_date"],
                predicted_date=predicted,
                first_due_date=first_due,
                second_due_date=second_due,
                first_sent_at=first.sent_at if first_sent and first else None,
                second_sent_at=second.sent_at if second_sent and second else None,
                first_scheduled_for=(
                    first.scheduled_for if first_scheduled and first else None
                ),
                second_scheduled_for=(
                    second.scheduled_for if second_scheduled and second else None
                ),
                status=status,
                days_until=(predicted - today).days,
            )
        )

    predictions.sort(
        key=lambda p: (
            p.first_due_date,
            p.customer_name.lower(),
            p.product_name.lower(),
        )
    )
    return predictions


@router.get("/predictions", response_model=list[RebuyPredictionOut])
def list_predictions(
    shop_id: str = Query("s1"),
    window_days: int = Query(120, ge=1, le=400),
    q: str = Query("", max_length=120),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    return _build_predictions(db, shop_id, window_days, q)


@router.post("/reminders", response_model=RebuyReminderOut)
def send_rebuy_reminder(
    payload: RebuyReminderIn,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    customer = db.get(Customer, payload.customer_id)
    if customer is None or customer.shop_id != shop_id:
        raise HTTPException(status_code=400, detail="Customer is not in this shop")

    product_key = payload.product_key.strip()
    product_id: int | None = None
    if product_key.startswith("p") and product_key[1:].isdigit():
        product = db.get(Product, int(product_key[1:]))
        if product is None or product.shop_id != shop_id:
            raise HTTPException(status_code=400, detail="Product is not in this shop")
        product_id = product.id
        product_name = product.name
    elif product_key.startswith("n:"):
        product_name = product_key[2:]
    else:
        raise HTTPException(status_code=400, detail="Invalid product key")

    setting = get_setting(db, shop_id)
    template = (
        payload.message
        or (setting.rebuy_message_template if setting else "")
        or DEFAULT_REBUY_TEMPLATE
    )
    channel = (
        payload.channel
        or (setting.rebuy_default_channel if setting else "whatsapp")
        or "whatsapp"
    )
    days_until = (payload.predicted_date - date.today()).days
    message = render_template(
        template,
        {
            "customer_name": customer.name,
            "product_name": product_name,
            "predicted_date": payload.predicted_date.isoformat(),
            "days_until": days_until,
        },
    )

    last_date = _latest_purchase_date(db, shop_id, customer.id, product_key)
    reminder = db.scalar(
        select(RebuyReminder).where(
            RebuyReminder.shop_id == shop_id,
            RebuyReminder.customer_id == customer.id,
            RebuyReminder.product_key == product_key,
            RebuyReminder.predicted_date == payload.predicted_date,
            RebuyReminder.stage == payload.stage,
        )
    )
    if reminder is None:
        reminder = RebuyReminder(
            shop_id=shop_id,
            customer_id=customer.id,
            product_key=product_key,
            predicted_date=payload.predicted_date,
            stage=payload.stage,
            last_purchase_date=last_date or payload.predicted_date,
        )
        db.add(reminder)
    reminder.product_id = product_id
    reminder.product_name = product_name
    reminder.customer_name = customer.name
    reminder.phone = customer.phone or ""
    reminder.last_purchase_date = last_date or payload.predicted_date
    reminder.channel = channel
    reminder.message = message

    now = datetime.now(timezone.utc)
    scheduled = _as_utc(payload.scheduled_for)
    if scheduled is not None and scheduled > now:
        reminder.status = "scheduled"
        reminder.scheduled_for = scheduled
        reminder.sent_at = None
        reminder.provider_message_id = None
        reminder.error = None
        db.commit()
        db.refresh(reminder)
        return RebuyReminderOut(id=reminder.id, ok=True, status="scheduled")

    reminder.scheduled_for = None
    if not reminder.phone:
        reminder.status = "failed"
        reminder.sent_at = now
        reminder.error = "Missing phone number"
        db.commit()
        db.refresh(reminder)
        return RebuyReminderOut(
            id=reminder.id, ok=False, status="failed", error=reminder.error
        )

    connection = get_connection(db, shop_id, channel)
    result = send_or_simulate(connection, channel, reminder.phone, message)
    reminder.sent_at = now
    if result.ok:
        reminder.status = "sent"
        reminder.provider_message_id = result.provider_message_id
        reminder.error = None
    else:
        reminder.status = "failed"
        reminder.error = (result.error or "Send failed")[:255]
    db.commit()
    db.refresh(reminder)
    return RebuyReminderOut(
        id=reminder.id,
        ok=result.ok,
        status=reminder.status,
        provider_message_id=reminder.provider_message_id,
        error=reminder.error,
        simulated=result.simulated,
    )


@router.post("/run-due")
def run_due_rebuy(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    return {"reminders": dispatch_due_rebuy_reminders(db, shop_id)}
