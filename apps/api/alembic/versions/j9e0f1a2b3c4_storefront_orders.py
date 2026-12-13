"""storefront guest orders, per-shop groups, lines and events

Revision ID: j9e0f1a2b3c4
Revises: i8d9e0f1a2b3
Create Date: 2026-12-12 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "j9e0f1a2b3c4"
down_revision: str | None = "i8d9e0f1a2b3"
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
    op.create_table(
        "store_orders",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("reference", sa.String(length=24), nullable=False, unique=True),
        sa.Column("customer_name", sa.String(length=255), nullable=False),
        sa.Column("phone", sa.String(length=20), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column(
            "address_line1", sa.String(length=255), nullable=False, server_default=""
        ),
        sa.Column("city", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("state", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("pincode", sa.String(length=20), nullable=False, server_default=""),
        sa.Column(
            "subtotal",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "delivery_fee",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "tax", sa.Numeric(precision=14, scale=2), nullable=False, server_default="0"
        ),
        sa.Column(
            "total",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "status", sa.String(length=24), nullable=False, server_default="created"
        ),
        sa.Column(
            "payment_status",
            sa.String(length=24),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("idempotency_key", sa.String(length=64), nullable=True, unique=True),
        *_timestamps(),
    )
    op.create_index("ix_store_orders_phone", "store_orders", ["phone"])
    op.create_index("ix_store_orders_status", "store_orders", ["status"])

    op.create_table(
        "store_seller_orders",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "order_id",
            sa.Integer(),
            sa.ForeignKey("store_orders.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "fulfilment",
            sa.String(length=16),
            nullable=False,
            server_default="delivery",
        ),
        sa.Column(
            "status", sa.String(length=24), nullable=False, server_default="created"
        ),
        sa.Column(
            "subtotal",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "delivery_fee",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "tax", sa.Numeric(precision=14, scale=2), nullable=False, server_default="0"
        ),
        sa.Column(
            "total",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
        *_timestamps(),
    )
    op.create_index(
        "ix_store_seller_orders_order_id", "store_seller_orders", ["order_id"]
    )
    op.create_index(
        "ix_store_seller_orders_shop_id", "store_seller_orders", ["shop_id"]
    )

    op.create_table(
        "store_order_lines",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "seller_order_id",
            sa.Integer(),
            sa.ForeignKey("store_seller_orders.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "product_id", sa.Integer(), sa.ForeignKey("products.id"), nullable=True
        ),
        sa.Column(
            "variant_id",
            sa.Integer(),
            sa.ForeignKey("product_variants.id"),
            nullable=True,
        ),
        sa.Column("product_name", sa.String(length=255), nullable=False),
        sa.Column(
            "size", sa.String(length=60), nullable=False, server_default="One Size"
        ),
        sa.Column("qty", sa.Integer(), nullable=False),
        sa.Column(
            "unit_price",
            sa.Numeric(precision=12, scale=2),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "line_total",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
    )
    op.create_index(
        "ix_store_order_lines_seller_order_id", "store_order_lines", ["seller_order_id"]
    )

    op.create_table(
        "store_order_events",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "order_id",
            sa.Integer(),
            sa.ForeignKey("store_orders.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event", sa.String(length=32), nullable=False),
        sa.Column("message", sa.String(length=255), nullable=False, server_default=""),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_store_order_events_order_id", "store_order_events", ["order_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_store_order_events_order_id", table_name="store_order_events")
    op.drop_table("store_order_events")
    op.drop_index(
        "ix_store_order_lines_seller_order_id", table_name="store_order_lines"
    )
    op.drop_table("store_order_lines")
    op.drop_index("ix_store_seller_orders_shop_id", table_name="store_seller_orders")
    op.drop_index("ix_store_seller_orders_order_id", table_name="store_seller_orders")
    op.drop_table("store_seller_orders")
    op.drop_index("ix_store_orders_status", table_name="store_orders")
    op.drop_index("ix_store_orders_phone", table_name="store_orders")
    op.drop_table("store_orders")
