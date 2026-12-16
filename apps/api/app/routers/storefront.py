"""Public storefront (E-commerce) read APIs — Phase E1.

No authentication. Only customer-facing fields are exposed and only
`is_online`, approved, sellable products are visible.
"""

from datetime import date
from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, joinedload, selectinload

from app.db import get_db
from app.deps import get_current_employee
from app.models import (
    Employee,
    PosSetting,
    Product,
    ProductVariant,
    Promotion,
    Shop,
    Tag,
    StoreCart,
    StoreCartItem,
    StoreOrder,
    StoreOrderEvent,
    StoreOrderLine,
    StoreSellerOrder,
    TagDiscount,
)
from app.schemas_storefront import (
    StoreCartGroupOut,
    StoreCartItemIn,
    StoreCartLineOut,
    StoreCartOut,
    StoreCartQtyIn,
    StoreCheckoutIn,
    StoreFacets,
    StoreHomeOut,
    StoreImageOut,
    StoreOrderEventOut,
    StoreOrderLineOut,
    StoreOrderOut,
    StoreOrderTransitionIn,
    StorePlaceIn,
    StoreProductDetail,
    StoreProductPage,
    StoreProductSummary,
    StoreQuoteGroupOut,
    StoreQuoteLineOut,
    StoreQuoteOut,
    StoreSellerOrderOut,
    StoreShopDetail,
    StoreShopOut,
    StoreVariantOut,
)
from app.services import inventory as inv
from app.services.inventory import default_location_id
from app.services.tag_discounts import compute_tag_discounts

MONEY = Decimal("0.01")
DELIVERY_FEE = Decimal("49.00")
TAX_RATE = Decimal("0.05")


def _money(value: object) -> Decimal:
    return Decimal(str(value)).quantize(MONEY)


router = APIRouter(prefix="/storefront", tags=["storefront"])


def _base_conditions(db: Session) -> list:
    conditions = [
        Product.is_online.is_(True),
        Product.is_not_for_sale.is_(False),
        Product.moderation_state == "approved",
        Product.status == "active",
    ]
    hidden_shop_ids = list(
        db.scalars(
            select(PosSetting.shop_id).where(
                PosSetting.hide_out_of_stock_online.is_(True)
            )
        )
    )
    if hidden_shop_ids:
        conditions.append(
            or_(
                Product.shop_id.notin_(hidden_shop_ids),
                Product.variants.any(ProductVariant.stock > 0),
            )
        )
    return conditions


def _gallery_image(product: Product) -> str | None:
    for image in product.images:
        if (image.kind or "gallery") != "size_chart":
            return image.url
    return None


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
        image=_gallery_image(product),
        sizes=sizes,
        tags=sorted(tag.name for tag in product.tags),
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
            StoreImageOut(
                url=image.url,
                alt=image.alt or "",
                kind=image.kind or "gallery",
            )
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
    tag: str = "",
    min_price: float | None = None,
    max_price: float | None = None,
    shop_id: str = "",
    in_stock: bool = False,
    sort: str = "recommended",
):
    conditions = _base_conditions(db)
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
    if tag:
        conditions.append(Product.tags.any(func.lower(Tag.name) == tag.lower()))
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
    tag: str = Query("", max_length=60),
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
        tag=tag,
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
        .where(Product.id == product_id, *_base_conditions(db))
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
                *_base_conditions(db),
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
    conditions = _base_conditions(db)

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
    conditions = _base_conditions(db)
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
            *_base_conditions(db),
            or_(Product.name.ilike(pattern), Product.brand.ilike(pattern)),
        )
        .distinct()
        .limit(8)
    )
    return list(rows)


# ------------------------- Checkout & orders (E2/E3/E4) -------------------------


def _resolve_promotion(
    db: Session, code: str | None, subtotal: Decimal
) -> Promotion | None:
    if not code:
        return None
    promo = db.scalar(
        select(Promotion).where(func.lower(Promotion.code) == code.strip().lower())
    )
    if promo is None or promo.status != "active":
        return None
    today = date.today()
    if promo.starts_at is not None and today < promo.starts_at:
        return None
    if promo.ends_at is not None and today > promo.ends_at:
        return None
    if subtotal < Decimal(promo.min_subtotal):
        return None
    if promo.max_uses is not None and promo.used_count >= promo.max_uses:
        return None
    return promo


def _quote_groups(db: Session, payload: StoreCheckoutIn):
    """Revalidate price/stock and group lines per shop."""
    grouped: dict[str, dict] = {}
    conflicts: list[str] = []

    for item in payload.items:
        product = db.scalar(
            select(Product)
            .where(Product.id == item.product_id)
            .options(
                selectinload(Product.variants),
                selectinload(Product.tags),
                joinedload(Product.shop),
            )
        )
        if (
            product is None
            or not product.is_online
            or product.is_not_for_sale
            or product.moderation_state != "approved"
        ):
            conflicts.append(f"Product #{item.product_id} is no longer available")
            continue

        variant = next(
            (variant for variant in product.variants if variant.size == item.size),
            None,
        )
        if variant is None and len(product.variants) == 1:
            variant = product.variants[0]
        if variant is None:
            conflicts.append(f"Size {item.size} not found for {product.name}")
            continue

        available = max(int(variant.stock), 0)
        if available < item.qty:
            conflicts.append(
                f"{product.name} ({variant.size}) only {available} available"
            )

        unit_price = (
            _money(variant.unit_price)
            if Decimal(variant.unit_price) > 0
            else _money(product.unit_price)
        )
        line_total = (unit_price * item.qty).quantize(MONEY)
        data = grouped.setdefault(product.shop_id, {"shop": product.shop, "lines": []})
        data["lines"].append(
            {
                "product_id": product.id,
                "variant_id": variant.id,
                "product_name": product.name,
                "size": variant.size,
                "qty": item.qty,
                "unit_price": unit_price,
                "line_total": line_total,
                "available": available,
                "conflict": available < item.qty,
                "tags": [tag.name for tag in product.tags],
            }
        )

    fulfilment_by_shop = {group.shop_id: group.fulfilment for group in payload.groups}
    groups: list[dict] = []
    for shop_id, data in grouped.items():
        subtotal = sum(
            (line["line_total"] for line in data["lines"]), Decimal("0")
        ).quantize(MONEY)
        method = fulfilment_by_shop.get(shop_id, "delivery")
        delivery_fee = DELIVERY_FEE if method == "delivery" else Decimal("0")
        groups.append(
            {
                "shop": data["shop"],
                "fulfilment": method,
                "lines": data["lines"],
                "subtotal": subtotal,
                "delivery_fee": delivery_fee,
                "discount": Decimal("0"),
                "tax": Decimal("0"),
                "total": Decimal("0"),
            }
        )

    # Auto-applied tag offers (no code required) per shop — applied first.
    rules_by_shop: dict[str, list] = {}
    for group in groups:
        shop_id = group["shop"].id
        if shop_id not in rules_by_shop:
            rules_by_shop[shop_id] = list(
                db.scalars(
                    select(TagDiscount)
                    .where(
                        TagDiscount.shop_id == shop_id,
                        TagDiscount.status == "active",
                    )
                    .options(selectinload(TagDiscount.tag))
                )
            )
        tag_discount, tag_offers = compute_tag_discounts(
            group["lines"], rules_by_shop[shop_id]
        )
        tag_discount = min(tag_discount, group["subtotal"])
        group["tag_discount"] = tag_discount
        group["tag_offers"] = tag_offers
        group["net_subtotal"] = (group["subtotal"] - tag_discount).quantize(MONEY)

    grand_subtotal = sum((group["net_subtotal"] for group in groups), Decimal("0"))
    promo = _resolve_promotion(db, payload.promo_code, grand_subtotal)
    group_promo: dict[int, Decimal] = {}
    if promo is not None:
        eligible = [
            group
            for group in groups
            if promo.shop_id is None or group["shop"].id == promo.shop_id
        ]
        eligible_subtotal = sum(
            (group["net_subtotal"] for group in eligible), Decimal("0")
        )
        if promo.discount_type == "percentage":
            promo_total = (
                eligible_subtotal * min(Decimal(promo.value), Decimal("100")) / 100
            ).quantize(MONEY)
        else:
            promo_total = min(Decimal(promo.value), eligible_subtotal).quantize(MONEY)
        remaining = promo_total
        for index, group in enumerate(eligible):
            if index == len(eligible) - 1:
                share = remaining
            elif eligible_subtotal:
                share = (
                    promo_total * group["net_subtotal"] / eligible_subtotal
                ).quantize(MONEY)
            else:
                share = Decimal("0")
            share = min(share, group["net_subtotal"])
            remaining -= share
            group_promo[id(group)] = share

    discount_total = Decimal("0")
    for group in groups:
        promo_share = group_promo.get(id(group), Decimal("0"))
        discount = (group["tag_discount"] + promo_share).quantize(MONEY)
        discount_total += discount
        tax = ((group["subtotal"] - discount) * TAX_RATE).quantize(MONEY)
        total = (group["subtotal"] - discount + group["delivery_fee"] + tax).quantize(
            MONEY
        )
        group["discount"] = discount
        group["tax"] = tax
        group["total"] = total

    return groups, conflicts, promo, discount_total.quantize(MONEY)


def _quote_out(
    groups: list[dict],
    conflicts: list[str],
    promo: Promotion | None,
    discount_total: Decimal,
) -> StoreQuoteOut:
    out_groups = []
    subtotal = delivery = tax = total = Decimal("0")
    for group in groups:
        subtotal += group["subtotal"]
        delivery += group["delivery_fee"]
        tax += group["tax"]
        total += group["total"]
        shop = group["shop"]
        out_groups.append(
            StoreQuoteGroupOut(
                shop=StoreShopOut(
                    id=shop.id,
                    name=shop.name,
                    area=shop.area,
                    distance_km=float(shop.distance_km),
                ),
                fulfilment=group["fulfilment"],
                lines=[StoreQuoteLineOut(**line) for line in group["lines"]],
                subtotal=float(group["subtotal"]),
                discount=float(group["discount"]),
                delivery_fee=float(group["delivery_fee"]),
                tax=float(group["tax"]),
                total=float(group["total"]),
            )
        )
    return StoreQuoteOut(
        groups=out_groups,
        subtotal=float(subtotal),
        discount=float(discount_total),
        delivery_fee=float(delivery),
        tax=float(tax),
        total=float(total),
        promotion_code=promo.code if promo else None,
        conflicts=conflicts,
    )


def _order_query():
    return (
        select(StoreOrder)
        .options(
            selectinload(StoreOrder.seller_orders).selectinload(StoreSellerOrder.lines),
            selectinload(StoreOrder.seller_orders).joinedload(StoreSellerOrder.shop),
            selectinload(StoreOrder.events),
        )
        .execution_options(populate_existing=True)
    )


def _order_out(order: StoreOrder) -> StoreOrderOut:
    groups = []
    for seller_order in order.seller_orders:
        shop = seller_order.shop
        groups.append(
            StoreSellerOrderOut(
                shop=StoreShopOut(
                    id=shop.id,
                    name=shop.name,
                    area=shop.area,
                    distance_km=float(shop.distance_km),
                ),
                fulfilment=seller_order.fulfilment,
                status=seller_order.status,
                subtotal=float(seller_order.subtotal),
                discount=float(seller_order.discount),
                delivery_fee=float(seller_order.delivery_fee),
                tax=float(seller_order.tax),
                total=float(seller_order.total),
                lines=[
                    StoreOrderLineOut(
                        product_id=line.product_id,
                        variant_id=line.variant_id,
                        product_name=line.product_name,
                        size=line.size,
                        qty=line.qty,
                        unit_price=float(line.unit_price),
                        line_total=float(line.line_total),
                    )
                    for line in seller_order.lines
                ],
            )
        )
    return StoreOrderOut(
        id=order.id,
        reference=order.reference,
        customer_name=order.customer_name,
        phone=order.phone,
        email=order.email,
        address_line1=order.address_line1,
        city=order.city,
        state=order.state,
        pincode=order.pincode,
        status=order.status,
        payment_status=order.payment_status,
        subtotal=float(order.subtotal),
        discount=float(order.discount),
        promotion_code=order.promotion_code,
        delivery_fee=float(order.delivery_fee),
        tax=float(order.tax),
        total=float(order.total),
        created_at=order.created_at,
        groups=groups,
        events=[
            StoreOrderEventOut(
                event=event.event,
                message=event.message,
                created_at=event.created_at,
            )
            for event in order.events
        ],
    )


@router.post("/checkout/quote", response_model=StoreQuoteOut)
def checkout_quote(payload: StoreCheckoutIn, db: Session = Depends(get_db)):
    groups, conflicts, promo, discount_total = _quote_groups(db, payload)
    return _quote_out(groups, conflicts, promo, discount_total)


@router.post("/checkout/place", response_model=StoreOrderOut, status_code=201)
def place_order(
    payload: StorePlaceIn,
    idempotency_key: str | None = Header(None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
):
    if not idempotency_key:
        raise HTTPException(
            status_code=400, detail="Idempotency-Key header is required"
        )

    existing = db.scalar(
        _order_query().where(StoreOrder.idempotency_key == idempotency_key)
    )
    if existing is not None:
        return _order_out(existing)

    groups, conflicts, promo, discount_total = _quote_groups(db, payload)
    if conflicts or not groups:
        raise HTTPException(
            status_code=409,
            detail="Stock or price changed: " + "; ".join(conflicts or ["empty cart"]),
        )

    subtotal = sum((group["subtotal"] for group in groups), Decimal("0"))
    delivery_fee = sum((group["delivery_fee"] for group in groups), Decimal("0"))
    tax = sum((group["tax"] for group in groups), Decimal("0"))
    total = sum((group["total"] for group in groups), Decimal("0"))

    order = StoreOrder(
        reference="PENDING",
        customer_name=payload.customer.name.strip(),
        phone=payload.customer.phone.strip(),
        email=payload.customer.email,
        address_line1=payload.customer.address_line1.strip(),
        city=payload.customer.city.strip(),
        state=payload.customer.state.strip(),
        pincode=payload.customer.pincode.strip(),
        subtotal=subtotal,
        discount=discount_total,
        delivery_fee=delivery_fee,
        tax=tax,
        total=total,
        promotion_code=promo.code if promo else None,
        status="created",
        payment_status="pending",
        idempotency_key=idempotency_key,
    )
    db.add(order)
    db.flush()
    order.reference = f"ORD-{1000 + order.id}"
    db.add(
        StoreOrderEvent(
            order_id=order.id,
            event="order.created",
            message="Order placed. Payment pending (sandbox).",
        )
    )

    try:
        for group in groups:
            shop = group["shop"]
            seller_order = StoreSellerOrder(
                order_id=order.id,
                shop_id=shop.id,
                fulfilment=group["fulfilment"],
                status="created",
                subtotal=group["subtotal"],
                discount=group["discount"],
                delivery_fee=group["delivery_fee"],
                tax=group["tax"],
                total=group["total"],
            )
            db.add(seller_order)
            db.flush()

            location_id = default_location_id(db, shop.id)
            for line in group["lines"]:
                db.add(
                    StoreOrderLine(
                        seller_order_id=seller_order.id,
                        product_id=line["product_id"],
                        variant_id=line["variant_id"],
                        product_name=line["product_name"],
                        size=line["size"],
                        qty=line["qty"],
                        unit_price=line["unit_price"],
                        line_total=line["line_total"],
                    )
                )
                if line["variant_id"] is None:
                    continue
                if location_id is not None:
                    inv.ensure_stock(db, line["variant_id"], location_id)
                    inv.consume_sale(
                        db,
                        line["variant_id"],
                        location_id,
                        line["qty"],
                        ref_id=order.reference,
                    )
                else:
                    result = db.execute(
                        update(ProductVariant)
                        .where(
                            ProductVariant.id == line["variant_id"],
                            ProductVariant.stock >= line["qty"],
                        )
                        .values(stock=ProductVariant.stock - line["qty"])
                    )
                    if result.rowcount != 1:
                        raise HTTPException(
                            status_code=409,
                            detail=f"Stock changed for {line['product_name']}",
                        )
    except HTTPException:
        db.rollback()
        raise
    except inv.StockError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    if promo is not None:
        promo.used_count = (promo.used_count or 0) + 1

    db.commit()
    saved = db.scalar(_order_query().where(StoreOrder.id == order.id))
    return _order_out(saved)


ORDER_TRANSITIONS: dict[str, set[str]] = {
    "created": {"paid", "cancelled"},
    "paid": {"reserved", "cancelled"},
    "reserved": {"picked", "cancelled"},
    "picked": {"shipped"},
    "shipped": {"delivered"},
    "delivered": {"returned"},
    "returned": {"refunded"},
}


@router.post("/orders/{reference}/transition", response_model=StoreOrderOut)
def transition_order(
    reference: str,
    payload: StoreOrderTransitionIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    """Seller/admin order state transition (E4). Invalid moves are rejected."""
    order = db.scalar(_order_query().where(StoreOrder.reference == reference))
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if not any(
        seller_order.shop_id == employee.shop_id for seller_order in order.seller_orders
    ):
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    if not {"orders.manage", "reports.view"}.intersection(employee.permissions or []):
        raise HTTPException(
            status_code=403, detail="Missing permission to manage orders"
        )

    if payload.status not in ORDER_TRANSITIONS.get(order.status, set()):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot move order from {order.status} to {payload.status}",
        )

    if payload.status == "cancelled":
        try:
            for seller_order in order.seller_orders:
                location_id = default_location_id(db, seller_order.shop_id)
                for line in seller_order.lines:
                    if line.variant_id is None:
                        continue
                    if location_id is not None:
                        inv.receive(
                            db,
                            line.variant_id,
                            location_id,
                            line.qty,
                            reason=f"cancel {order.reference}",
                        )
                    else:
                        db.execute(
                            update(ProductVariant)
                            .where(ProductVariant.id == line.variant_id)
                            .values(stock=ProductVariant.stock + line.qty)
                        )
        except inv.StockError as exc:
            db.rollback()
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    order.status = payload.status
    if payload.status == "paid":
        order.payment_status = "paid"
    elif payload.status == "refunded":
        order.payment_status = "refunded"
    elif payload.status == "cancelled":
        order.payment_status = "cancelled"
    for seller_order in order.seller_orders:
        seller_order.status = payload.status
    db.add(
        StoreOrderEvent(
            order_id=order.id,
            event=f"order.{payload.status}",
            message=f"Order moved to {payload.status}.",
        )
    )
    db.commit()
    saved = db.scalar(_order_query().where(StoreOrder.id == order.id))
    return _order_out(saved)


# ------------------------------- Server cart -------------------------------


def _cart_out(db: Session, cart: StoreCart) -> StoreCartOut:
    items = list(
        db.scalars(
            select(StoreCartItem)
            .where(StoreCartItem.cart_id == cart.id)
            .order_by(StoreCartItem.id)
        )
    )
    grouped: dict[str, dict] = {}
    for item in items:
        product = db.scalar(
            select(Product)
            .where(Product.id == item.product_id)
            .options(
                selectinload(Product.variants),
                selectinload(Product.images),
                joinedload(Product.shop),
            )
        )
        if product is None:
            continue
        variant = next(
            (variant for variant in product.variants if variant.size == item.size),
            None,
        )
        if variant is None and len(product.variants) == 1:
            variant = product.variants[0]
        available = max(int(variant.stock), 0) if variant else 0
        unit_price = (
            _money(variant.unit_price)
            if variant is not None and Decimal(variant.unit_price) > 0
            else _money(product.unit_price)
        )
        line_total = (unit_price * item.qty).quantize(MONEY)
        data = grouped.setdefault(
            product.shop_id,
            {"shop": product.shop, "lines": [], "subtotal": Decimal("0")},
        )
        data["subtotal"] += line_total
        data["lines"].append(
            {
                "item_id": item.id,
                "product_id": product.id,
                "variant_id": variant.id if variant else None,
                "product_name": product.name,
                "image": _gallery_image(product),
                "size": item.size,
                "qty": item.qty,
                "unit_price": unit_price,
                "line_total": line_total,
                "available": available,
                "conflict": available < item.qty,
            }
        )

    groups = []
    subtotal = Decimal("0")
    count = 0
    for data in grouped.values():
        shop = data["shop"]
        subtotal += data["subtotal"]
        count += sum(line["qty"] for line in data["lines"])
        groups.append(
            StoreCartGroupOut(
                shop=StoreShopOut(
                    id=shop.id,
                    name=shop.name,
                    area=shop.area,
                    distance_km=float(shop.distance_km),
                ),
                lines=[StoreCartLineOut(**line) for line in data["lines"]],
                subtotal=float(data["subtotal"]),
            )
        )
    return StoreCartOut(
        id=cart.id,
        groups=groups,
        subtotal=float(subtotal),
        count=count,
    )


def _get_cart(db: Session, cart_id: str) -> StoreCart:
    cart = db.get(StoreCart, cart_id)
    if cart is None:
        raise HTTPException(status_code=404, detail="Cart not found")
    return cart


@router.post("/cart", response_model=StoreCartOut, status_code=201)
def create_cart(db: Session = Depends(get_db)):
    cart = StoreCart(id=str(uuid4()))
    db.add(cart)
    db.commit()
    db.refresh(cart)
    return _cart_out(db, cart)


@router.get("/cart/{cart_id}", response_model=StoreCartOut)
def get_cart(cart_id: str, db: Session = Depends(get_db)):
    return _cart_out(db, _get_cart(db, cart_id))


@router.post("/cart/{cart_id}/items", response_model=StoreCartOut)
def add_cart_item(
    cart_id: str,
    payload: StoreCartItemIn,
    db: Session = Depends(get_db),
):
    cart = _get_cart(db, cart_id)
    product = db.scalar(
        select(Product)
        .where(Product.id == payload.product_id)
        .options(selectinload(Product.variants))
    )
    if (
        product is None
        or not product.is_online
        or product.is_not_for_sale
        or product.moderation_state != "approved"
    ):
        raise HTTPException(status_code=400, detail="Product is not available")

    variant = next(
        (variant for variant in product.variants if variant.size == payload.size),
        None,
    )
    if variant is None and len(product.variants) == 1:
        variant = product.variants[0]
    if variant is None:
        raise HTTPException(status_code=400, detail="Size not found for product")

    existing = db.scalar(
        select(StoreCartItem).where(
            StoreCartItem.cart_id == cart.id,
            StoreCartItem.product_id == product.id,
            StoreCartItem.size == variant.size,
        )
    )
    if existing is None:
        db.add(
            StoreCartItem(
                cart_id=cart.id,
                product_id=product.id,
                size=variant.size,
                qty=payload.qty,
            )
        )
    else:
        existing.qty += payload.qty
    db.commit()
    return _cart_out(db, cart)


@router.patch("/cart/{cart_id}/items/{item_id}", response_model=StoreCartOut)
def update_cart_item(
    cart_id: str,
    item_id: int,
    payload: StoreCartQtyIn,
    db: Session = Depends(get_db),
):
    cart = _get_cart(db, cart_id)
    item = db.get(StoreCartItem, item_id)
    if item is None or item.cart_id != cart.id:
        raise HTTPException(status_code=404, detail="Cart item not found")
    if payload.qty <= 0:
        db.delete(item)
    else:
        item.qty = payload.qty
    db.commit()
    return _cart_out(db, cart)


@router.delete("/cart/{cart_id}/items/{item_id}", response_model=StoreCartOut)
def remove_cart_item(cart_id: str, item_id: int, db: Session = Depends(get_db)):
    cart = _get_cart(db, cart_id)
    item = db.get(StoreCartItem, item_id)
    if item is not None and item.cart_id == cart.id:
        db.delete(item)
        db.commit()
    return _cart_out(db, cart)


@router.delete("/cart/{cart_id}", response_model=StoreCartOut)
def clear_cart(cart_id: str, db: Session = Depends(get_db)):
    cart = _get_cart(db, cart_id)
    for item in list(cart.items):
        db.delete(item)
    db.commit()
    return _cart_out(db, cart)


@router.get("/orders", response_model=list[StoreOrderOut])
def list_orders(
    phone: str = Query(..., min_length=6, max_length=20),
    db: Session = Depends(get_db),
):
    orders = db.scalars(
        _order_query()
        .where(StoreOrder.phone == phone.strip())
        .order_by(StoreOrder.id.desc())
    )
    return [_order_out(order) for order in orders]


@router.get("/orders/{reference}", response_model=StoreOrderOut)
def get_order(
    reference: str,
    phone: str = Query(..., min_length=6, max_length=20),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        _order_query().where(
            StoreOrder.reference == reference, StoreOrder.phone == phone.strip()
        )
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return _order_out(order)


@router.post("/orders/{reference}/cancel", response_model=StoreOrderOut)
def cancel_order(
    reference: str,
    phone: str = Query(..., min_length=6, max_length=20),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        _order_query().where(
            StoreOrder.reference == reference, StoreOrder.phone == phone.strip()
        )
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status != "created":
        raise HTTPException(
            status_code=400, detail="Only newly created orders can be cancelled"
        )

    try:
        for seller_order in order.seller_orders:
            location_id = default_location_id(db, seller_order.shop_id)
            for line in seller_order.lines:
                if line.variant_id is None:
                    continue
                if location_id is not None:
                    inv.receive(
                        db,
                        line.variant_id,
                        location_id,
                        line.qty,
                        reason=f"cancel {order.reference}",
                    )
                else:
                    db.execute(
                        update(ProductVariant)
                        .where(ProductVariant.id == line.variant_id)
                        .values(stock=ProductVariant.stock + line.qty)
                    )
            seller_order.status = "cancelled"
        order.status = "cancelled"
        order.payment_status = "cancelled"
        db.add(
            StoreOrderEvent(
                order_id=order.id,
                event="order.cancelled",
                message="Order cancelled and stock released.",
            )
        )
    except inv.StockError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    db.commit()
    saved = db.scalar(_order_query().where(StoreOrder.id == order.id))
    return _order_out(saved)
