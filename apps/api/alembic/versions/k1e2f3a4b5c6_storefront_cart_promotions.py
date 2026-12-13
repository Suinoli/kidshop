"""storefront server cart and promotions

Revision ID: k1e2f3a4b5c6
Revises: j9e0f1a2b3c4
Create Date: 2026-12-12 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "k1e2f3a4b5c6"
down_revision: str | None = "j9e0f1a2b3c4"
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
        "store_orders",
        sa.Column(
            "discount",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column(
        "store_orders", sa.Column("promotion_code", sa.String(length=32), nullable=True)
    )
    op.add_column(
        "store_seller_orders",
        sa.Column(
            "discount",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
    )

    op.create_table(
        "store_carts",
        sa.Column("id", sa.String(length=36), primary_key=True),
        *_timestamps(),
    )

    op.create_table(
        "store_cart_items",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "cart_id",
            sa.String(length=36),
            sa.ForeignKey("store_carts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("products.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "size", sa.String(length=60), nullable=False, server_default="One Size"
        ),
        sa.Column("qty", sa.Integer(), nullable=False, server_default="1"),
        sa.UniqueConstraint("cart_id", "product_id", "size", name="uq_store_cart_line"),
    )
    op.create_index("ix_store_cart_items_cart_id", "store_cart_items", ["cart_id"])

    op.create_table(
        "promotions",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("code", sa.String(length=32), nullable=False, unique=True),
        sa.Column(
            "description", sa.String(length=255), nullable=False, server_default=""
        ),
        sa.Column(
            "discount_type",
            sa.String(length=16),
            nullable=False,
            server_default="percentage",
        ),
        sa.Column(
            "value",
            sa.Numeric(precision=12, scale=2),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "min_subtotal",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
        sa.Column("starts_at", sa.Date(), nullable=True),
        sa.Column("ends_at", sa.Date(), nullable=True),
        sa.Column("max_uses", sa.Integer(), nullable=True),
        sa.Column("used_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("priority", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="active"
        ),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=True,
        ),
        *_timestamps(),
    )
    op.create_index("ix_promotions_shop_id", "promotions", ["shop_id"])
    op.create_index("ix_promotions_status", "promotions", ["status"])


def downgrade() -> None:
    op.drop_index("ix_promotions_status", table_name="promotions")
    op.drop_index("ix_promotions_shop_id", table_name="promotions")
    op.drop_table("promotions")
    op.drop_index("ix_store_cart_items_cart_id", table_name="store_cart_items")
    op.drop_table("store_cart_items")
    op.drop_table("store_carts")
    op.drop_column("store_seller_orders", "discount")
    op.drop_column("store_orders", "promotion_code")
    op.drop_column("store_orders", "discount")
