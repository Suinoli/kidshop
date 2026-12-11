"""Catalog rules: SKU uniqueness, kids-fashion validation, moderation, channels.

Phase C (FR-CAT-*).
"""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import ChannelListing, Product, ProductVariant

SAFETY_REQUIRED = True


def existing_skus(
    db: Session, shop_id: str, exclude_product_id: int | None = None
) -> set[str]:
    stmt = (
        select(ProductVariant.sku)
        .join(Product, ProductVariant.product_id == Product.id)
        .where(Product.shop_id == shop_id, ProductVariant.sku.is_not(None))
    )
    if exclude_product_id is not None:
        stmt = stmt.where(Product.id != exclude_product_id)
    return {s for s in db.scalars(stmt) if s}


def duplicate_skus(
    db: Session,
    shop_id: str,
    skus: list[str | None],
    exclude_product_id: int | None = None,
) -> list[str]:
    """Return SKUs that collide with existing variants or repeat in the payload."""
    existing = existing_skus(db, shop_id, exclude_product_id)
    seen: set[str] = set()
    dups: list[str] = []
    for raw in skus:
        sku = (raw or "").strip()
        if not sku:
            continue
        if sku in existing or sku in seen:
            dups.append(sku)
        seen.add(sku)
    return dups


def moderation_flags(db: Session, product: Product) -> list[str]:
    """Heuristics that flag a listing for review (FR-CAT-5)."""
    flags: list[str] = []
    if SAFETY_REQUIRED and not (product.safety_info or "").strip():
        flags.append("Missing safety information")

    conditions = [
        Product.shop_id == product.shop_id,
        func.lower(Product.name) == product.name.strip().lower(),
    ]
    if (product.brand or "").strip():
        conditions.append(func.lower(Product.brand) == product.brand.strip().lower())
    if product.id is not None:
        conditions.append(Product.id != product.id)
    duplicates = db.scalar(select(func.count()).select_from(Product).where(*conditions))
    if duplicates:
        flags.append("Possible duplicate listing (same name/brand)")
    return flags


def apply_moderation(db: Session, product: Product) -> list[str]:
    """Set moderation_state from heuristics; keep manual rejections. Returns flags."""
    if product.moderation_state == "rejected":
        return moderation_flags(db, product)
    flags = moderation_flags(db, product)
    product.moderation_state = "pending" if flags else "approved"
    return flags


def _has_age_or_size(product: Product) -> bool:
    if (product.age_range or "").strip() or (product.size_system or "").strip():
        return True
    return any(
        (v.size or "").strip() and v.size not in ("One Size", "onesize")
        for v in product.variants
    )


def validate_for_publish(db: Session, product: Product) -> list[str]:
    """Errors that block publishing to a channel (FR-CAT-2/3)."""
    errors: list[str] = []
    if product.moderation_state != "approved":
        errors.append(
            f"Product is '{product.moderation_state}'; moderation approval required"
        )
    if not _has_age_or_size(product):
        errors.append("Add an age range or size before publishing")
    if not product.images:
        errors.append("Add at least one product image before publishing")
    return errors


def channel_view(product: Product, listing: ChannelListing) -> dict:
    """Canonical product fields merged with per-channel overrides (empty wins ignored)."""
    base: dict = {
        "title": product.name,
        "description": product.description,
        "price": float(product.unit_price),
        "images": [img.url for img in product.images],
    }
    for key, value in (listing.overrides or {}).items():
        if value not in (None, ""):
            base[key] = value
    return base
