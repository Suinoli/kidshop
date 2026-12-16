"""product image kinds and reusable media library

Revision ID: v2c3d4e5f6a7
Revises: u1c2d3e4f5a6
Create Date: 2026-12-16 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "v2c3d4e5f6a7"
down_revision: str | None = "u1c2d3e4f5a6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "product_images",
        sa.Column(
            "kind",
            sa.String(length=16),
            nullable=False,
            server_default="gallery",
        ),
    )
    op.create_table(
        "media_assets",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("shop_id", sa.String(length=20), nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=False, server_default=""),
        sa.Column(
            "content_type", sa.String(length=64), nullable=False, server_default=""
        ),
        sa.Column("size_bytes", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("sha256", sa.String(length=64), nullable=False, server_default=""),
        sa.Column("alt", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["shop_id"], ["shops.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_media_assets_shop_id", "media_assets", ["shop_id"])
    op.create_index("ix_media_assets_shop_sha", "media_assets", ["shop_id", "sha256"])


def downgrade() -> None:
    op.drop_index("ix_media_assets_shop_sha", table_name="media_assets")
    op.drop_index("ix_media_assets_shop_id", table_name="media_assets")
    op.drop_table("media_assets")
    op.drop_column("product_images", "kind")
