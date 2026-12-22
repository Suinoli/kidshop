from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import ensure_shop_access, require_permission
from app.models import Employee, Shop
from app.schemas import ShopOut, ShopUpdate

router = APIRouter(prefix="/shops", tags=["shops"])


@router.get("", response_model=list[ShopOut])
def list_shops(db: Session = Depends(get_db)):
    return list(db.scalars(select(Shop).order_by(Shop.name)))


@router.put("/{shop_id}", response_model=ShopOut)
def update_shop(
    shop_id: str,
    payload: ShopUpdate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("settings.manage")),
):
    ensure_shop_access(employee, shop_id)
    shop = db.get(Shop, shop_id)
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    for field in ("name", "address", "gstin", "logo_url"):
        if field in payload.model_fields_set:
            setattr(shop, field, getattr(payload, field))
    db.commit()
    db.refresh(shop)
    return shop
