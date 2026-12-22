"""employee POS screen-lock passcode

Revision ID: z6a7b8c9d0e1
Revises: y5f6a7b8c9d0
Create Date: 2026-12-22 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "z6a7b8c9d0e1"
down_revision: str | None = "y5f6a7b8c9d0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "employees",
        sa.Column("pos_passcode_hash", sa.String(length=255), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("employees", "pos_passcode_hash")
