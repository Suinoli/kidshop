"""Platform lead marketplace (shop-facing) + ops CSV import."""

import json

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee, require_permission
from app.models import Employee
from app.schemas import (
    ImportReport,
    PlatformLeadFacetsOut,
    PlatformLeadPageOut,
    PlatformLeadPurchaseIn,
    PlatformLeadPurchaseOut,
    PlatformLeadQuoteIn,
    PlatformLeadQuoteOut,
    PurchasedLeadPageOut,
)
from app.services.import_platform_leads import import_platform_leads
from app.services.platform_leads import (
    facets_for,
    list_marketplace_leads,
    purchase_leads,
    purchased_leads,
    quote_leads,
)

router = APIRouter(prefix="/platform-leads", tags=["platform-leads"])


def _parse_facets(raw: str) -> dict[str, list[str]]:
    text = (raw or "").strip()
    if not text:
        return {}
    try:
        data = json.loads(text)
    except ValueError:
        return {}
    if not isinstance(data, dict):
        return {}
    parsed: dict[str, list[str]] = {}
    for key, value in data.items():
        if isinstance(value, list):
            parsed[str(key)] = [str(v) for v in value if str(v).strip()]
        elif isinstance(value, str) and value.strip():
            parsed[str(key)] = [v.strip() for v in value.split(",") if v.strip()]
    return parsed


@router.get("", response_model=PlatformLeadPageOut)
def list_platform_leads(
    q: str = Query("", max_length=120),
    gender: str = Query("", max_length=32),
    income_group: str = Query("", max_length=48),
    age_band: str = Query("", max_length=24),
    city: str = Query("", max_length=120),
    state: str = Query("", max_length=120),
    education_level: str = Query("", max_length=48),
    occupation: str = Query("", max_length=80),
    primary_language: str = Query("", max_length=48),
    min_age: int | None = Query(None, ge=0, le=120),
    max_age: int | None = Query(None, ge=0, le=120),
    has_kids: bool | None = Query(None),
    min_spend: float | None = Query(None, ge=0),
    max_spend: float | None = Query(None, ge=0),
    min_order_count: int | None = Query(None, ge=0),
    min_lead_score: int | None = Query(None, ge=0, le=100),
    min_quality_score: int | None = Query(None, ge=0, le=100),
    tag: str = Query("", max_length=64),
    facets: str = Query("", max_length=2000),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    target_shop = shop_id or employee.shop_id
    ensure_shop_access(employee, target_shop)
    filters = {
        "q": q,
        "gender": gender,
        "income_group": income_group,
        "age_band": age_band,
        "city": city,
        "state": state,
        "education_level": education_level,
        "occupation": occupation,
        "primary_language": primary_language,
        "min_age": min_age,
        "max_age": max_age,
        "has_kids": has_kids,
        "min_spend": min_spend,
        "max_spend": max_spend,
        "min_order_count": min_order_count,
        "min_lead_score": min_lead_score,
        "min_quality_score": min_quality_score,
        "tag": tag,
        "facets": _parse_facets(facets),
    }
    total, items = list_marketplace_leads(
        db, target_shop, filters, limit=limit, offset=offset
    )
    from app.config import settings

    return PlatformLeadPageOut(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
        credits_per_lead=int(settings.platform_lead_price_credits),
    )


@router.get("/facets", response_model=PlatformLeadFacetsOut)
def platform_lead_facets(
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    return facets_for(db)


@router.post("/quote", response_model=PlatformLeadQuoteOut)
def quote_platform_leads(
    payload: PlatformLeadQuoteIn,
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    target_shop = shop_id or employee.shop_id
    ensure_shop_access(employee, target_shop)
    return quote_leads(
        db,
        target_shop,
        payload.filters.model_dump(),
        payload.lead_ids,
        payload.max_leads,
    )


@router.post("/purchase", response_model=PlatformLeadPurchaseOut)
def purchase_platform_leads(
    payload: PlatformLeadPurchaseIn,
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    target_shop = shop_id or employee.shop_id
    ensure_shop_access(employee, target_shop)
    filters = payload.filters.model_dump() if payload.filters else {}
    try:
        return purchase_leads(
            db,
            target_shop,
            employee.id,
            filters,
            payload.lead_ids,
            payload.max_leads,
        )
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/purchased", response_model=PurchasedLeadPageOut)
def list_purchased_leads(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    target_shop = shop_id or employee.shop_id
    ensure_shop_access(employee, target_shop)
    total, items = purchased_leads(db, target_shop, limit=limit, offset=offset)
    return PurchasedLeadPageOut(items=items, total=total, limit=limit, offset=offset)


@router.post("/import", response_model=ImportReport)
def import_platform_leads_csv(
    file: UploadFile = File(...),
    dry_run: bool = Query(False),
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("settings.manage")),
):
    """Ops-only: import the platform lead catalog from CSV."""
    raw = file.file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    content = raw.decode("utf-8-sig", errors="replace")
    return import_platform_leads(db, content, file.filename or "", dry_run)
