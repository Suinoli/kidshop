"""Public storefront (E-commerce) read APIs — Phase E1.

No authentication. Only customer-facing fields are exposed and only
`is_online`, approved, sellable products are visible.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.db import get_db
from app.models import Product, ProductVariant, Shop
from app.schemas_storefront import (
    StoreFacets,
    StoreHomeOut,
    StoreImageOut,
    StoreProductDetail,
    StoreProductPage,
    StoreProductSummary,
    StoreShopDetail,
    StoreShopOut,
    StoreVariantOut,
)

router = APIRouter(prefix="/storefront", tags=["storefront"])


def _base_conditions() -> list:
    return [
        Product.is_online.is_(True),
        Product.is_not_for_sale.is_(False),
        Product.moderation_state == "approved",
    ]


def _summary(product: Product) -> StoreProductSummary:
    sizes = sorted({variant.size for variant in product.variants if variant.size})
    return StoreProductSummary(
        id=product.id,
        name=product.name,
        category=product.category or "",
        brand=product.brand or "",
        color=product.color or "",
        occasion=product.occasion or "",
        age_range=product.age_range or "",
        gender=product.gender or "unisex",
        price=float(product.unit_price),
        price_with_tax=float(product.price_with_tax),
        discount_percent=float(product.discount_percent),
        image=product.images[0].url if product.images else None,
        sizes=sizes,
        in_stock=any(variant.stock > 0 for variant in product.variants),
        shop=StoreShopOut(
            id=product.shop.id,
            name=product.shop.name,
            area=product.shop.area,
            distance_km=float(product.shop.distance_km),
        ),
    )


def _detail(product: Product, related: list[Product]) -> StoreProductDetail:
    summary = _summary(product)
    return StoreProductDetail(
        **summary.model_dump(),
        description=product.description or "",
        material=product.material or "",
        care=product.care or "",
        fit=product.fit or "",
        season=product.season or "",
        size_system=product.size_system or "",
        safety_info=product.safety_info or "",
        variants=[
            StoreVariantOut(
                id=variant.id,
                size=variant.size,
                sku=variant.sku,
                price=float(variant.unit_price or product.unit_price),
                available=max(variant.stock, 0),
                in_stock=variant.stock > 0,
            )
            for variant in product.variants
        ],
        images=[
            StoreImageOut(url=image.url, alt=image.alt or "")
            for image in product.images
        ],
        related=[_summary(item) for item in related],
    )


def _query_products(
    db: Session,
    *,
    q: str = "",
    category: str = "",
    brand: str = "",
    color: str = "",
    occasion: str = "",
    age_range: str = "",
    gender: str = "",
    size: str = "",
    min_price: float | None = None,
    max_price: float | None = None,
    shop_id: str = "",
    in_stock: bool = False,
    sort: str = "recommended",
):
    conditions = _base_conditions()
    if q:
        pattern = f"%{q}%"
        conditions.append(
            or_(
                Product.name.ilike(pattern),
                Product.brand.ilike(pattern),
                Product.category.ilike(pattern),
                Product.color.ilike(pattern),
            )
        )
    if category:
        conditions.append(Product.category == category)
    if brand:
        conditions.append(Product.brand == brand)
    if color:
        conditions.append(Product.color == color)
    if occasion:
        conditions.append(Product.occasion == occasion)
    if age_range:
        conditions.append(Product.age_range == age_range)
    if gender:
        conditions.append(Product.gender == gender)
    if shop_id:
        conditions.append(Product.shop_id == shop_id)
    if size:
        conditions.append(Product.variants.any(ProductVariant.size == size))
    if in_stock:
        conditions.append(Product.variants.any(ProductVariant.stock > 0))
    if min_price is not None:
        conditions.append(Product.unit_price >= min_price)
    if max_price is not None:
        conditions.append(Product.unit_price <= max_price)

    order = {
        "price_asc": Product.unit_price.asc(),
        "price_desc": Product.unit_price.desc(),
        "newest": Product.id.desc(),
        "name": Product.name.asc(),
        "recommended": Product.name.asc(),
    }.get(sort, Product.name.asc())
    return conditions, order


@router.get("/products", response_model=StoreProductPage)
def list_products(
    q: str = Query("", max_length=120),
    category: str = Query("", max_length=120),
    brand: str = Query("", max_length=120),
    color: str = Query("", max_length=64),
    occasion: str = Query("", max_length=64),
    age_range: str = Query("", max_length=32),
    gender: str = Query("", max_length=16),
    size: str = Query("", max_length=60),
    min_price: float | None = Query(None, ge=0),
    max_price: float | None = Query(None, ge=0),
    shop_id: str = Query("", max_length=20),
    in_stock: bool = Query(False),
    sort: str = Query("recommended", max_length=24),
    limit: int = Query(24, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions, order = _query_products(
        db,
        q=q,
        category=category,
        brand=brand,
        color=color,
        occasion=occasion,
        age_range=age_range,
        gender=gender,
        size=size,
        min_price=min_price,
        max_price=max_price,
        shop_id=shop_id,
        in_stock=in_stock,
        sort=sort,
    )
    total = db.scalar(select(func.count()).select_from(Product).where(*conditions)) or 0
    products = list(
        db.scalars(
            select(Product)
            .where(*conditions)
            .options(
                selectinload(Product.variants),
                selectinload(Product.images),
                joinedload(Product.shop),
            )
            .order_by(order)
            .limit(limit)
            .offset(offset)
        )
    )
    return StoreProductPage(
        items=[_summary(product) for product in products],
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.get("/products/{product_id}", response_model=StoreProductDetail)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.scalar(
        select(Product)
        .where(Product.id == product_id, *_base_conditions())
        .options(
            selectinload(Product.variants),
            selectinload(Product.images),
            joinedload(Product.shop),
        )
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    related = list(
        db.scalars(
            select(Product)
            .where(
                Product.id != product.id,
                Product.category == product.category,
                *_base_conditions(),
            )
            .options(
                selectinload(Product.variants),
                selectinload(Product.images),
                joinedload(Product.shop),
            )
            .order_by(Product.name)
            .limit(4)
        )
    )
    return _detail(product, related)


@router.get("/facets", response_model=StoreFacets)
def facets(db: Session = Depends(get_db)):
    conditions = _base_conditions()

    def _distinct(column) -> list[str]:
        values = db.scalars(
            select(column)
            .where(*conditions, column.is_not(None), column != "")
            .distinct()
        )
        return sorted(value for value in values if value)

    size_values = db.scalars(
        select(ProductVariant.size)
        .join(Product, ProductVariant.product_id == Product.id)
        .where(*conditions)
        .distinct()
    )
    price_min, price_max = db.execute(
        select(
            func.coalesce(func.min(Product.unit_price), 0),
            func.coalesce(func.max(Product.unit_price), 0),
        ).where(*conditions)
    ).one()
    return StoreFacets(
        categories=_distinct(Product.category),
        brands=_distinct(Product.brand),
        colors=_distinct(Product.color),
        occasions=_distinct(Product.occasion),
        age_ranges=_distinct(Product.age_range),
        sizes=sorted({value for value in size_values if value}),
        price_min=float(price_min),
        price_max=float(price_max),
    )


@router.get("/shops", response_model=list[StoreShopOut])
def list_shops(db: Session = Depends(get_db)):
    shops = db.scalars(select(Shop).order_by(Shop.distance_km, Shop.name))
    return [
        StoreShopOut(
            id=shop.id,
            name=shop.name,
            area=shop.area,
            distance_km=float(shop.distance_km),
        )
        for shop in shops
    ]


@router.get("/shops/{shop_id}", response_model=StoreShopDetail)
def get_shop(shop_id: str, db: Session = Depends(get_db)):
    shop = db.get(Shop, shop_id)
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    conditions, order = _query_products(db, shop_id=shop_id, sort="recommended")
    products = list(
        db.scalars(
            select(Product)
            .where(*conditions)
            .options(
                selectinload(Product.variants),
                selectinload(Product.images),
                joinedload(Product.shop),
            )
            .order_by(order)
            .limit(48)
        )
    )
    return StoreShopDetail(
        id=shop.id,
        name=shop.name,
        area=shop.area,
        distance_km=float(shop.distance_km),
        products=[_summary(product) for product in products],
    )


@router.get("/home", response_model=StoreHomeOut)
def home(db: Session = Depends(get_db)):
    conditions = _base_conditions()
    options = (
        selectinload(Product.variants),
        selectinload(Product.images),
        joinedload(Product.shop),
    )
    featured = list(
        db.scalars(
            select(Product)
            .where(*conditions)
            .options(*options)
            .order_by(Product.name)
            .limit(8)
        )
    )
    new_arrivals = list(
        db.scalars(
            select(Product)
            .where(*conditions)
            .options(*options)
            .order_by(Product.id.desc())
            .limit(8)
        )
    )
    categories = sorted(
        value
        for value in db.scalars(select(Product.category).where(*conditions).distinct())
        if value
    )
    shops = list(db.scalars(select(Shop).order_by(Shop.distance_km).limit(8)))
    return StoreHomeOut(
        featured=[_summary(product) for product in featured],
        new_arrivals=[_summary(product) for product in new_arrivals],
        categories=categories,
        shops=[
            StoreShopOut(
                id=shop.id,
                name=shop.name,
                area=shop.area,
                distance_km=float(shop.distance_km),
            )
            for shop in shops
        ],
    )


@router.get("/search/suggest", response_model=list[str])
def search_suggest(q: str = Query("", max_length=120), db: Session = Depends(get_db)):
    term = q.strip()
    if len(term) < 2:
        return []
    pattern = f"%{term}%"
    rows = db.scalars(
        select(Product.name)
        .where(
            *_base_conditions(),
            or_(Product.name.ilike(pattern), Product.brand.ilike(pattern)),
        )
        .distinct()
        .limit(8)
    )
    return list(rows)
