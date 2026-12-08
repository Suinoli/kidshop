from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.models import Product, ProductVariant
from app.schemas import ProductOut, ProductPage, ProductSummaryOut

router = APIRouter(prefix="/products", tags=["products"])


@router.get("", response_model=ProductPage)
def list_products(
    shop_id: str = Query("s1"),
    q: str = Query("", max_length=120),
    online_only: bool = False,
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = [Product.shop_id == shop_id, Product.is_not_for_sale.is_(False)]
    if q:
        conditions.append(
            or_(Product.name.ilike(f"%{q}%"), Product.category.ilike(f"%{q}%"))
        )
    if online_only:
        conditions.append(Product.is_online.is_(True))

    total = db.scalar(select(func.count()).select_from(Product).where(*conditions)) or 0
    stmt = (
        select(Product)
        .where(*conditions)
        .options(selectinload(Product.variants))
        .order_by(Product.name)
        .limit(limit)
        .offset(offset)
    )
    return ProductPage(
        items=list(db.scalars(stmt)),
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.get("/summary", response_model=ProductSummaryOut)
def product_summary(shop_id: str = Query("s1"), db: Session = Depends(get_db)):
    products = (
        db.scalar(
            select(func.count())
            .select_from(Product)
            .where(
                Product.shop_id == shop_id,
                Product.is_not_for_sale.is_(False),
            )
        )
        or 0
    )
    units, value = db.execute(
        select(
            func.coalesce(func.sum(ProductVariant.stock), 0),
            func.coalesce(func.sum(ProductVariant.stock * Product.unit_price), 0),
        )
        .join(Product, ProductVariant.product_id == Product.id)
        .where(
            Product.shop_id == shop_id,
            Product.is_not_for_sale.is_(False),
        )
    ).one()
    return ProductSummaryOut(
        products=int(products),
        units=int(units),
        inventory_value=float(value),
    )


@router.get("/cross-store", response_model=list[ProductOut])
def cross_store_products(
    q: str = Query("", max_length=120),
    exclude_shop_id: str = Query("s1"),
    limit: int = Query(100, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """Products available at OTHER shops, for cross-store availability lookup."""
    stmt = (
        select(Product)
        .where(
            Product.shop_id != exclude_shop_id,
            Product.is_not_for_sale.is_(False),
        )
        .options(selectinload(Product.variants))
        .order_by(Product.name)
        .limit(limit)
    )
    if q:
        stmt = stmt.where(
            or_(Product.name.ilike(f"%{q}%"), Product.category.ilike(f"%{q}%"))
        )
    return list(db.scalars(stmt))


@router.get("/barcode/{barcode}", response_model=ProductOut)
def get_product_by_barcode(
    barcode: str,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product)
        .join(ProductVariant, ProductVariant.product_id == Product.id)
        .where(
            Product.shop_id == shop_id,
            Product.is_not_for_sale.is_(False),
            ProductVariant.barcode == barcode,
        )
        .options(selectinload(Product.variants))
        .limit(1)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Barcode not found in this shop")
    return product


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.get(Product, product_id, options=[selectinload(Product.variants)])
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return product
