"""phase D: inventory ledger, stock levels, reservations

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2025-01-05 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e5f6a7b8c9d0"
down_revision: str | None = "d4e5f6a7b8c9"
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
        "seller_locations",
        sa.Column(
            "low_stock_threshold", sa.Integer(), nullable=False, server_default="3"
        ),
    )

    op.create_table(
        "stock_levels",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "variant_id",
            sa.Integer(),
            sa.ForeignKey("product_variants.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "location_id",
            sa.Integer(),
            sa.ForeignKey("seller_locations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("on_hand", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reserved", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("damaged", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("in_transit", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.UniqueConstraint(
            "variant_id", "location_id", name="uq_stock_variant_location"
        ),
    )
    op.create_index("ix_stock_levels_variant_id", "stock_levels", ["variant_id"])
    op.create_index("ix_stock_levels_location_id", "stock_levels", ["location_id"])

    op.create_table(
        "inventory_ledger",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "variant_id",
            sa.Integer(),
            sa.ForeignKey("product_variants.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "location_id",
            sa.Integer(),
            sa.ForeignKey("seller_locations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_type", sa.String(length=24), nullable=False),
        sa.Column("qty_delta", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reserved_delta", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("on_hand_after", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reserved_after", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("available_after", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reason", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("ref_type", sa.String(length=32), nullable=True),
        sa.Column("ref_id", sa.String(length=64), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_inventory_ledger_variant_id", "inventory_ledger", ["variant_id"]
    )
    op.create_index(
        "ix_inventory_ledger_location_id", "inventory_ledger", ["location_id"]
    )
    op.create_index(
        "ix_ledger_variant_location", "inventory_ledger", ["variant_id", "location_id"]
    )

    op.create_table(
        "reservations",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "variant_id",
            sa.Integer(),
            sa.ForeignKey("product_variants.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "location_id",
            sa.Integer(),
            sa.ForeignKey("seller_locations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("qty", sa.Integer(), nullable=False),
        sa.Column("origin", sa.String(length=8), nullable=False, server_default="web"),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="active"
        ),
        sa.Column("order_ref", sa.String(length=64), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
    )
    op.create_index("ix_reservations_variant_id", "reservations", ["variant_id"])
    op.create_index("ix_reservations_location_id", "reservations", ["location_id"])
    op.create_index("ix_reservations_status", "reservations", ["status"])


def downgrade() -> None:
    op.drop_index("ix_reservations_status", table_name="reservations")
    op.drop_index("ix_reservations_location_id", table_name="reservations")
    op.drop_index("ix_reservations_variant_id", table_name="reservations")
    op.drop_table("reservations")
    op.drop_index("ix_ledger_variant_location", table_name="inventory_ledger")
    op.drop_index("ix_inventory_ledger_location_id", table_name="inventory_ledger")
    op.drop_index("ix_inventory_ledger_variant_id", table_name="inventory_ledger")
    op.drop_table("inventory_ledger")
    op.drop_index("ix_stock_levels_location_id", table_name="stock_levels")
    op.drop_index("ix_stock_levels_variant_id", table_name="stock_levels")
    op.drop_table("stock_levels")
    op.drop_column("seller_locations", "low_stock_threshold")
