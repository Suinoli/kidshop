"""Shop-level reusable image library (product photos and shared size charts).

Uploaded images are stored in the database and served from ``/api/v1/media``.
The same asset URL can be attached to many products, which is how a single
size chart image is reused across an entire category.
"""

from __future__ import annotations

import hashlib
import logging

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import ensure_shop_access, get_current_employee, require_permission
from app.models import Employee, MediaAsset
from app.schemas import MediaAssetOut
from app.services import media_storage

log = logging.getLogger(__name__)
router = APIRouter(prefix="/media", tags=["media"])

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
}
MEDIA_URL_PREFIX = "/api/v1/media"


def _asset_out(asset: MediaAsset) -> MediaAssetOut:
    return MediaAssetOut(
        id=asset.id,
        shop_id=asset.shop_id,
        url=f"{MEDIA_URL_PREFIX}/{asset.id}",
        filename=asset.filename or "",
        content_type=asset.content_type or "",
        size_bytes=asset.size_bytes or 0,
        alt=asset.alt or "",
    )


@router.get("", response_model=list[MediaAssetOut])
def list_media_assets(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    ensure_shop_access(employee, shop_id)
    rows = db.scalars(
        select(MediaAsset)
        .where(MediaAsset.shop_id == shop_id)
        .order_by(MediaAsset.created_at.desc(), MediaAsset.id.desc())
    )
    return [_asset_out(row) for row in rows]


@router.post("", response_model=MediaAssetOut, status_code=201)
async def upload_media_asset(
    file: UploadFile = File(...),
    alt: str = Form(""),
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("products.manage")),
):
    ensure_shop_access(employee, shop_id)
    content_type = (file.content_type or "").lower().split(";")[0].strip()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Upload a JPG, PNG, WebP or GIF image",
        )
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded image is empty")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 5 MB or smaller")

    digest = hashlib.sha256(data).hexdigest()
    existing = db.scalar(
        select(MediaAsset).where(
            MediaAsset.shop_id == shop_id,
            MediaAsset.sha256 == digest,
        )
    )
    if existing is not None:
        if alt.strip() and not existing.alt:
            existing.alt = alt.strip()[:255]
            db.commit()
            db.refresh(existing)
        return _asset_out(existing)

    filename = (file.filename or f"image.{ALLOWED_IMAGE_TYPES[content_type]}")[:255]
    storage_backend = "db"
    storage_key: str | None = None
    stored_data: bytes | None = data
    if media_storage.object_storage_enabled():
        extension = ALLOWED_IMAGE_TYPES[content_type]
        storage_key = f"shops/{shop_id}/media/{digest}.{extension}"
        try:
            media_storage.put_object(storage_key, data, content_type)
            storage_backend = "s3"
            stored_data = None
        except Exception:  # noqa: BLE001 - keep uploads working if bucket is down
            log.exception("media bucket upload failed; storing in database")

    asset = MediaAsset(
        shop_id=shop_id,
        filename=filename,
        content_type=content_type,
        size_bytes=len(data),
        sha256=digest,
        alt=alt.strip()[:255],
        storage_backend=storage_backend,
        storage_key=storage_key,
        data=stored_data,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return _asset_out(asset)


@router.get("/{asset_id}")
def get_media_asset(asset_id: int, db: Session = Depends(get_db)):
    """Public image bytes so product galleries work in ``<img>`` tags."""
    asset = db.get(MediaAsset, asset_id)
    if asset is None:
        raise HTTPException(status_code=404, detail="Image not found")
    data = asset.data
    if asset.storage_backend == "s3" and asset.storage_key:
        try:
            data = media_storage.get_object(asset.storage_key)
        except Exception as exc:  # noqa: BLE001 - surface a clear storage error
            log.exception("media bucket read failed for %s", asset.storage_key)
            raise HTTPException(
                status_code=502, detail="Image storage is temporarily unavailable"
            ) from exc
    if data is None:
        raise HTTPException(status_code=404, detail="Image data not found")
    return Response(
        content=data,
        media_type=asset.content_type or "application/octet-stream",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.delete("/{asset_id}", status_code=204)
def delete_media_asset(
    asset_id: int,
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_permission("products.manage")),
):
    ensure_shop_access(employee, shop_id)
    asset = db.get(MediaAsset, asset_id)
    if asset is None or asset.shop_id != shop_id:
        raise HTTPException(status_code=404, detail="Image not found")
    if asset.storage_backend == "s3" and asset.storage_key:
        try:
            media_storage.delete_object(asset.storage_key)
        except Exception:  # noqa: BLE001 - deleting DB row is still useful
            log.exception("media bucket delete failed for %s", asset.storage_key)
    db.delete(asset)
    db.commit()
