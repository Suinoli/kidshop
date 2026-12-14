"""External marketplace channel integration (Phase E5, FR-EC-8, P1).

The framework is deliberately adapter-less for now: no Amazon/Flipkart/Myntra
API call is made until partner access is approved. Publishing therefore records
a deterministic external listing reference and a sync log entry, while the
feature flags keep every endpoint dark by default.
"""

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    ChannelConnection,
    ChannelListing,
    ChannelSyncLog,
    FeatureFlag,
    Product,
)
from app.services.catalog import validate_for_publish

EXTERNAL_CHANNELS = ("amazon", "flipkart", "myntra")

CHANNEL_LABELS = {
    "amazon": "Amazon",
    "flipkart": "Flipkart",
    "myntra": "Myntra",
}

# Master switch plus one flag per marketplace (seeded disabled).
MASTER_FLAG = "external_channels"


def channel_flag_key(channel: str) -> str:
    return f"channel.{channel}"


def flag_enabled(db: Session, key: str) -> bool:
    flag = db.scalar(select(FeatureFlag).where(FeatureFlag.key == key))
    return bool(flag and flag.enabled)


def channel_available(db: Session, channel: str) -> bool:
    """A channel is usable only when the master + per-channel flags are on."""
    if channel not in EXTERNAL_CHANNELS:
        return False
    return flag_enabled(db, MASTER_FLAG) and flag_enabled(db, channel_flag_key(channel))


def get_connection(db: Session, shop_id: str, channel: str) -> ChannelConnection | None:
    return db.scalar(
        select(ChannelConnection).where(
            ChannelConnection.shop_id == shop_id,
            ChannelConnection.channel == channel,
        )
    )


def log_sync(
    db: Session,
    *,
    shop_id: str,
    channel: str,
    action: str,
    status: str = "ok",
    message: str = "",
    product_id: int | None = None,
) -> ChannelSyncLog:
    entry = ChannelSyncLog(
        shop_id=shop_id,
        channel=channel,
        action=action,
        status=status,
        message=message[:255],
        product_id=product_id,
    )
    db.add(entry)
    return entry


def external_listing_id(channel: str, product: Product) -> str:
    return f"{channel.upper()}-{product.shop_id}-{product.id}"


def publish_listing(
    db: Session, product: Product, listing: ChannelListing
) -> ChannelListing:
    """Publish (or re-sync) a listing to an external channel.

    Validation mirrors the Kidone publish gate. Adapter failures are not
    possible yet — once partner APIs exist, this is the single place to call
    them and to translate errors into ``status='error'``.
    """
    now = datetime.now(timezone.utc)
    errors = validate_for_publish(db, product)
    if errors:
        listing.status = "error"
        listing.error = "; ".join(errors)[:255]
        log_sync(
            db,
            shop_id=product.shop_id,
            channel=listing.channel,
            action="publish",
            status="failed",
            message=listing.error,
            product_id=product.id,
        )
        return listing

    listing.status = "published"
    listing.error = None
    listing.external_listing_id = listing.external_listing_id or external_listing_id(
        listing.channel, product
    )
    listing.published_at = now
    listing.last_synced_at = now
    log_sync(
        db,
        shop_id=product.shop_id,
        channel=listing.channel,
        action="publish",
        status="ok",
        message=f"Published {listing.external_listing_id}",
        product_id=product.id,
    )
    connection = get_connection(db, product.shop_id, listing.channel)
    if connection is not None:
        connection.last_sync_at = now
    return listing


def unpublish_listing(
    db: Session, product: Product, listing: ChannelListing
) -> ChannelListing:
    listing.status = "draft"
    listing.error = None
    listing.published_at = None
    log_sync(
        db,
        shop_id=product.shop_id,
        channel=listing.channel,
        action="unpublish",
        status="ok",
        message="Listing returned to draft",
        product_id=product.id,
    )
    return listing


def check_health(db: Session, connection: ChannelConnection) -> ChannelConnection:
    """Simulated connectivity check until partner APIs are approved."""
    now = datetime.now(timezone.utc)
    if not channel_available(db, connection.channel):
        connection.status = "error"
        connection.last_error = "Channel feature flag is disabled"
    elif not (connection.account_ref or "").strip():
        connection.status = "error"
        connection.last_error = "Missing marketplace account reference"
    else:
        connection.status = "connected"
        connection.last_error = None
        connection.last_sync_at = now
    log_sync(
        db,
        shop_id=connection.shop_id,
        channel=connection.channel,
        action="health",
        status="ok" if connection.status == "connected" else "failed",
        message=connection.last_error or "Connection healthy",
    )
    return connection
