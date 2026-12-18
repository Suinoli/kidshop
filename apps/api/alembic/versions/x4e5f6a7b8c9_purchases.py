"""vendor purchases table

Revision ID: x4e5f6a7b8c9
Revises: w3d4e5f6a7b8
Create Date: 2026-12-17 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "x4e5f6a7b8c9"
down_revision: str | None = "w3d4e5f6a7b8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "purchases",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("reference", sa.String(length=24), nullable=False, unique=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("vendor_name", sa.String(length=160), nullable=False),
        sa.Column("vendor_phone", sa.String(length=24), nullable=True),
        sa.Column(
            "category", sa.String(length=24), nullable=False, server_default="store"
        ),
        sa.Column(
            "description", sa.String(length=255), nullable=False, server_default=""
        ),
        sa.Column(
            "bill_number", sa.String(length=64), nullable=False, server_default=""
        ),
        sa.Column("amount", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="draft"
        ),
        sa.Column("purchase_date", sa.Date(), nullable=True),
        sa.Column(
            "payment_method", sa.String(length=24), nullable=False, server_default=""
        ),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "created_by_employee_id",
            sa.Integer(),
            sa.ForeignKey("employees.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_purchases_shop_date", "purchases", ["shop_id", "purchase_date"])
    op.create_index("ix_purchases_shop_status", "purchases", ["shop_id", "status"])
    op.create_index("ix_purchases_shop_category", "purchases", ["shop_id", "category"])


def downgrade() -> None:
    op.drop_index("ix_purchases_shop_category", table_name="purchases")
    op.drop_index("ix_purchases_shop_status", table_name="purchases")
    op.drop_index("ix_purchases_shop_date", table_name="purchases")
    op.drop_table("purchases")
