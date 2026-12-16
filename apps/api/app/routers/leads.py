from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import get_current_employee, require_permission
from app.models import Customer, Employee, Lead
from app.schemas import (
    LeadBulkDeleteOut,
    LeadConvertOut,
    LeadCreate,
    LeadOut,
    LeadPage,
    LeadSourceOut,
    LeadSummaryOut,
    LeadUpdate,
)
from app.services.common import normalize_phone
from app.services.customer_tags import apply_customer_tags, normalize_tags
from app.services.lead_merge import (
    append_note_lines,
    is_placeholder_name,
    merge_lead_snapshot,
)

router = APIRouter(prefix="/leads", tags=["leads"])


def _apply_lead_tags(lead: Lead, raw: object) -> None:
    lead.tags_text = ", ".join(normalize_tags(raw)) or None


def _validate_assignee(db: Session, shop_id: str, employee_id: int | None) -> None:
    if employee_id is None:
        return
    person = db.get(Employee, employee_id)
    if person is None or person.shop_id != shop_id:
        raise HTTPException(
            status_code=400, detail="Assigned employee is not in this shop"
        )


def _clean(value: str | None) -> str | None:
    if isinstance(value, str):
        value = value.strip()
    return value or None


@router.get("", response_model=LeadPage)
def list_leads(
    shop_id: str = Query("s1"),
    q: str = Query("", max_length=120),
    stage: str = Query("", max_length=24),
    source: str = Query("", max_length=64),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = [Lead.shop_id == shop_id]
    if q:
        digits = normalize_phone(q)
        matches = [
            Lead.name.ilike(f"%{q}%"),
            Lead.email.ilike(f"%{q}%"),
            Lead.company.ilike(f"%{q}%"),
            Lead.tags_text.ilike(f"%{q}%"),
        ]
        if digits:
            matches.append(Lead.phone.ilike(f"%{digits}%"))
        conditions.append(or_(*matches))
    if stage.strip():
        conditions.append(Lead.stage == stage.strip())
    if source.strip():
        conditions.append(Lead.source == source.strip())

    total = db.scalar(select(func.count()).select_from(Lead).where(*conditions)) or 0
    stmt = (
        select(Lead)
        .where(*conditions)
        .order_by(Lead.created_at.desc(), Lead.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return LeadPage(
        items=list(db.scalars(stmt)),
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.get("/summary", response_model=LeadSummaryOut)
def lead_summary(shop_id: str = Query("s1"), db: Session = Depends(get_db)):
    where = Lead.shop_id == shop_id
    by_stage = dict(
        db.execute(
            select(Lead.stage, func.count()).where(where).group_by(Lead.stage)
        ).all()
    )
    total = db.scalar(select(func.count()).select_from(Lead).where(where)) or 0
    without_phone = (
        db.scalar(
            select(func.count())
            .select_from(Lead)
            .where(where, or_(Lead.phone.is_(None), Lead.phone == ""))
        )
        or 0
    )
    return LeadSummaryOut(
        total=int(total),
        new=int(by_stage.get("new", 0)),
        contacted=int(by_stage.get("contacted", 0)),
        qualified=int(by_stage.get("qualified", 0)),
        converted=int(by_stage.get("converted", 0)),
        lost=int(by_stage.get("lost", 0)),
        without_phone=int(without_phone),
    )


@router.get("/sources", response_model=list[LeadSourceOut])
def lead_sources(shop_id: str = Query("s1"), db: Session = Depends(get_db)):
    count = func.count(Lead.id)
    rows = db.execute(
        select(Lead.source, count)
        .where(Lead.shop_id == shop_id)
        .group_by(Lead.source)
        .order_by(count.desc(), Lead.source)
    ).all()
    return [LeadSourceOut(source=source, count=int(total)) for source, total in rows]


@router.delete("/without-phone", response_model=LeadBulkDeleteOut)
def delete_leads_without_phone(
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("settings.manage")),
):
    """Admin-only: delete all leads in the shop that have no phone number."""
    target_shop = shop_id or employee.shop_id
    if target_shop != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    result = db.execute(
        delete(Lead).where(
            Lead.shop_id == target_shop,
            or_(Lead.phone.is_(None), Lead.phone == ""),
        )
    )
    db.commit()
    return LeadBulkDeleteOut(deleted=int(result.rowcount or 0))


@router.get("/{lead_id}", response_model=LeadOut)
def get_lead(lead_id: int, db: Session = Depends(get_db)):
    lead = db.get(Lead, lead_id)
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    return lead


@router.post("", response_model=LeadOut, status_code=201)
def create_lead(
    payload: LeadCreate,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(status_code=403, detail="Cannot add leads to another shop")
    _validate_assignee(db, shop_id, payload.assigned_employee_id)

    phone = normalize_phone(payload.phone) or None
    source = (payload.source or "manual").strip() or "manual"
    existing = None
    if phone:
        existing = db.scalar(
            select(Lead)
            .where(
                Lead.shop_id == shop_id,
                Lead.lead_type == "shop",
                Lead.phone == phone,
            )
            .order_by(Lead.id.asc())
        )
    if existing is not None:
        # Same phone captured from another source: merge instead of duplicating.
        merge_lead_snapshot(
            existing,
            {
                "name": payload.name.strip(),
                "phone": phone or "",
                "email": str(payload.email) if payload.email else "",
                "company": _clean(payload.company) or "",
                "city": _clean(payload.city) or "",
                "source": source,
                "stage": payload.stage,
                "notes": _clean(payload.notes) or "",
                "tags": normalize_tags(payload.tags),
            },
            source=source,
            default_source="manual",
        )
        if existing.assigned_employee_id is None and payload.assigned_employee_id:
            existing.assigned_employee_id = payload.assigned_employee_id
        db.commit()
        db.refresh(existing)
        return existing

    lead = Lead(
        shop_id=shop_id,
        name="",
        lead_type="shop",
        assigned_employee_id=payload.assigned_employee_id,
    )
    merge_lead_snapshot(
        lead,
        {
            "name": payload.name.strip(),
            "phone": phone or "",
            "email": str(payload.email) if payload.email else "",
            "company": _clean(payload.company) or "",
            "city": _clean(payload.city) or "",
            "source": source,
            "stage": payload.stage,
            "notes": _clean(payload.notes) or "",
            "tags": normalize_tags(payload.tags),
        },
        source=source,
        default_source="manual",
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)
    return lead


@router.patch("/{lead_id}", response_model=LeadOut)
def update_lead(
    lead_id: int,
    payload: LeadUpdate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    lead = db.get(Lead, lead_id)
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    if lead.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")

    provided = payload.model_fields_set

    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Name cannot be empty")
        previous_name = _clean(lead.name)
        if (
            previous_name
            and previous_name.lower() != name.lower()
            and not is_placeholder_name(previous_name)
        ):
            lead.notes, _ = append_note_lines(
                lead.notes, [f'[manual] Alias: "{previous_name}"']
            )
        lead.name = name

    if "phone" in provided:
        lead.phone = normalize_phone(payload.phone) or None
    if "email" in provided:
        lead.email = _clean(payload.email)
    for attr in ("company", "city", "notes"):
        if attr in provided:
            setattr(lead, attr, _clean(getattr(payload, attr)))
    if "source" in provided:
        lead.source = _clean(payload.source) or "manual"
    if payload.stage is not None:
        previous = lead.stage
        lead.stage = payload.stage
        if payload.stage == "contacted" and previous != "contacted":
            lead.last_contacted_at = datetime.now(timezone.utc)
    if "assigned_employee_id" in provided:
        _validate_assignee(db, lead.shop_id, payload.assigned_employee_id)
        lead.assigned_employee_id = payload.assigned_employee_id
    if "tags" in provided:
        _apply_lead_tags(lead, payload.tags)

    db.commit()
    db.refresh(lead)
    return lead


@router.post("/{lead_id}/convert", response_model=LeadConvertOut)
def convert_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    """Convert a lead into a customer, reusing an existing match by phone."""
    lead = db.get(Lead, lead_id)
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    if lead.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")

    customer: Customer | None = None
    if lead.customer_id is not None:
        customer = db.get(
            Customer, lead.customer_id, options=[selectinload(Customer.tag_rows)]
        )

    if customer is None:
        phone = normalize_phone(lead.phone) or None
        if phone:
            customer = db.scalar(
                select(Customer)
                .where(Customer.shop_id == lead.shop_id, Customer.phone == phone)
                .options(selectinload(Customer.tag_rows))
            )
        if customer is None:
            customer = Customer(
                shop_id=lead.shop_id,
                name=lead.name.strip(),
                phone=phone,
                email=lead.email,
                company=lead.company,
                city=lead.city,
                notes=lead.notes,
            )
            apply_customer_tags(customer, normalize_tags(lead.tags))
            db.add(customer)
            db.flush()
        else:
            # Merge any new tags from the lead into the existing customer.
            merged = normalize_tags([*customer.tags, *lead.tags])
            apply_customer_tags(customer, merged)

    lead.customer_id = customer.id
    lead.stage = "converted"
    if lead.converted_at is None:
        lead.converted_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(lead)
    db.refresh(customer)
    return LeadConvertOut(lead=lead, customer=customer)


@router.delete("/{lead_id}", status_code=204)
def delete_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("settings.manage")),
):
    """Admin-only: delete a lead (used to clean up phone-less contacts)."""
    lead = db.get(Lead, lead_id)
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    if lead.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    db.delete(lead)
    db.commit()
