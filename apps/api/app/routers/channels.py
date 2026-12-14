"""External marketplace channels API (Phase E5, FR-EC-8, P1).

Tenant-scoped to the authenticated seller. Every route except reads is gated by
the ``external_channels`` + ``channel.<name>`` feature flags, so the integration
stays dark until partner API access is approved.
"""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee, require_permission
from app.models import (
    ChannelConnection,
    ChannelListing,
    ChannelSyncLog,
    Employee,
    Product,
)
from app.schemas import (
    ChannelConnectionIn,
    ChannelConnectionOut,
    ChannelListingAdminOut,
    ChannelOverviewOut,
    ChannelResyncOut,
    ChannelSyncLogOut,
)
from app.services import channels as svc
from app.services.audit import record_audit

router = APIRouter(prefix="/channels", tags=["channels"])

_manage_settings = require_permission("settings.manage")
_manage_products = require_permission("products.manage")


def _ensure_channel(channel: str) -> None:
    if channel not in svc.EXTERNAL_CHANNELS:
        raise HTTPException(status_code=422, detail=f"Unknown channel: {channel}")


def _ensure_enabled(db: Session, channel: str) -> None:
    if not svc.channel_available(db, channel):
        raise HTTPException(
            status_code=403,
            detail=(
                f"Channel '{channel}' is disabled. It requires partner API approval "
                f"and the '{svc.MASTER_FLAG}' feature flag."
            ),
        )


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


def _get_listing(db: Session, product: Product, channel: str) -> ChannelListing:
    listing = next(
        (item for item in product.channel_listings if item.channel == channel), None
    )
    if listing is None:
        listing = ChannelListing(product_id=product.id, channel=channel, status="draft")
        db.add(listing)
        product.channel_listings.append(listing)
    return listing


@router.get("", response_model=list[ChannelOverviewOut])
def list_channels(
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    overview: list[ChannelOverviewOut] = []
    for channel in svc.EXTERNAL_CHANNELS:
        connection = svc.get_connection(db, employee.shop_id, channel)
        overview.append(
            ChannelOverviewOut(
                channel=channel,
                label=svc.CHANNEL_LABELS[channel],
                enabled=svc.channel_available(db, channel),
                connection=(
                    ChannelConnectionOut.model_validate(connection)
                    if connection is not None
                    else None
                ),
            )
        )
    return overview


@router.put("/{channel}/connection", response_model=ChannelConnectionOut)
def upsert_connection(
    channel: str,
    payload: ChannelConnectionIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage_settings),
):
    _ensure_channel(channel)
    _ensure_enabled(db, channel)
    connection = svc.get_connection(db, employee.shop_id, channel)
    if connection is None:
        connection = ChannelConnection(shop_id=employee.shop_id, channel=channel)
        db.add(connection)
    connection.account_ref = payload.account_ref.strip()
    connection.auto_publish = payload.auto_publish
    connection.status = "connected"
    connection.last_error = None
    connection.last_sync_at = datetime.now(timezone.utc)
    svc.log_sync(
        db,
        shop_id=employee.shop_id,
        channel=channel,
        action="health",
        status="ok",
        message="Connection saved",
    )
    record_audit(
        db,
        action="channel.connect",
        entity_type="channel_connection",
        entity_id=f"{employee.shop_id}:{channel}",
        actor_id=employee.id,
        shop_id=employee.shop_id,
        after={"channel": channel, "auto_publish": connection.auto_publish},
    )
    db.commit()
    db.refresh(connection)
    return connection


@router.post("/{channel}/disconnect", response_model=ChannelConnectionOut)
def disconnect_channel(
    channel: str,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage_settings),
):
    _ensure_channel(channel)
    connection = svc.get_connection(db, employee.shop_id, channel)
    if connection is None:
        raise HTTPException(status_code=404, detail="Channel is not connected")
    connection.status = "disconnected"
    connection.last_error = None
    svc.log_sync(
        db,
        shop_id=employee.shop_id,
        channel=channel,
        action="health",
        status="ok",
        message="Disconnected",
    )
    record_audit(
        db,
        action="channel.disconnect",
        entity_type="channel_connection",
        entity_id=f"{employee.shop_id}:{channel}",
        actor_id=employee.id,
        shop_id=employee.shop_id,
        after={"channel": channel},
    )
    db.commit()
    db.refresh(connection)
    return connection


@router.post("/{channel}/health", response_model=ChannelConnectionOut)
def channel_health(
    channel: str,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage_settings),
):
    _ensure_channel(channel)
    connection = svc.get_connection(db, employee.shop_id, channel)
    if connection is None:
        raise HTTPException(status_code=404, detail="Channel is not connected")
    svc.check_health(db, connection)
    db.commit()
    db.refresh(connection)
    return connection


@router.get("/listings", response_model=list[ChannelListingAdminOut])
def list_listings(
    channel: str | None = None,
    status: str | None = None,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    stmt = (
        select(ChannelListing, Product)
        .join(Product, ChannelListing.product_id == Product.id)
        .where(
            Product.shop_id == employee.shop_id,
            ChannelListing.channel != "kidone",
        )
        .order_by(Product.name)
    )
    if channel:
        stmt = stmt.where(ChannelListing.channel == channel)
    if status:
        stmt = stmt.where(ChannelListing.status == status)
    return [
        ChannelListingAdminOut(
            product_id=product.id,
            product_name=product.name,
            channel=listing.channel,
            status=listing.status,
            external_listing_id=listing.external_listing_id,
            published_at=listing.published_at,
            last_synced_at=listing.last_synced_at,
            error=listing.error,
        )
        for listing, product in db.execute(stmt).all()
    ]


@router.get("/sync-logs", response_model=list[ChannelSyncLogOut])
def list_sync_logs(
    channel: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    stmt = select(ChannelSyncLog).where(ChannelSyncLog.shop_id == employee.shop_id)
    if channel:
        stmt = stmt.where(ChannelSyncLog.channel == channel)
    stmt = stmt.order_by(ChannelSyncLog.id.desc()).limit(limit)
    return list(db.scalars(stmt))


@router.post(
    "/listings/{product_id}/{channel}/publish", response_model=ChannelListingAdminOut
)
def publish_listing(
    product_id: int,
    channel: str,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage_products),
):
    _ensure_channel(channel)
    _ensure_enabled(db, channel)
    connection = svc.get_connection(db, employee.shop_id, channel)
    if connection is None or connection.status != "connected":
        raise HTTPException(
            status_code=409, detail="Connect the marketplace account before publishing"
        )

    product = _get_product(db, product_id, employee)
    listing = _get_listing(db, product, channel)
    svc.publish_listing(db, product, listing)
    record_audit(
        db,
        action="channel.publish",
        entity_type="product",
        entity_id=str(product.id),
        actor_id=employee.id,
        shop_id=product.shop_id,
        after={"channel": channel, "status": listing.status},
    )
    db.commit()
    db.refresh(listing)
    return ChannelListingAdminOut(
        product_id=product.id,
        product_name=product.name,
        channel=listing.channel,
        status=listing.status,
        external_listing_id=listing.external_listing_id,
        published_at=listing.published_at,
        last_synced_at=listing.last_synced_at,
        error=listing.error,
    )


@router.post(
    "/listings/{product_id}/{channel}/unpublish", response_model=ChannelListingAdminOut
)
def unpublish_listing(
    product_id: int,
    channel: str,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage_products),
):
    _ensure_channel(channel)
    _ensure_enabled(db, channel)
    product = _get_product(db, product_id, employee)
    listing = _get_listing(db, product, channel)
    svc.unpublish_listing(db, product, listing)
    db.commit()
    db.refresh(listing)
    return ChannelListingAdminOut(
        product_id=product.id,
        product_name=product.name,
        channel=listing.channel,
        status=listing.status,
        external_listing_id=listing.external_listing_id,
        published_at=listing.published_at,
        last_synced_at=listing.last_synced_at,
        error=listing.error,
    )


@router.post("/{channel}/resync", response_model=ChannelResyncOut)
def resync_channel(
    channel: str,
    db: Session = Depends(get_db),
    employee: Employee = Depends(_manage_products),
):
    """Re-publish every draft/error listing for this shop on one channel."""
    _ensure_channel(channel)
    _ensure_enabled(db, channel)
    connection = svc.get_connection(db, employee.shop_id, channel)
    if connection is None or connection.status != "connected":
        raise HTTPException(
            status_code=409, detail="Connect the marketplace account before syncing"
        )

    rows = db.execute(
        select(Product, ChannelListing)
        .outerjoin(
            ChannelListing,
            and_(
                ChannelListing.product_id == Product.id,
                ChannelListing.channel == channel,
            ),
        )
        .where(
            Product.shop_id == employee.shop_id,
            or_(
                ChannelListing.id.is_(None),
                ChannelListing.status.in_(("draft", "error")),
            ),
        )
        .options(
            selectinload(Product.variants),
            selectinload(Product.images),
            selectinload(Product.channel_listings),
        )
    ).all()

    published = failed = 0
    for product, existing in rows:
        listing = existing
        if listing is None:
            listing = ChannelListing(
                product_id=product.id, channel=channel, status="draft"
            )
            db.add(listing)
            product.channel_listings.append(listing)
        svc.publish_listing(db, product, listing)
        if listing.status == "published":
            published += 1
        else:
            failed += 1
    svc.log_sync(
        db,
        shop_id=employee.shop_id,
        channel=channel,
        action="resync",
        status="ok" if failed == 0 else "failed",
        message=f"Resync: {published} published, {failed} failed",
    )
    db.commit()
    return ChannelResyncOut(published=published, failed=failed)
