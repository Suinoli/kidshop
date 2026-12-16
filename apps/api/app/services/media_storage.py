"""Object storage adapter for product images.

When ``S3_BUCKET`` and S3-compatible credentials are configured (for example a
Railway bucket) uploads go to object storage. Otherwise images stay in the
database, which keeps local development and preview environments self-contained.
"""

from __future__ import annotations

from functools import lru_cache

from app.config import settings


def object_storage_enabled() -> bool:
    return bool(
        settings.s3_bucket
        and settings.s3_endpoint_url
        and settings.s3_access_key_id
        and settings.s3_secret_access_key
    )


def _addressing_style() -> str:
    style = (settings.s3_url_style or "path").strip().lower()
    if style in {"path", "virtual"}:
        return style
    if style.startswith("virtual"):
        return "virtual"
    return "auto"


@lru_cache
def _client():
    try:
        import boto3
        from botocore.config import Config
    except ImportError as exc:  # pragma: no cover - depends on deployment extras
        raise RuntimeError("boto3 is required for S3-compatible media storage") from exc
    return boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url,
        region_name=settings.s3_region or None,
        aws_access_key_id=settings.s3_access_key_id,
        aws_secret_access_key=settings.s3_secret_access_key,
        config=Config(
            s3={"addressing_style": _addressing_style()},
            signature_version="s3v4",
        ),
    )


def put_object(key: str, data: bytes, content_type: str) -> None:
    _client().put_object(
        Bucket=settings.s3_bucket,
        Key=key,
        Body=data,
        ContentType=content_type,
    )


def get_object(key: str) -> bytes:
    response = _client().get_object(Bucket=settings.s3_bucket, Key=key)
    return response["Body"].read()


def delete_object(key: str) -> None:
    _client().delete_object(Bucket=settings.s3_bucket, Key=key)
