"""pos invoice: back-date, notes, per-line discounts, custom items, editing

Revision ID: f5a6b7c8d9e1
Revises: e5f6a7b8c9d0
Create Date: 2026-12-11 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "f5a6b7c8d9e1"
down_revision: str | None = "e5f6a7b8c9d0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Order-level fields: business date (may be back-dated) + internal note.
    op.add_column("pos_sales", sa.Column("sale_date", sa.Date(), nullable=True))
    op.add_column(
        "pos_sales",
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
    )
    op.create_index("ix_pos_sales_sale_date", "pos_sales", ["sale_date"])

    # Line-level fields: custom items, per-product discounts, stock applied.
    op.alter_column("pos_sale_lines", "product_id", nullable=True)
    op.add_column(
        "pos_sale_lines",
        sa.Column(
            "discount_type",
            sa.String(length=16),
            nullable=False,
            server_default="fixed",
        ),
    )
    op.add_column(
        "pos_sale_lines",
        sa.Column(
            "discount_value",
            sa.Numeric(precision=12, scale=2),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column(
        "pos_sale_lines",
        sa.Column(
            "discount",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column(
        "pos_sale_lines",
        sa.Column("stock_qty", sa.Integer(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_column("pos_sale_lines", "stock_qty")
    op.drop_column("pos_sale_lines", "discount")
    op.drop_column("pos_sale_lines", "discount_value")
    op.drop_column("pos_sale_lines", "discount_type")
    op.alter_column("pos_sale_lines", "product_id", nullable=False)

    op.drop_index("ix_pos_sales_sale_date", table_name="pos_sales")
    op.drop_column("pos_sales", "note")
    op.drop_column("pos_sales", "sale_date")
