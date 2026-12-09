"""Catalog management API (Phase C): per-channel listings, moderation, export.

Routes are namespaced under ``/api/v1/catalog`` and tenant-scoped to the
authenticated seller. Publishing validates kids-fashion completeness
(FR-CAT-2/3); moderation endpoints require ``settings.manage`` (FR-CAT-5).
"""

import csv
import io
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee, require_permission
from app.models import ChannelListing, Employee, ModerationReview, Product
from app.schemas import (
    ChannelListingIn,
    ChannelListingOut,
    ModerationActionIn,
    ProductOut,
)
from app.services.audit import record_audit
from app.services.catalog import validate_for_publish

router = APIRouter(prefix="/catalog", tags=["catalog"])

VALID_CHANNELS = {"kidone", "amazon", "flipkart", "myntra"}


def _get_product(db: Session, product_id: int, employee: Employee) -> Product:
    product = db.get(
        Product,
        product_id,
        options=[
            selectinload(Product.variants),
            selectinload(Product.images),
            selectinload(Product.channel_listings),
        ],
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    ensure_shop_access(employee, product.shop_id)
    return product


@router.get("/products/{product_id}/channels", response_model=list[ChannelListingOut])
def list_channels(
    product_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    product = _get_product(db, product_id, employee)
    return product.channel_listings


@router.put(
    "/products/{product_id}/channels/{channel}", response_model=ChannelListingOut
)
def upsert_channel(
    product_id: int,
    channel: str,
    payload: ChannelListingIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("products.manage")),
):
    if channel not in VALID_CHANNELS:
        raise HTTPException(status_code=422, detail=f"Unknown channel: {channel}")
    product = _get_product(db, product_id, employee)

    listing = db.scalar(
        select(ChannelListing).where(
            ChannelListing.product_id == product.id, ChannelListing.channel == channel
        )
    )
    if listing is None:
        listing = ChannelListing(product_id=product.id, channel=channel)
        db.add(listing)

    if payload.status is not None:
        listing.status = payload.status
    if payload.overrides:
        listing.overrides = payload.overrides

    if listing.status == "published":
        errors = validate_for_publish(db, product)
        if errors:
            raise HTTPException(status_code=422, detail={"errors": errors})
        listing.last_synced_at = datetime.now(timezone.utc)
        listing.error = None

    record_audit(
        db,
        action="catalog.channel.update",
        entity_type="product",
        entity_id=str(product.id),
        actor_id=employee.id,
        shop_id=product.shop_id,
        after={"channel": channel, "status": listing.status},
    )
    db.commit()
    db.refresh(listing)
    return listing


@router.get("/moderation/pending", response_model=list[ProductOut])
def pending_moderation(
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("settings.manage")),
):
    stmt = (
        select(Product)
        .where(
            Product.shop_id == employee.shop_id,
            Product.moderation_state == "pending",
        )
        .options(selectinload(Product.variants), selectinload(Product.images))
        .order_by(Product.name)
    )
    return list(db.scalars(stmt))


@router.post("/products/{product_id}/moderation", response_model=ProductOut)
def moderate_product(
    product_id: int,
    payload: ModerationActionIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("settings.manage")),
):
    product = _get_product(db, product_id, employee)
    product.moderation_state = (
        "approved" if payload.decision == "approve" else "rejected"
    )
    db.add(
        ModerationReview(
            product_id=product.id,
            state=product.moderation_state,
            reviewer_id=employee.id,
            reason=payload.reason,
        )
    )
    record_audit(
        db,
        action="catalog.moderation",
        entity_type="product",
        entity_id=str(product.id),
        actor_id=employee.id,
        shop_id=product.shop_id,
        after={"state": product.moderation_state, "reason": payload.reason},
    )
    db.commit()
    db.refresh(product)
    return product


@router.get("/export")
def export_products(
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    products = list(
        db.scalars(
            select(Product)
            .where(Product.shop_id == employee.shop_id)
            .options(selectinload(Product.variants))
            .order_by(Product.name)
        )
    )
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "product_id",
            "name",
            "category",
            "brand",
            "age_range",
            "size_system",
            "moderation_state",
            "sku",
            "size",
            "stock",
            "unit_price",
        ]
    )
    for product in products:
        variants = product.variants or [None]
        for variant in variants:
            writer.writerow(
                [
                    product.id,
                    product.name,
                    product.category,
                    product.brand,
                    product.age_range,
                    product.size_system,
                    product.moderation_state,
                    getattr(variant, "sku", "") or "",
                    getattr(variant, "size", "") or "",
                    getattr(variant, "stock", "") or "",
                    float(product.unit_price),
                ]
            )
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="catalog-export.csv"'},
    )
