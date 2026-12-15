"""Auto-applied tag discounts (BOGO / quantity tiers)."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee
from app.models import Employee, Tag, TagDiscount
from app.schemas import TagDiscountIn, TagDiscountOut
from app.services.tag_discounts import normalize_tiers

router = APIRouter(prefix="/tag-discounts", tags=["tag-discounts"])


def _can_manage(employee: Employee) -> bool:
    return bool(
        {"products.manage", "settings.manage"}.intersection(employee.permissions or [])
    )


def _serialize(rule: TagDiscount) -> TagDiscountOut:
    return TagDiscountOut(
        id=rule.id,
        shop_id=rule.shop_id,
        tag_id=rule.tag_id,
        tag_name=rule.tag.name if rule.tag else "",
        name=rule.name or "",
        rule_type=rule.rule_type,
        tiers=normalize_tiers(rule.tiers),
        status=rule.status,
    )


def _resolve_tag(
    db: Session, shop_id: str, tag_id: int | None, tag_name: str | None
) -> Tag:
    if tag_id is not None:
        tag = db.get(Tag, tag_id)
        if tag is None or tag.shop_id != shop_id:
            raise HTTPException(status_code=404, detail="Tag not found")
        return tag
    name = (tag_name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Provide a tag_id or tag_name")
    tag = db.scalar(
        select(Tag).where(Tag.shop_id == shop_id, func.lower(Tag.name) == name.lower())
    )
    if tag is None:
        tag = Tag(shop_id=shop_id, name=name)
        db.add(tag)
        db.flush()
    return tag


@router.get("", response_model=list[TagDiscountOut])
def list_tag_discounts(
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    target_shop = shop_id or employee.shop_id
    ensure_shop_access(employee, target_shop)
    rules = list(
        db.scalars(
            select(TagDiscount)
            .where(TagDiscount.shop_id == target_shop)
            .options(selectinload(TagDiscount.tag))
            .order_by(TagDiscount.id)
        )
    )
    return [_serialize(rule) for rule in rules]


@router.post("", response_model=TagDiscountOut, status_code=201)
def upsert_tag_discount(
    payload: TagDiscountIn,
    shop_id: str = Query(""),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    target_shop = shop_id or employee.shop_id
    ensure_shop_access(employee, target_shop)
    if not _can_manage(employee):
        raise HTTPException(
            status_code=403, detail="Missing permission to manage tag discounts"
        )

    tag = _resolve_tag(db, target_shop, payload.tag_id, payload.tag_name)
    tiers = normalize_tiers(payload.tiers)
    if payload.rule_type == "tiered" and not tiers:
        raise HTTPException(
            status_code=400,
            detail="Tiered discounts need at least one tier (min_qty + percent)",
        )

    rule = db.scalar(select(TagDiscount).where(TagDiscount.tag_id == tag.id))
    if rule is None:
        rule = TagDiscount(shop_id=target_shop, tag_id=tag.id)
        db.add(rule)
    rule.name = payload.name.strip() or tag.name
    rule.rule_type = payload.rule_type
    rule.tiers = tiers if payload.rule_type == "tiered" else []
    rule.status = payload.status
    db.commit()
    db.refresh(rule)
    return _serialize(rule)


@router.delete("/{rule_id}", status_code=204)
def delete_tag_discount(
    rule_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    rule = db.get(TagDiscount, rule_id)
    if rule is None:
        raise HTTPException(status_code=404, detail="Tag discount not found")
    ensure_shop_access(employee, rule.shop_id)
    if not _can_manage(employee):
        raise HTTPException(
            status_code=403, detail="Missing permission to manage tag discounts"
        )
    db.delete(rule)
    db.commit()
