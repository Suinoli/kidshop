"""Phase C tests: create product, SKU/name uniqueness, publish validation,
moderation flow, channel overrides merge, export."""

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.models import ChannelListing, Employee
from app.routers import catalog as catalog_api
from app.routers import products as products_api
from app.schemas import (
    ChannelListingIn,
    ModerationActionIn,
    ProductCreate,
    ProductImageInput,
    VariantInput,
)
from app.services.catalog import channel_view, duplicate_skus


def _admin(shop_id: str = "s1") -> Employee:
    emp = Employee(
        shop_id=shop_id,
        name="Owner",
        email=f"owner@{shop_id}.test",
        role="store_admin",
        permissions=["products.manage", "settings.manage"],
    )
    emp.id = 1
    return emp


def _payload(**over):
    data = dict(
        name="Blue Tee",
        category="Tops",
        brand="Acme",
        age_range="2-3Y",
        size_system="IN_KIDS",
        safety_info="BIS certified",
        unit_price=499,
        variants=[VariantInput(size="2-3Y", sku="SKU-1", unit_price=499, stock=5)],
        images=[ProductImageInput(url="https://img.example/1.jpg")],
    )
    data.update(over)
    return ProductCreate(**data)


def test_create_product_and_publish(db):
    admin = _admin()
    product = products_api.create_product(_payload(), db=db, employee=admin)
    assert product.moderation_state == "approved"
    assert len(product.variants) == 1 and len(product.images) == 1

    listing = db.scalar(
        select(ChannelListing).where(ChannelListing.product_id == product.id)
    )
    assert listing is not None and listing.status == "draft"

    published = catalog_api.upsert_channel(
        product.id,
        "kidone",
        ChannelListingIn(status="published"),
        db=db,
        employee=admin,
    )
    assert published.status == "published"
    assert published.last_synced_at is not None


def test_publish_requires_age_or_size(db):
    admin = _admin()
    product = products_api.create_product(
        _payload(
            name="Plain Item",
            age_range="",
            size_system="",
            variants=[VariantInput(size="One Size", sku="SKU-PLAIN")],
        ),
        db=db,
        employee=admin,
    )
    with pytest.raises(HTTPException) as exc:
        catalog_api.upsert_channel(
            product.id,
            "kidone",
            ChannelListingIn(status="published"),
            db=db,
            employee=admin,
        )
    assert exc.value.status_code == 422
    assert any("age range or size" in e.lower() for e in exc.value.detail["errors"])


def test_duplicate_sku_and_name(db):
    admin = _admin()
    products_api.create_product(_payload(), db=db, employee=admin)

    # Duplicate SKU (different product name)
    with pytest.raises(HTTPException) as sku_exc:
        products_api.create_product(
            _payload(name="Red Tee", variants=[VariantInput(size="2-3Y", sku="SKU-1")]),
            db=db,
            employee=admin,
        )
    assert sku_exc.value.status_code == 409

    # Duplicate name
    with pytest.raises(HTTPException) as name_exc:
        products_api.create_product(
            _payload(variants=[VariantInput(size="3-4Y", sku="SKU-2")]),
            db=db,
            employee=admin,
        )
    assert name_exc.value.status_code == 409


def test_moderation_pending_when_missing_safety(db):
    admin = _admin()
    product = products_api.create_product(
        _payload(
            name="Unsafe Item",
            safety_info="",
            variants=[VariantInput(size="2-3Y", sku="SKU-U")],
        ),
        db=db,
        employee=admin,
    )
    assert product.moderation_state == "pending"

    pending = catalog_api.pending_moderation(db=db, employee=admin)
    assert any(p.id == product.id for p in pending)

    approved = catalog_api.moderate_product(
        product.id,
        ModerationActionIn(decision="approve", reason="checked"),
        db=db,
        employee=admin,
    )
    assert approved.moderation_state == "approved"


def test_channel_view_merges_overrides(db):
    admin = _admin()
    product = products_api.create_product(_payload(), db=db, employee=admin)
    listing = db.scalar(
        select(ChannelListing).where(ChannelListing.product_id == product.id)
    )
    listing.overrides = {"title": "Channel Title", "price": ""}
    view = channel_view(product, listing)
    assert view["title"] == "Channel Title"  # override wins
    assert view["price"] == 499  # empty override ignored -> canonical


def test_duplicate_skus_helper(db):
    admin = _admin()
    products_api.create_product(_payload(), db=db, employee=admin)
    dups = duplicate_skus(db, "s1", ["SKU-1", "SKU-1", "NEW"])
    assert "SKU-1" in dups


def test_export_returns_csv(db):
    admin = _admin()
    products_api.create_product(_payload(), db=db, employee=admin)
    response = catalog_api.export_products(db=db, employee=admin)
    assert response.media_type == "text/csv"
