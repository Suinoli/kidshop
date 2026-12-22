"""shop profile fields for invoices (address, gstin, logo)

Revision ID: y5f6a7b8c9d0
Revises: x4e5f6a7b8c9
Create Date: 2026-12-22 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "y5f6a7b8c9d0"
down_revision: str | None = "x4e5f6a7b8c9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "shops",
        sa.Column("address", sa.String(length=500), nullable=False, server_default=""),
    )
    op.add_column(
        "shops",
        sa.Column("gstin", sa.String(length=20), nullable=False, server_default=""),
    )
    op.add_column("shops", sa.Column("logo_url", sa.String(length=1024), nullable=True))


def downgrade() -> None:
    op.drop_column("shops", "logo_url")
    op.drop_column("shops", "gstin")
    op.drop_column("shops", "address")
