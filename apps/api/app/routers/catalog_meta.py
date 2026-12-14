"""Seller-defined product categories and tags."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee
from app.models import Category, Employee, Tag
from app.schemas import CategoryIn, CategoryOut, TagIn, TagRecordOut

categories_router = APIRouter(prefix="/categories", tags=["categories"])
tags_router = APIRouter(prefix="/tags", tags=["tags"])


@categories_router.get("", response_model=list[CategoryOut])
def list_categories(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    return list(
        db.scalars(
            select(Category).where(Category.shop_id == shop_id).order_by(Category.name)
        )
    )


@categories_router.post("", response_model=CategoryOut, status_code=201)
def create_category(
    payload: CategoryIn,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    if "products.manage" not in (employee.permissions or []):
        raise HTTPException(
            status_code=403, detail="Missing permission: products.manage"
        )

    name = payload.name.strip()
    existing = db.scalar(
        select(Category).where(
            Category.shop_id == shop_id, func.lower(Category.name) == name.lower()
        )
    )
    if existing is not None:
        return existing
    category = Category(shop_id=shop_id, name=name)
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@tags_router.get("", response_model=list[TagRecordOut])
def list_tags(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    return list(
        db.scalars(select(Tag).where(Tag.shop_id == shop_id).order_by(Tag.name))
    )


@tags_router.post("", response_model=TagRecordOut, status_code=201)
def create_tag(
    payload: TagIn,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    if "products.manage" not in (employee.permissions or []):
        raise HTTPException(
            status_code=403, detail="Missing permission: products.manage"
        )

    name = payload.name.strip()
    existing = db.scalar(
        select(Tag).where(Tag.shop_id == shop_id, func.lower(Tag.name) == name.lower())
    )
    if existing is not None:
        return existing
    tag = Tag(shop_id=shop_id, name=name)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return tag
