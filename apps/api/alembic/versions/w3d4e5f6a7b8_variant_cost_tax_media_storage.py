"""variant cost/tax overrides and media asset object-storage fields

Revision ID: w3d4e5f6a7b8
Revises: v2c3d4e5f6a7
Create Date: 2026-12-16 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "w3d4e5f6a7b8"
down_revision: str | None = "v2c3d4e5f6a7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "product_variants",
        sa.Column("purchase_price", sa.Numeric(12, 2), nullable=True),
    )
    op.add_column(
        "product_variants",
        sa.Column("tax_percent", sa.Numeric(6, 2), nullable=True),
    )

    op.add_column(
        "media_assets",
        sa.Column(
            "storage_backend",
            sa.String(length=16),
            nullable=False,
            server_default="db",
        ),
    )
    op.add_column(
        "media_assets",
        sa.Column("storage_key", sa.String(length=512), nullable=True),
    )
    op.alter_column(
        "media_assets", "data", existing_type=sa.LargeBinary(), nullable=True
    )


def downgrade() -> None:
    op.alter_column(
        "media_assets", "data", existing_type=sa.LargeBinary(), nullable=False
    )
    op.drop_column("media_assets", "storage_key")
    op.drop_column("media_assets", "storage_backend")
    op.drop_column("product_variants", "tax_percent")
    op.drop_column("product_variants", "purchase_price")
