"""Phase E5 tests: external channel framework behind feature flags."""

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.models import ChannelConnection, ChannelSyncLog, Employee, FeatureFlag
from app.routers import channels as channels_api
from app.routers import ops as ops_api
from app.routers import products as products_api
from app.schemas import (
    ChannelConnectionIn,
    FeatureFlagUpdateIn,
    ProductCreate,
    ProductImageInput,
    VariantInput,
)
from app.services import channels as svc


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


def _product(
    name: str = "Blue Tee",
    *,
    age_range: str = "2-3Y",
    with_image: bool = True,
) -> ProductCreate:
    return ProductCreate(
        name=name,
        category="Tops",
        brand="Acme",
        age_range=age_range,
        size_system="IN_KIDS" if age_range else "",
        safety_info="BIS certified",
        unit_price=499,
        variants=[
            VariantInput(
                size="2-3Y" if age_range else "One Size",
                sku=f"SKU-{name.replace(' ', '-')}",
                unit_price=499,
                stock=5,
            )
        ],
        images=(
            [ProductImageInput(url="https://img.example/1.jpg")] if with_image else []
        ),
    )


def _seed_flags(db, enabled: bool):
    keys = [
        svc.MASTER_FLAG,
        *(svc.channel_flag_key(ch) for ch in svc.EXTERNAL_CHANNELS),
    ]
    for key in keys:
        flag = db.scalar(select(FeatureFlag).where(FeatureFlag.key == key))
        if flag is None:
            db.add(FeatureFlag(key=key, description=key, enabled=enabled))
        else:
            flag.enabled = enabled
    db.commit()


def _connect(db, admin, channel: str = "amazon", account_ref: str = "ACC-1"):
    return channels_api.upsert_connection(
        channel,
        ChannelConnectionIn(account_ref=account_ref, auto_publish=True),
        db=db,
        employee=admin,
    )


def test_channels_disabled_by_default(db):
    admin = _admin()
    overview = channels_api.list_channels(db=db, employee=admin)
    assert [item.channel for item in overview] == list(svc.EXTERNAL_CHANNELS)
    assert all(item.enabled is False for item in overview)

    product = products_api.create_product(_product(), db=db, employee=admin)
    with pytest.raises(HTTPException) as exc:
        channels_api.publish_listing(product.id, "amazon", db=db, employee=admin)
    assert exc.value.status_code == 403
    assert "disabled" in exc.value.detail.lower()


def test_flag_toggle_via_ops(db):
    admin = _admin()
    _seed_flags(db, enabled=False)
    flag = ops_api.update_feature_flag(
        svc.MASTER_FLAG,
        FeatureFlagUpdateIn(enabled=True),
        db=db,
        employee=admin,
    )
    assert flag.enabled is True
    assert ops_api.list_feature_flags(db=db, employee=admin)


def test_connect_requires_flag(db):
    admin = _admin()
    _seed_flags(db, enabled=False)
    with pytest.raises(HTTPException) as exc:
        _connect(db, admin)
    assert exc.value.status_code == 403


def test_connect_publish_and_unpublish(db):
    admin = _admin()
    _seed_flags(db, enabled=True)

    connection = _connect(db, admin)
    assert connection.status == "connected"
    assert connection.account_ref == "ACC-1"

    overview = channels_api.list_channels(db=db, employee=admin)
    amazon = next(item for item in overview if item.channel == "amazon")
    assert amazon.enabled and amazon.connection is not None

    product = products_api.create_product(_product(), db=db, employee=admin)
    listing = channels_api.publish_listing(product.id, "amazon", db=db, employee=admin)
    assert listing.status == "published"
    assert listing.external_listing_id == f"AMAZON-s1-{product.id}"
    assert listing.published_at is not None

    listing_row = channels_api.list_listings(
        channel="amazon", status=None, db=db, employee=admin
    )
    assert [row.product_name for row in listing_row] == ["Blue Tee"]

    logs = channels_api.list_sync_logs(
        channel="amazon", limit=20, db=db, employee=admin
    )
    assert any(log.action == "publish" and log.status == "ok" for log in logs)

    draft = channels_api.unpublish_listing(product.id, "amazon", db=db, employee=admin)
    assert draft.status == "draft"
    assert draft.published_at is None


def test_publish_requires_connection(db):
    admin = _admin()
    _seed_flags(db, enabled=True)
    product = products_api.create_product(_product(), db=db, employee=admin)
    with pytest.raises(HTTPException) as exc:
        channels_api.publish_listing(product.id, "flipkart", db=db, employee=admin)
    assert exc.value.status_code == 409


def test_publish_validation_error_is_logged(db):
    admin = _admin()
    _seed_flags(db, enabled=True)
    _connect(db, admin)

    product = products_api.create_product(
        _product("Plain Item", age_range="", with_image=False),
        db=db,
        employee=admin,
    )
    listing = channels_api.publish_listing(product.id, "amazon", db=db, employee=admin)
    assert listing.status == "error"
    assert "age range or size" in (listing.error or "").lower()
    assert "image" in (listing.error or "").lower()

    logs = db.scalars(select(ChannelSyncLog)).all()
    assert any(log.status == "failed" and log.product_id == product.id for log in logs)


def test_health_reports_missing_account(db):
    admin = _admin()
    _seed_flags(db, enabled=True)
    _connect(db, admin, account_ref="")

    connection = channels_api.channel_health("amazon", db=db, employee=admin)
    assert connection.status == "error"
    assert "account reference" in (connection.last_error or "").lower()


def test_disconnect_and_resync(db):
    admin = _admin()
    _seed_flags(db, enabled=True)
    _connect(db, admin)

    connection = channels_api.disconnect_channel("amazon", db=db, employee=admin)
    assert connection.status == "disconnected"

    product = products_api.create_product(_product(), db=db, employee=admin)
    with pytest.raises(HTTPException) as exc:
        channels_api.resync_channel("amazon", db=db, employee=admin)
    assert exc.value.status_code == 409

    _connect(db, admin)
    result = channels_api.resync_channel("amazon", db=db, employee=admin)
    assert result.published == 1
    assert result.failed == 0

    conn = db.scalar(
        select(ChannelConnection).where(
            ChannelConnection.shop_id == "s1", ChannelConnection.channel == "amazon"
        )
    )
    assert conn is not None and conn.last_sync_at is not None
    assert product.id  # sanity
