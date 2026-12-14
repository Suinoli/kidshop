"""segments and marketing campaigns

Revision ID: q7e8f9a0b1c2
Revises: p6d7e8f9a0b1
Create Date: 2026-12-14 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "q7e8f9a0b1c2"
down_revision: str | None = "p6d7e8f9a0b1"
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
        "segments",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column(
            "description", sa.String(length=255), nullable=False, server_default=""
        ),
        sa.Column(
            "audience", sa.String(length=16), nullable=False, server_default="customers"
        ),
        sa.Column("filters", sa.JSON(), nullable=False, server_default="{}"),
        *_timestamps(),
        sa.UniqueConstraint("shop_id", "name", name="uq_segment_shop_name"),
    )
    op.create_index("ix_segments_shop_id", "segments", ["shop_id"])

    op.create_table(
        "campaigns",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column(
            "channel", sa.String(length=24), nullable=False, server_default="whatsapp"
        ),
        sa.Column(
            "segment_id",
            sa.Integer(),
            sa.ForeignKey("segments.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "audience", sa.String(length=16), nullable=False, server_default="customers"
        ),
        sa.Column("filters", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("message", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "offer_code", sa.String(length=40), nullable=False, server_default=""
        ),
        sa.Column(
            "status", sa.String(length=24), nullable=False, server_default="draft"
        ),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "created_by_employee_id",
            sa.Integer(),
            sa.ForeignKey("employees.id", ondelete="SET NULL"),
            nullable=True,
        ),
        *_timestamps(),
    )
    op.create_index("ix_campaigns_shop_id", "campaigns", ["shop_id"])
    op.create_index("ix_campaigns_shop_status", "campaigns", ["shop_id", "status"])

    op.create_table(
        "campaign_recipients",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "campaign_id",
            sa.Integer(),
            sa.ForeignKey("campaigns.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "customer_id",
            sa.Integer(),
            sa.ForeignKey("customers.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "lead_id",
            sa.Integer(),
            sa.ForeignKey("leads.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("name", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("phone", sa.String(length=24), nullable=False, server_default=""),
        sa.Column("email", sa.String(length=255), nullable=False, server_default=""),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="pending"
        ),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error", sa.String(length=255), nullable=True),
        *_timestamps(),
    )
    op.create_index(
        "ix_campaign_recipients_campaign_id", "campaign_recipients", ["campaign_id"]
    )
    op.create_index(
        "ix_campaign_recipients_campaign",
        "campaign_recipients",
        ["campaign_id", "status"],
    )


def downgrade() -> None:
    op.drop_index("ix_campaign_recipients_campaign", table_name="campaign_recipients")
    op.drop_index(
        "ix_campaign_recipients_campaign_id", table_name="campaign_recipients"
    )
    op.drop_table("campaign_recipients")
    op.drop_index("ix_campaigns_shop_status", table_name="campaigns")
    op.drop_index("ix_campaigns_shop_id", table_name="campaigns")
    op.drop_table("campaigns")
    op.drop_index("ix_segments_shop_id", table_name="segments")
    op.drop_table("segments")
