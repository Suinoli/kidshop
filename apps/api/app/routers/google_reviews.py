"""Google review tracking attached to completed POS sales."""

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee
from app.models import Customer, Employee, PosSale
from app.routers.marketing import get_setting
from app.schemas import (
    GoogleReviewOut,
    GoogleReviewSendDetail,
    GoogleReviewSendIn,
    GoogleReviewSendOut,
    GoogleReviewUpdate,
)
from app.services.customer_tags import apply_customer_tags, normalize_tags
from app.services.marketing_dispatch import get_connection
from app.services.messaging import (
    DEFAULT_GOOGLE_TEMPLATE,
    render_template,
    send_or_simulate,
)

router = APIRouter(prefix="/google-reviews", tags=["google-reviews"])

GOOGLE_REVIEW_TAG = "google-review"


def _sale_day(sale: PosSale) -> date | None:
    if sale.sale_date is not None:
        return sale.sale_date
    if sale.created_at is not None:
        return sale.created_at.date()
    return None


def _review_out(sale: PosSale) -> GoogleReviewOut:
    customer = sale.customer
    return GoogleReviewOut(
        sale_id=sale.id,
        reference=sale.reference,
        customer_id=sale.customer_id,
        customer_name=customer.name if customer else "",
        customer_phone=(customer.phone or "") if customer else "",
        sale_date=_sale_day(sale),
        total=float(sale.total or 0),
        status=sale.google_review_status or "none",
        requested_at=sale.google_review_requested_at,
        marked_at=sale.google_review_marked_at,
        note=sale.google_review_note or "",
    )


def _get_sale(db: Session, sale_id: int) -> PosSale:
    sale = db.get(PosSale, sale_id, options=[joinedload(PosSale.customer)])
    if sale is None:
        raise HTTPException(status_code=404, detail="Sale not found")
    return sale


@router.get("", response_model=list[GoogleReviewOut])
def list_google_reviews(
    shop_id: str = Query("s1"),
    status: str = Query("", max_length=16),
    q: str = Query("", max_length=120),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    conditions = [
        PosSale.shop_id == shop_id,
        PosSale.status == "completed",
        PosSale.customer_id.is_not(None),
        PosSale.google_review_status != "none",
    ]
    if status.strip():
        conditions.append(PosSale.google_review_status == status.strip())
    stmt = (
        select(PosSale)
        .join(Customer, PosSale.customer_id == Customer.id)
        .where(*conditions)
        .options(joinedload(PosSale.customer))
        .order_by(
            PosSale.sale_date.desc().nullslast(),
            PosSale.id.desc(),
        )
        .limit(limit)
    )
    if q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Customer.name.ilike(pattern),
                Customer.phone.ilike(pattern),
                PosSale.reference.ilike(pattern),
            )
        )
    return [_review_out(sale) for sale in db.scalars(stmt)]


@router.patch("/{sale_id}", response_model=GoogleReviewOut)
def update_google_review(
    sale_id: int,
    payload: GoogleReviewUpdate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    sale = _get_sale(db, sale_id)
    ensure_shop_access(employee, sale.shop_id)
    now = datetime.now(timezone.utc)
    previous_status = sale.google_review_status or "none"
    sale.google_review_status = payload.status
    if payload.status in ("done", "skipped"):
        sale.google_review_marked_at = sale.google_review_marked_at or now
    elif payload.status == "pending":
        sale.google_review_marked_at = None
    elif payload.status == "requested":
        sale.google_review_requested_at = sale.google_review_requested_at or now
    if payload.note is not None:
        sale.google_review_note = payload.note.strip()

    # Keep a customer tag in sync so reviewed customers can be filtered.
    customer = sale.customer
    if customer is not None:
        current_tags = normalize_tags(customer.tags)
        has_tag = any(tag.lower() == GOOGLE_REVIEW_TAG for tag in current_tags)
        if payload.status == "done":
            if not has_tag:
                apply_customer_tags(
                    customer, normalize_tags([*current_tags, GOOGLE_REVIEW_TAG])
                )
        elif previous_status == "done" and has_tag:
            apply_customer_tags(
                customer,
                [tag for tag in current_tags if tag.lower() != GOOGLE_REVIEW_TAG],
            )

    db.commit()
    db.refresh(sale)
    return _review_out(sale)


@router.post("/send", response_model=GoogleReviewSendOut)
def send_google_review_requests(
    payload: GoogleReviewSendIn,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    setting = get_setting(db, shop_id)
    template = (
        payload.message
        or (setting.google_message_template if setting else "")
        or DEFAULT_GOOGLE_TEMPLATE
    )
    review_link = (setting.google_review_link if setting else "") or ""
    if not review_link and not payload.message:
        raise HTTPException(
            status_code=400,
            detail="Configure the Google review link or a custom message first",
        )
    channel = (
        payload.channel
        or (setting.google_default_channel if setting else "whatsapp")
        or "whatsapp"
    )

    if payload.sale_ids:
        targets = list(
            db.scalars(
                select(PosSale)
                .where(
                    PosSale.shop_id == shop_id,
                    PosSale.id.in_(payload.sale_ids),
                    PosSale.status == "completed",
                    PosSale.customer_id.is_not(None),
                )
                .options(joinedload(PosSale.customer))
            )
        )
    else:
        targets = list(
            db.scalars(
                select(PosSale)
                .where(
                    PosSale.shop_id == shop_id,
                    PosSale.status == "completed",
                    PosSale.customer_id.is_not(None),
                    PosSale.google_review_status == "pending",
                )
                .options(joinedload(PosSale.customer))
                .order_by(PosSale.id)
            )
        )

    done_customers = set(
        db.scalars(
            select(PosSale.customer_id).where(
                PosSale.shop_id == shop_id,
                PosSale.status == "completed",
                PosSale.customer_id.is_not(None),
                PosSale.google_review_status == "done",
            )
        )
    )
    connection = get_connection(db, shop_id, channel)
    sent = failed = skipped = 0
    details: list[GoogleReviewSendDetail] = []
    now = datetime.now(timezone.utc)

    for sale in targets:
        customer = sale.customer
        customer_name = customer.name if customer else ""
        if sale.customer_id in done_customers:
            sale.google_review_status = "skipped"
            sale.google_review_note = "Google review already done"
            skipped += 1
            details.append(
                GoogleReviewSendDetail(
                    sale_id=sale.id,
                    customer_name=customer_name,
                    status="skipped",
                    error="Google review already done",
                )
            )
            continue
        phone = (customer.phone or "") if customer else ""
        if not phone:
            skipped += 1
            details.append(
                GoogleReviewSendDetail(
                    sale_id=sale.id,
                    customer_name=customer_name,
                    status="skipped",
                    error="Missing phone number",
                )
            )
            continue
        message = render_template(
            template,
            {
                "customer_name": customer_name,
                "review_link": review_link,
                "sale_reference": sale.reference,
            },
        )
        result = send_or_simulate(connection, channel, phone, message)
        if result.ok:
            sale.google_review_status = "requested"
            sale.google_review_requested_at = now
            sent += 1
            details.append(
                GoogleReviewSendDetail(
                    sale_id=sale.id, customer_name=customer_name, status="sent"
                )
            )
        else:
            failed += 1
            details.append(
                GoogleReviewSendDetail(
                    sale_id=sale.id,
                    customer_name=customer_name,
                    status="failed",
                    error=result.error,
                )
            )

    db.commit()
    return GoogleReviewSendOut(
        sent=sent, failed=failed, skipped=skipped, details=details
    )
