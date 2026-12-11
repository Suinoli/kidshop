"""phase A foundation: locations, audit, outbox, idempotency, taxonomy, flags

Revision ID: b2c3d4e5f6a7
Revises: a1c2d3e4f5b6
Create Date: 2025-01-02 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b2c3d4e5f6a7"
down_revision: str | None = "a1c2d3e4f5b6"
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
        "seller_locations",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column(
            "address_line1", sa.String(length=255), nullable=False, server_default=""
        ),
        sa.Column(
            "address_line2", sa.String(length=255), nullable=False, server_default=""
        ),
        sa.Column("city", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("state", sa.String(length=120), nullable=False, server_default=""),
        sa.Column(
            "postal_code", sa.String(length=20), nullable=False, server_default=""
        ),
        sa.Column(
            "country", sa.String(length=120), nullable=False, server_default="India"
        ),
        sa.Column(
            "timezone",
            sa.String(length=64),
            nullable=False,
            server_default="Asia/Kolkata",
        ),
        sa.Column(
            "fulfillment_options", sa.JSON(), nullable=False, server_default="[]"
        ),
        sa.Column(
            "allow_negative_stock",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column(
            "adjustment_approval_threshold",
            sa.Integer(),
            nullable=False,
            server_default="10",
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        *_timestamps(),
        sa.UniqueConstraint("shop_id", "name", name="uq_locations_shop_name"),
    )
    op.create_index("ix_seller_locations_shop_id", "seller_locations", ["shop_id"])

    op.create_table(
        "audit_events",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("shop_id", sa.String(length=20), nullable=True),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("action", sa.String(length=64), nullable=False),
        sa.Column("entity_type", sa.String(length=64), nullable=False),
        sa.Column("entity_id", sa.String(length=64), nullable=False),
        sa.Column("before", sa.JSON(), nullable=True),
        sa.Column("after", sa.JSON(), nullable=True),
        sa.Column("reason", sa.String(length=255), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_audit_events_shop_id", "audit_events", ["shop_id"])
    op.create_index("ix_audit_entity", "audit_events", ["entity_type", "entity_id"])

    op.create_table(
        "event_outbox",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("topic", sa.String(length=64), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="pending"
        ),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("last_error", sa.Text(), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint("idempotency_key", name="uq_event_outbox_idempotency_key"),
    )
    op.create_index("ix_event_outbox_topic", "event_outbox", ["topic"])
    op.create_index("ix_event_outbox_status", "event_outbox", ["status"])

    op.create_table(
        "idempotency_keys",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("key", sa.String(length=128), nullable=False),
        sa.Column("scope", sa.String(length=64), nullable=False, server_default=""),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="in_progress"
        ),
        sa.Column("response", sa.JSON(), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint("key", name="uq_idempotency_keys_key"),
    )

    op.create_table(
        "size_taxonomy",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("size_system", sa.String(length=32), nullable=False),
        sa.Column("label", sa.String(length=32), nullable=False),
        sa.Column("canonical_code", sa.String(length=32), nullable=False),
        sa.Column("age_min_months", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("age_max_months", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.UniqueConstraint("size_system", "label", name="uq_size_system_label"),
    )

    op.create_table(
        "feature_flags",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("key", sa.String(length=64), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "description", sa.String(length=255), nullable=False, server_default=""
        ),
        *_timestamps(),
        sa.UniqueConstraint("key", name="uq_feature_flags_key"),
    )


def downgrade() -> None:
    op.drop_table("feature_flags")
    op.drop_table("size_taxonomy")
    op.drop_table("idempotency_keys")
    op.drop_index("ix_event_outbox_status", table_name="event_outbox")
    op.drop_index("ix_event_outbox_topic", table_name="event_outbox")
    op.drop_table("event_outbox")
    op.drop_index("ix_audit_entity", table_name="audit_events")
    op.drop_index("ix_audit_events_shop_id", table_name="audit_events")
    op.drop_table("audit_events")
    op.drop_index("ix_seller_locations_shop_id", table_name="seller_locations")
    op.drop_table("seller_locations")
