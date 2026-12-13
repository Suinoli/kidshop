"""Seller/admin promotion codes used by storefront checkout."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee
from app.models import Employee, Promotion
from app.schemas_storefront import PromotionIn, PromotionOut

router = APIRouter(prefix="/promotions", tags=["promotions"])


@router.get("", response_model=list[PromotionOut])
def list_promotions(
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    return list(
        db.scalars(
            select(Promotion)
            .where(
                or_(
                    Promotion.shop_id == employee.shop_id,
                    Promotion.shop_id.is_(None),
                )
            )
            .order_by(Promotion.id.desc())
        )
    )


@router.post("", response_model=PromotionOut, status_code=201)
def create_promotion(
    payload: PromotionIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if not {"settings.manage", "products.manage"}.intersection(
        employee.permissions or []
    ):
        raise HTTPException(
            status_code=403, detail="Missing permission to create promotions"
        )
    if payload.shop_id is not None and payload.shop_id != employee.shop_id:
        raise HTTPException(
            status_code=403, detail="Cannot create promotions for another shop"
        )

    code = payload.code.strip().upper()
    if db.scalar(select(Promotion).where(Promotion.code == code)):
        raise HTTPException(status_code=409, detail="Promotion code already exists")

    promotion = Promotion(
        code=code,
        description=payload.description,
        discount_type=payload.discount_type,
        value=payload.value,
        min_subtotal=payload.min_subtotal,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        max_uses=payload.max_uses,
        status=payload.status,
        shop_id=payload.shop_id or employee.shop_id,
    )
    db.add(promotion)
    db.commit()
    db.refresh(promotion)
    return promotion
