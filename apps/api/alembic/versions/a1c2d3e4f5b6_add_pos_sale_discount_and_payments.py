"""add pos sale discount type/value and split payments

Revision ID: a1c2d3e4f5b6
Revises: e49a649a6784
Create Date: 2025-01-01 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a1c2d3e4f5b6"
down_revision: str | None = "e49a649a6784"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "pos_sales",
        sa.Column(
            "discount_type",
            sa.String(length=16),
            nullable=False,
            server_default="fixed",
        ),
    )
    op.add_column(
        "pos_sales",
        sa.Column(
            "discount_value", sa.Numeric(12, 2), nullable=False, server_default="0"
        ),
    )
    op.add_column(
        "pos_sales",
        sa.Column("payments", sa.JSON(), nullable=False, server_default="[]"),
    )


def downgrade() -> None:
    op.drop_column("pos_sales", "payments")
    op.drop_column("pos_sales", "discount_value")
    op.drop_column("pos_sales", "discount_type")
