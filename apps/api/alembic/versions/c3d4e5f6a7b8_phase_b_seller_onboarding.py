"""phase B: seller profiles, payout profiles, onboarding tasks

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2025-01-03 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c3d4e5f6a7b8"
down_revision: str | None = "b2c3d4e5f6a7"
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
        "seller_profiles",
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("business_name", sa.String(length=160), nullable=False),
        sa.Column(
            "business_type",
            sa.String(length=32),
            nullable=False,
            server_default="store",
        ),
        sa.Column("contact_email", sa.String(length=255), nullable=False),
        sa.Column(
            "contact_phone", sa.String(length=32), nullable=False, server_default=""
        ),
        sa.Column("legal_entity_id", sa.String(length=64), nullable=True),
        sa.Column(
            "description", sa.String(length=500), nullable=False, server_default=""
        ),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="pending"
        ),
        sa.Column(
            "payout_status",
            sa.String(length=16),
            nullable=False,
            server_default="unverified",
        ),
        *_timestamps(),
    )

    op.create_table(
        "payout_profiles",
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "method", sa.String(length=16), nullable=False, server_default="bank"
        ),
        sa.Column(
            "account_name", sa.String(length=160), nullable=False, server_default=""
        ),
        sa.Column(
            "account_number_masked",
            sa.String(length=32),
            nullable=False,
            server_default="",
        ),
        sa.Column("ifsc", sa.String(length=16), nullable=False, server_default=""),
        sa.Column("upi_id", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("gstin", sa.String(length=20), nullable=False, server_default=""),
        sa.Column(
            "verification_status",
            sa.String(length=16),
            nullable=False,
            server_default="unverified",
        ),
        *_timestamps(),
    )

    op.create_table(
        "onboarding_tasks",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("key", sa.String(length=32), nullable=False),
        sa.Column("label", sa.String(length=120), nullable=False, server_default=""),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="pending"
        ),
        sa.Column("blocked_reason", sa.String(length=255), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.UniqueConstraint("shop_id", "key", name="uq_onboarding_shop_key"),
    )
    op.create_index("ix_onboarding_tasks_shop_id", "onboarding_tasks", ["shop_id"])


def downgrade() -> None:
    op.drop_index("ix_onboarding_tasks_shop_id", table_name="onboarding_tasks")
    op.drop_table("onboarding_tasks")
    op.drop_table("payout_profiles")
    op.drop_table("seller_profiles")
