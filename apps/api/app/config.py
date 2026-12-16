from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    database_url: str = "postgresql+psycopg://shopkid:shopkid@localhost:5432/shopkid"
    jwt_secret: str = "change-me-in-production-use-at-least-32-bytes"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 720
    auto_create_tables: bool = True
    seed_demo: bool = True
    # Background loop that dispatches scheduled campaigns / reminder messages.
    scheduler_enabled: bool = True
    # Credits charged per platform lead purchased from the marketplace.
    platform_lead_price_credits: int = 10
    cors_origins: str = "http://localhost:4200,http://localhost:4300"
    # Optional regex to allow dynamic origins (e.g. Vercel preview URLs).
    cors_origin_regex: str = ""
    # Media uploads: use the database by default. When S3_BUCKET and the
    # S3-compatible credentials below are set (Railway bucket, AWS S3, R2, ...)
    # new uploads are stored in object storage instead.
    s3_bucket: str = ""
    s3_endpoint_url: str = ""
    s3_region: str = ""
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""
    s3_url_style: str = "path"

    @field_validator("database_url")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        """Accept plain Postgres URLs from managed providers (Neon, Render, ...).

        Providers hand out ``postgres://`` or ``postgresql://`` URLs, but the
        psycopg 3 SQLAlchemy dialect needs ``postgresql+psycopg://``.
        """
        if value.startswith("postgres://"):
            value = "postgresql://" + value[len("postgres://") :]
        if value.startswith("postgresql://"):
            value = "postgresql+psycopg://" + value[len("postgresql://") :]
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            origin.strip() for origin in self.cors_origins.split(",") if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
