from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import ensure_shop_access, require_permission
from app.models import (
    ChannelListing,
    PosSaleLine,
    Product,
    ProductImage,
    ProductVariant,
    Tag,
)
from app.schemas import (
    BulkDeleteIn,
    BulkDeleteOut,
    BulkTagIn,
    BulkTagOut,
    ProductCreate,
    ProductOut,
    ProductPage,
    ProductSummaryOut,
    ProductUpdate,
)
from app.services import inventory as inv
from app.services.audit import record_audit
from app.services.catalog import apply_moderation, duplicate_skus
from app.services.inventory import default_location_id

router = APIRouter(prefix="/products", tags=["products"])


def resolve_tags(db: Session, shop_id: str, names: list[str] | None):
    tags: list[Tag] = []
    for raw in names or []:
        name = raw.strip()
        if not name:
            continue
        tag = db.scalar(
            select(Tag).where(
                Tag.shop_id == shop_id, func.lower(Tag.name) == name.lower()
            )
        )
        if tag is None:
            tag = Tag(shop_id=shop_id, name=name)
            db.add(tag)
            db.flush()
        if tag not in tags:
            tags.append(tag)
    return tags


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
        term = f"%{q}%"
        search_conditions = [
            Product.name.ilike(term),
            Product.category.ilike(term),
            Product.variants.any(
                or_(
                    ProductVariant.sku.ilike(term),
                    ProductVariant.barcode.ilike(term),
                )
            ),
        ]
        if q.strip().isdigit():
            search_conditions.append(Product.id == int(q.strip()))
        conditions.append(or_(*search_conditions))
    if online_only:
        conditions.append(Product.is_online.is_(True))

    total = db.scalar(select(func.count()).select_from(Product).where(*conditions)) or 0
    stmt = (
        select(Product)
        .where(*conditions)
        .options(
            selectinload(Product.variants),
            selectinload(Product.images),
            selectinload(Product.tags),
        )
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
        .options(
            selectinload(Product.variants),
            selectinload(Product.images),
            selectinload(Product.tags),
        )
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
    code = barcode.strip()
    matches = [
        ProductVariant.barcode == code,
        ProductVariant.sku == code,
    ]
    if code.isdigit():
        matches.append(Product.id == int(code))
    product = db.scalar(
        select(Product)
        .join(ProductVariant, ProductVariant.product_id == Product.id)
        .where(
            Product.shop_id == shop_id,
            Product.is_not_for_sale.is_(False),
            or_(*matches),
        )
        .options(
            selectinload(Product.variants),
            selectinload(Product.images),
            selectinload(Product.tags),
        )
        .limit(1)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Barcode not found in this shop")
    return product


@router.post("/bulk-tag", response_model=BulkTagOut)
def bulk_tag_products(
    payload: BulkTagIn,
    db: Session = Depends(get_db),
    employee=Depends(require_permission("products.manage")),
):
    """Attach (or detach) a tag to many products in one call.

    ``apply_to_all`` targets every product in the shop matching the optional
    ``q`` filter, which is how a seller puts the whole catalogue on one tag.
    """
    shop_id = employee.shop_id
    tag = resolve_tags(db, shop_id, [payload.tag])[0]

    stmt = (
        select(Product)
        .where(Product.shop_id == shop_id, Product.is_not_for_sale.is_(False))
        .options(selectinload(Product.tags))
    )
    if payload.apply_to_all:
        if payload.q:
            stmt = stmt.where(
                or_(
                    Product.name.ilike(f"%{payload.q}%"),
                    Product.category.ilike(f"%{payload.q}%"),
                )
            )
    else:
        if not payload.product_ids:
            raise HTTPException(status_code=400, detail="Select at least one product")
        stmt = stmt.where(Product.id.in_(payload.product_ids))

    products = list(db.scalars(stmt))
    updated = 0
    for product in products:
        has_tag = any(existing.id == tag.id for existing in product.tags)
        if payload.remove:
            if has_tag:
                product.tags = [t for t in product.tags if t.id != tag.id]
                updated += 1
        elif not has_tag:
            product.tags.append(tag)
            updated += 1

    db.commit()
    return BulkTagOut(tag=tag.name, updated=updated, total=len(products))


@router.post("/bulk-delete", response_model=BulkDeleteOut)
def bulk_delete_products(
    payload: BulkDeleteIn,
    db: Session = Depends(get_db),
    employee=Depends(require_permission("products.manage")),
):
    """Remove selected products from the catalogue (past sales are preserved)."""
    wanted = list(dict.fromkeys(payload.product_ids))
    products = list(
        db.scalars(
            select(Product).where(
                Product.id.in_(wanted),
                Product.shop_id == employee.shop_id,
                Product.is_not_for_sale.is_(False),
            )
        )
    )
    for product in products:
        product.is_not_for_sale = True
    if products:
        record_audit(
            db,
            action="product.delete",
            entity_type="product",
            entity_id=",".join(str(product.id) for product in products),
            actor_id=employee.id,
            shop_id=employee.shop_id,
            after={"product_ids": [product.id for product in products]},
        )
    db.commit()
    return BulkDeleteOut(deleted=len(products), total=len(wanted))


@router.delete("/{product_id}", status_code=204)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    employee=Depends(require_permission("products.manage")),
):
    """Remove a product from the catalogue (past sales are preserved)."""
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    ensure_shop_access(employee, product.shop_id)
    product.is_not_for_sale = True
    record_audit(
        db,
        action="product.delete",
        entity_type="product",
        entity_id=str(product.id),
        actor_id=employee.id,
        shop_id=product.shop_id,
        after={"product_ids": [product.id]},
    )
    db.commit()
    return None


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.get(
        Product,
        product_id,
        options=[
            selectinload(Product.variants),
            selectinload(Product.images),
            selectinload(Product.tags),
        ],
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


@router.post("", response_model=ProductOut, status_code=201)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    employee=Depends(require_permission("products.manage")),
):
    shop_id = employee.shop_id
    if db.scalar(
        select(Product).where(Product.shop_id == shop_id, Product.name == payload.name)
    ):
        raise HTTPException(
            status_code=409, detail="A product with this name already exists"
        )

    dups = duplicate_skus(db, shop_id, [v.sku for v in payload.variants])
    if dups:
        raise HTTPException(
            status_code=409, detail=f"Duplicate SKU(s): {', '.join(sorted(set(dups)))}"
        )

    data = payload.model_dump(exclude={"variants", "images", "tags"})
    product = Product(shop_id=shop_id, **data)
    product.tags = resolve_tags(db, shop_id, payload.tags)
    for index, image in enumerate(payload.images):
        product.images.append(
            ProductImage(
                url=image.url,
                alt=image.alt,
                position=index,
                kind=image.kind,
            )
        )
    for variant in payload.variants:
        product.variants.append(
            ProductVariant(
                size=variant.size,
                sku=variant.sku,
                barcode=variant.barcode,
                unit_price=variant.unit_price,
                mrp=variant.mrp,
                purchase_price=variant.purchase_price,
                tax_percent=variant.tax_percent,
                stock=variant.stock,
                raw_qty=variant.stock,
            )
        )
    db.add(product)
    db.flush()
    flags = apply_moderation(db, product)
    db.add(ChannelListing(product_id=product.id, channel="kidone", status="draft"))
    record_audit(
        db,
        action="product.create",
        entity_type="product",
        entity_id=str(product.id),
        actor_id=employee.id,
        shop_id=shop_id,
        after={
            "name": product.name,
            "moderation": product.moderation_state,
            "flags": flags,
        },
    )
    db.commit()
    db.refresh(product)
    return product


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    employee=Depends(require_permission("products.manage")),
):
    product = db.get(
        Product,
        product_id,
        options=[selectinload(Product.variants), selectinload(Product.images)],
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    ensure_shop_access(employee, product.shop_id)

    updates = payload.model_dump(
        exclude_unset=True, exclude={"images", "variants", "tags"}
    )
    old_mrp = product.mrp
    for key, value in updates.items():
        setattr(product, key, value)

    # When only the product-level MRP is edited (inline edit), carry the change
    # to variants that were inheriting the old MRP, while preserving variants
    # with their own distinct MRP.
    if "mrp" in updates and payload.variants is None and product.mrp is not None:
        for variant in product.variants:
            if variant.mrp is None or variant.mrp == old_mrp:
                variant.mrp = product.mrp

    if payload.tags is not None:
        product.tags = resolve_tags(db, product.shop_id, payload.tags)
    if payload.images is not None:
        product.images.clear()
        # Flush the deletes before reusing positions 0..n so the
        # (product_id, position) unique constraint stays satisfied.
        db.flush()
        for index, image in enumerate(payload.images):
            product.images.append(
                ProductImage(
                    url=image.url,
                    alt=image.alt,
                    position=index,
                    kind=image.kind,
                )
            )

    if payload.variants is not None:
        location_id = default_location_id(db, product.shop_id)
        existing_by_id = {variant.id: variant for variant in product.variants}
        existing_by_size = {variant.size: variant for variant in product.variants}
        kept_ids: set[int] = set()

        for item in payload.variants:
            if item.id is not None:
                variant = existing_by_id.get(item.id)
            else:
                variant = existing_by_size.get(item.size)

            previous_stock: int | None = None
            if variant is None:
                variant = ProductVariant()
                product.variants.append(variant)
            else:
                kept_ids.add(variant.id)
                previous_stock = variant.stock

            variant.size = item.size
            variant.sku = item.sku
            variant.barcode = item.barcode
            variant.unit_price = item.unit_price
            variant.mrp = item.mrp
            variant.purchase_price = item.purchase_price
            variant.tax_percent = item.tax_percent
            variant.stock = item.stock
            variant.raw_qty = item.stock

            # Keep the inventory ledger (used by POS) in sync.
            if (
                previous_stock is not None
                and location_id is not None
                and previous_stock != item.stock
            ):
                inv.set_on_hand(
                    db,
                    variant.id,
                    location_id,
                    item.stock,
                    actor_id=employee.id,
                    reason="product edit",
                )

        # Remove variants the user deleted, unless they are referenced by an
        # existing sale (the FK must stay valid for historical invoices).
        for variant in product.variants:
            if variant.id is None or variant.id in kept_ids:
                continue
            referenced = db.scalar(
                select(PosSaleLine.id)
                .where(PosSaleLine.variant_id == variant.id)
                .limit(1)
            )
            if referenced is None:
                db.delete(variant)

    db.flush()
    flags = apply_moderation(db, product)
    record_audit(
        db,
        action="product.update",
        entity_type="product",
        entity_id=str(product.id),
        actor_id=employee.id,
        shop_id=product.shop_id,
        after={
            "fields": list(updates.keys()),
            "moderation": product.moderation_state,
            "flags": flags,
        },
    )
    db.commit()
    db.refresh(product)
    return product
