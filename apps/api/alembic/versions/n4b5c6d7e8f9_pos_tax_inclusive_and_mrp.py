"""POS tax-inclusive setting and product/variant MRP

Revision ID: n4b5c6d7e8f9
Revises: m3a4b5c6d7e8
Create Date: 2026-12-14 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "n4b5c6d7e8f9"
down_revision: str | None = "m3a4b5c6d7e8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column("mrp", sa.Numeric(12, 2), nullable=True),
    )
    op.add_column(
        "product_variants",
        sa.Column("mrp", sa.Numeric(12, 2), nullable=True),
    )
    op.add_column(
        "pos_settings",
        sa.Column(
            "tax_inclusive",
            sa.Boolean(),
            nullable=False,
            server_default=sa.true(),
        ),
    )


def downgrade() -> None:
    op.drop_column("pos_settings", "tax_inclusive")
    op.drop_column("product_variants", "mrp")
    op.drop_column("products", "mrp")
