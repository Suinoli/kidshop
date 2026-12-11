"""phase C: product kids attributes, images, channel listings, moderation

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2025-01-04 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d4e5f6a7b8c9"
down_revision: str | None = "c3d4e5f6a7b8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_NEW_PRODUCT_COLUMNS = [
    ("brand", sa.String(length=120), ""),
    ("color", sa.String(length=64), ""),
    ("age_range", sa.String(length=32), ""),
    ("size_system", sa.String(length=32), ""),
    ("fit", sa.String(length=64), ""),
    ("material", sa.String(length=120), ""),
    ("care", sa.String(length=255), ""),
    ("occasion", sa.String(length=64), ""),
    ("season", sa.String(length=32), ""),
    ("gender", sa.String(length=16), "unisex"),
    ("safety_info", sa.String(length=255), ""),
    ("moderation_state", sa.String(length=16), "approved"),
]


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    ]


def upgrade() -> None:
    for name, type_, default in _NEW_PRODUCT_COLUMNS:
        op.add_column(
            "products",
            sa.Column(name, type_, nullable=False, server_default=default),
        )
    op.create_index("ix_products_moderation_state", "products", ["moderation_state"])

    op.create_table(
        "product_images",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("products.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("url", sa.String(length=1024), nullable=False),
        sa.Column("alt", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.UniqueConstraint("product_id", "position", name="uq_product_image_position"),
    )
    op.create_index("ix_product_images_product_id", "product_images", ["product_id"])

    op.create_table(
        "channel_listings",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("products.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "channel", sa.String(length=32), nullable=False, server_default="kidone"
        ),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="draft"
        ),
        sa.Column("overrides", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error", sa.String(length=255), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint("product_id", "channel", name="uq_channel_listing"),
    )
    op.create_index(
        "ix_channel_listings_product_id", "channel_listings", ["product_id"]
    )

    op.create_table(
        "moderation_reviews",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("products.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("state", sa.String(length=16), nullable=False),
        sa.Column("reviewer_id", sa.Integer(), nullable=True),
        sa.Column("reason", sa.String(length=255), nullable=False, server_default=""),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_moderation_reviews_product_id", "moderation_reviews", ["product_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_moderation_reviews_product_id", table_name="moderation_reviews")
    op.drop_table("moderation_reviews")
    op.drop_index("ix_channel_listings_product_id", table_name="channel_listings")
    op.drop_table("channel_listings")
    op.drop_index("ix_product_images_product_id", table_name="product_images")
    op.drop_table("product_images")
    op.drop_index("ix_products_moderation_state", table_name="products")
    for name, _type, _default in reversed(_NEW_PRODUCT_COLUMNS):
        op.drop_column("products", name)
