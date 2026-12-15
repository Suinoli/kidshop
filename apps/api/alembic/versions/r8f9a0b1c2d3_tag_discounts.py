"""tag discounts + POS tag discount columns

Revision ID: r8f9a0b1c2d3
Revises: q7e8f9a0b1c2
Create Date: 2026-12-15 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "r8f9a0b1c2d3"
down_revision: str | None = "q7e8f9a0b1c2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "tag_discounts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "tag_id",
            sa.Integer(),
            sa.ForeignKey("product_tags_meta.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=120), nullable=False, server_default=""),
        sa.Column(
            "rule_type", sa.String(length=16), nullable=False, server_default="tiered"
        ),
        sa.Column("tiers", sa.JSON(), nullable=False, server_default="[]"),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="active"
        ),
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
        sa.UniqueConstraint("tag_id", name="uq_tag_discount_tag"),
    )
    op.create_index("ix_tag_discounts_shop_id", "tag_discounts", ["shop_id"])
    op.create_index("ix_tag_discounts_status", "tag_discounts", ["status"])

    op.add_column(
        "pos_sales",
        sa.Column(
            "tag_discount",
            sa.Numeric(14, 2),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column(
        "pos_sales",
        sa.Column(
            "tag_discounts",
            sa.JSON(),
            nullable=False,
            server_default="[]",
        ),
    )


def downgrade() -> None:
    op.drop_column("pos_sales", "tag_discounts")
    op.drop_column("pos_sales", "tag_discount")
    op.drop_index("ix_tag_discounts_status", table_name="tag_discounts")
    op.drop_index("ix_tag_discounts_shop_id", table_name="tag_discounts")
    op.drop_table("tag_discounts")
