"""marketing hub: connections, settings, google reviews, rebuy radar

Revision ID: s9a0b1c2d3e4
Revises: r8f9a0b1c2d3
Create Date: 2026-12-15 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "s9a0b1c2d3e4"
down_revision: str | None = "r8f9a0b1c2d3"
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
        "marketing_connections",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("channel", sa.String(length=16), nullable=False),
        sa.Column("provider", sa.String(length=24), nullable=False, server_default=""),
        sa.Column(
            "status",
            sa.String(length=16),
            nullable=False,
            server_default="disconnected",
        ),
        sa.Column(
            "account_ref", sa.String(length=160), nullable=False, server_default=""
        ),
        sa.Column(
            "phone_number", sa.String(length=24), nullable=False, server_default=""
        ),
        sa.Column("config", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("last_tested_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.String(length=255), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint("shop_id", "channel", name="uq_marketing_connection"),
    )
    op.create_index(
        "ix_marketing_connections_shop_id", "marketing_connections", ["shop_id"]
    )

    op.create_table(
        "marketing_settings",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "google_review_link",
            sa.String(length=500),
            nullable=False,
            server_default="",
        ),
        sa.Column(
            "google_message_template", sa.Text(), nullable=False, server_default=""
        ),
        sa.Column(
            "google_default_channel",
            sa.String(length=16),
            nullable=False,
            server_default="whatsapp",
        ),
        sa.Column(
            "rebuy_recurrence_days", sa.Integer(), nullable=False, server_default="365"
        ),
        sa.Column(
            "rebuy_first_lead_days", sa.Integer(), nullable=False, server_default="25"
        ),
        sa.Column(
            "rebuy_second_lead_days", sa.Integer(), nullable=False, server_default="14"
        ),
        sa.Column(
            "rebuy_default_channel",
            sa.String(length=16),
            nullable=False,
            server_default="whatsapp",
        ),
        sa.Column(
            "rebuy_message_template", sa.Text(), nullable=False, server_default=""
        ),
        *_timestamps(),
        sa.UniqueConstraint("shop_id", name="uq_marketing_setting_shop"),
    )
    op.create_index("ix_marketing_settings_shop_id", "marketing_settings", ["shop_id"])

    op.create_table(
        "rebuy_reminders",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "customer_id",
            sa.Integer(),
            sa.ForeignKey("customers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("products.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("product_key", sa.String(length=160), nullable=False),
        sa.Column(
            "product_name", sa.String(length=255), nullable=False, server_default=""
        ),
        sa.Column(
            "customer_name", sa.String(length=255), nullable=False, server_default=""
        ),
        sa.Column("phone", sa.String(length=24), nullable=False, server_default=""),
        sa.Column("last_purchase_date", sa.Date(), nullable=False),
        sa.Column("predicted_date", sa.Date(), nullable=False),
        sa.Column("stage", sa.String(length=8), nullable=False),
        sa.Column(
            "channel", sa.String(length=16), nullable=False, server_default="whatsapp"
        ),
        sa.Column("message", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="scheduled"
        ),
        sa.Column("scheduled_for", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("provider_message_id", sa.String(length=120), nullable=True),
        sa.Column("error", sa.String(length=255), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint(
            "shop_id",
            "customer_id",
            "product_key",
            "predicted_date",
            "stage",
            name="uq_rebuy_reminder",
        ),
    )
    op.create_index("ix_rebuy_reminders_shop_id", "rebuy_reminders", ["shop_id"])
    op.create_index(
        "ix_rebuy_reminders_customer_id", "rebuy_reminders", ["customer_id"]
    )
    op.create_index(
        "ix_rebuy_reminders_status", "rebuy_reminders", ["shop_id", "status"]
    )

    op.add_column(
        "campaign_recipients",
        sa.Column("provider_message_id", sa.String(length=120), nullable=True),
    )

    op.add_column(
        "pos_sales",
        sa.Column(
            "google_review_status",
            sa.String(length=16),
            nullable=False,
            server_default="none",
        ),
    )
    op.add_column(
        "pos_sales",
        sa.Column(
            "google_review_requested_at", sa.DateTime(timezone=True), nullable=True
        ),
    )
    op.add_column(
        "pos_sales",
        sa.Column("google_review_marked_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "pos_sales",
        sa.Column(
            "google_review_note",
            sa.String(length=255),
            nullable=False,
            server_default="",
        ),
    )
    op.create_index(
        "ix_pos_sales_google_review_status", "pos_sales", ["google_review_status"]
    )

    # Existing completed sales with a customer become pending review requests.
    op.execute(
        "UPDATE pos_sales SET google_review_status = 'pending' "
        "WHERE status = 'completed' AND customer_id IS NOT NULL "
        "AND google_review_status = 'none'"
    )


def downgrade() -> None:
    op.drop_index("ix_pos_sales_google_review_status", table_name="pos_sales")
    op.drop_column("pos_sales", "google_review_note")
    op.drop_column("pos_sales", "google_review_marked_at")
    op.drop_column("pos_sales", "google_review_requested_at")
    op.drop_column("pos_sales", "google_review_status")
    op.drop_column("campaign_recipients", "provider_message_id")
    op.drop_index("ix_rebuy_reminders_status", table_name="rebuy_reminders")
    op.drop_index("ix_rebuy_reminders_customer_id", table_name="rebuy_reminders")
    op.drop_index("ix_rebuy_reminders_shop_id", table_name="rebuy_reminders")
    op.drop_table("rebuy_reminders")
    op.drop_index("ix_marketing_settings_shop_id", table_name="marketing_settings")
    op.drop_table("marketing_settings")
    op.drop_index(
        "ix_marketing_connections_shop_id", table_name="marketing_connections"
    )
    op.drop_table("marketing_connections")
