"""product categories, tags, and hide-out-of-stock setting

Revision ID: l2f3a4b5c6d7
Revises: k1e2f3a4b5c6
Create Date: 2026-12-13 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "l2f3a4b5c6d7"
down_revision: str | None = "k1e2f3a4b5c6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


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
    op.add_column(
        "pos_settings",
        sa.Column(
            "hide_out_of_stock_online",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )

    op.create_table(
        "product_categories",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=120), nullable=False),
        *_timestamps(),
        sa.UniqueConstraint("shop_id", "name", name="uq_category_shop_name"),
    )
    op.create_index("ix_product_categories_shop_id", "product_categories", ["shop_id"])

    op.create_table(
        "product_tags_meta",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=60), nullable=False),
        *_timestamps(),
        sa.UniqueConstraint("shop_id", "name", name="uq_tag_shop_name"),
    )
    op.create_index("ix_product_tags_meta_shop_id", "product_tags_meta", ["shop_id"])

    op.create_table(
        "product_tags",
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("products.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "tag_id",
            sa.Integer(),
            sa.ForeignKey("product_tags_meta.id", ondelete="CASCADE"),
            primary_key=True,
        ),
    )


def downgrade() -> None:
    op.drop_table("product_tags")
    op.drop_index("ix_product_tags_meta_shop_id", table_name="product_tags_meta")
    op.drop_table("product_tags_meta")
    op.drop_index("ix_product_categories_shop_id", table_name="product_categories")
    op.drop_table("product_categories")
    op.drop_column("pos_settings", "hide_out_of_stock_online")
