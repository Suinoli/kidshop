"""external channel connections + sync logs

Revision ID: m3a4b5c6d7e8
Revises: l2f3a4b5c6d7
Create Date: 2026-12-13 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "m3a4b5c6d7e8"
down_revision: str | None = "l2f3a4b5c6d7"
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
    op.add_column(
        "channel_listings",
        sa.Column("external_listing_id", sa.String(120), nullable=True),
    )
    op.add_column(
        "channel_listings",
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "channel_connections",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("channel", sa.String(32), nullable=False),
        sa.Column(
            "status", sa.String(16), nullable=False, server_default="disconnected"
        ),
        sa.Column("account_ref", sa.String(120), nullable=False, server_default=""),
        sa.Column(
            "auto_publish", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
        sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.String(255), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint("shop_id", "channel", name="uq_channel_connection"),
    )
    op.create_index(
        "ix_channel_connections_shop_id", "channel_connections", ["shop_id"]
    )

    op.create_table(
        "channel_sync_logs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("channel", sa.String(32), nullable=False),
        sa.Column("action", sa.String(24), nullable=False),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("products.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("status", sa.String(16), nullable=False, server_default="ok"),
        sa.Column("message", sa.String(255), nullable=False, server_default=""),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_channel_sync_logs_shop_id", "channel_sync_logs", ["shop_id"])
    op.create_index("ix_channel_sync_logs_channel", "channel_sync_logs", ["channel"])


def downgrade() -> None:
    op.drop_index("ix_channel_sync_logs_channel", table_name="channel_sync_logs")
    op.drop_index("ix_channel_sync_logs_shop_id", table_name="channel_sync_logs")
    op.drop_table("channel_sync_logs")

    op.drop_index("ix_channel_connections_shop_id", table_name="channel_connections")
    op.drop_table("channel_connections")

    op.drop_column("channel_listings", "published_at")
    op.drop_column("channel_listings", "external_listing_id")
