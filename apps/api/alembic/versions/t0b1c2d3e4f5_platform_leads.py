"""platform leads marketplace: catalog, facets, wallet, purchases

Revision ID: t0b1c2d3e4f5
Revises: s9a0b1c2d3e4
Create Date: 2026-12-15 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "t0b1c2d3e4f5"
down_revision: str | None = "s9a0b1c2d3e4"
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
        "lead_taxonomies",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("slug", sa.String(length=80), nullable=False),
        sa.Column("label", sa.String(length=160), nullable=False, server_default=""),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.UniqueConstraint("kind", "slug", name="uq_lead_taxonomy_kind_slug"),
    )
    op.create_index("ix_lead_taxonomies_kind", "lead_taxonomies", ["kind"])

    op.create_table(
        "platform_leads",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "external_ref", sa.String(length=80), nullable=False, server_default=""
        ),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="active"
        ),
        sa.Column(
            "first_name", sa.String(length=120), nullable=False, server_default=""
        ),
        sa.Column(
            "last_name", sa.String(length=120), nullable=False, server_default=""
        ),
        sa.Column(
            "display_name", sa.String(length=255), nullable=False, server_default=""
        ),
        sa.Column(
            "gender", sa.String(length=16), nullable=False, server_default="unknown"
        ),
        sa.Column("date_of_birth", sa.Date(), nullable=True),
        sa.Column("age_years", sa.Integer(), nullable=True),
        sa.Column("age_band", sa.String(length=16), nullable=False, server_default=""),
        sa.Column(
            "income_group", sa.String(length=32), nullable=False, server_default=""
        ),
        sa.Column(
            "occupation", sa.String(length=64), nullable=False, server_default=""
        ),
        sa.Column(
            "occupation_level", sa.String(length=32), nullable=False, server_default=""
        ),
        sa.Column(
            "education_level", sa.String(length=32), nullable=False, server_default=""
        ),
        sa.Column("ethnicity", sa.String(length=64), nullable=False, server_default=""),
        sa.Column(
            "primary_language", sa.String(length=32), nullable=False, server_default=""
        ),
        sa.Column("city", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("state", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("pincode", sa.String(length=20), nullable=False, server_default=""),
        sa.Column(
            "country", sa.String(length=120), nullable=False, server_default="India"
        ),
        sa.Column("geo_tier", sa.String(length=16), nullable=False, server_default=""),
        sa.Column(
            "marital_status", sa.String(length=16), nullable=False, server_default=""
        ),
        sa.Column("has_kids", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("kids_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("household_size", sa.Integer(), nullable=True),
        sa.Column(
            "purchase_total_spend",
            sa.Numeric(14, 2),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "purchase_order_count", sa.Integer(), nullable=False, server_default="0"
        ),
        sa.Column(
            "purchase_avg_order_value",
            sa.Numeric(12, 2),
            nullable=False,
            server_default="0",
        ),
        sa.Column("last_purchase_at", sa.Date(), nullable=True),
        sa.Column(
            "purchase_frequency",
            sa.String(length=16),
            nullable=False,
            server_default="",
        ),
        sa.Column(
            "preferred_channel", sa.String(length=16), nullable=False, server_default=""
        ),
        sa.Column(
            "preferred_payment", sa.String(length=16), nullable=False, server_default=""
        ),
        sa.Column("lead_score", sa.Integer(), nullable=False, server_default="50"),
        sa.Column("quality_score", sa.Integer(), nullable=False, server_default="50"),
        sa.Column(
            "source_kind", sa.String(length=32), nullable=False, server_default=""
        ),
        sa.Column(
            "source_name", sa.String(length=120), nullable=False, server_default=""
        ),
        sa.Column(
            "source_ref", sa.String(length=120), nullable=False, server_default=""
        ),
        sa.Column("tags", sa.JSON(), nullable=False, server_default="[]"),
        sa.Column("attributes", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("phone_hash", sa.String(length=64), nullable=True),
        sa.Column("email_hash", sa.String(length=64), nullable=True),
        sa.Column("purchased_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_sales", sa.Integer(), nullable=True),
        *_timestamps(),
    )
    op.create_index(
        "ix_platform_leads_external_ref", "platform_leads", ["external_ref"]
    )
    op.create_index("ix_platform_leads_status", "platform_leads", ["status"])
    op.create_index(
        "ix_platform_leads_gender_age", "platform_leads", ["gender", "age_band"]
    )
    op.create_index("ix_platform_leads_city", "platform_leads", ["city"])
    op.create_index("ix_platform_leads_income", "platform_leads", ["income_group"])
    op.create_index("ix_platform_leads_phone_hash", "platform_leads", ["phone_hash"])
    op.create_index("ix_platform_leads_email_hash", "platform_leads", ["email_hash"])

    op.create_table(
        "platform_lead_contacts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "lead_id",
            sa.Integer(),
            sa.ForeignKey("platform_leads.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("phone_e164", sa.String(length=24), nullable=True),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("whatsapp", sa.String(length=32), nullable=True),
        sa.Column(
            "phone_verified", sa.Boolean(), nullable=False, server_default="false"
        ),
        sa.Column(
            "email_verified", sa.Boolean(), nullable=False, server_default="false"
        ),
        sa.Column(
            "whatsapp_verified", sa.Boolean(), nullable=False, server_default="false"
        ),
        sa.Column("do_not_call", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column(
            "consent_status",
            sa.String(length=24),
            nullable=False,
            server_default="opt-in",
        ),
        sa.Column("consent_channels", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column(
            "consent_source", sa.String(length=160), nullable=False, server_default=""
        ),
        sa.Column("consent_date", sa.Date(), nullable=True),
        sa.Column(
            "consent_evidence_ref",
            sa.String(length=160),
            nullable=False,
            server_default="",
        ),
        *_timestamps(),
        sa.UniqueConstraint("lead_id", name="uq_platform_lead_contact"),
    )
    op.create_index(
        "ix_platform_lead_contacts_lead_id", "platform_lead_contacts", ["lead_id"]
    )

    op.create_table(
        "lead_suppressions",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("phone_hash", sa.String(length=64), nullable=True),
        sa.Column("email_hash", sa.String(length=64), nullable=True),
        sa.Column("channel", sa.String(length=16), nullable=False, server_default=""),
        sa.Column("reason", sa.String(length=32), nullable=False, server_default=""),
        sa.Column("note", sa.String(length=255), nullable=False, server_default=""),
        *_timestamps(),
    )
    op.create_index("ix_lead_suppressions_shop_id", "lead_suppressions", ["shop_id"])
    op.create_index("ix_lead_suppressions_phone", "lead_suppressions", ["phone_hash"])
    op.create_index("ix_lead_suppressions_email", "lead_suppressions", ["email_hash"])

    op.create_table(
        "lead_facets",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("key", sa.String(length=64), nullable=False),
        sa.Column("label", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("kind", sa.String(length=16), nullable=False, server_default="multi"),
        sa.Column("options", sa.JSON(), nullable=False, server_default="[]"),
        sa.Column("filterable", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.UniqueConstraint("key", name="uq_lead_facet_key"),
    )

    op.create_table(
        "lead_facet_values",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "lead_id",
            sa.Integer(),
            sa.ForeignKey("platform_leads.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("facet_key", sa.String(length=64), nullable=False),
        sa.Column("value_slug", sa.String(length=80), nullable=False),
        sa.Column(
            "value_label", sa.String(length=160), nullable=False, server_default=""
        ),
        sa.Column("value_num", sa.Numeric(12, 2), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint(
            "lead_id", "facet_key", "value_slug", name="uq_lead_facet_value"
        ),
    )
    op.create_index("ix_lead_facet_values_lead_id", "lead_facet_values", ["lead_id"])
    op.create_index(
        "ix_lead_facet_key_value", "lead_facet_values", ["facet_key", "value_slug"]
    )

    op.create_table(
        "lead_wallets",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("balance", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.UniqueConstraint("shop_id", name="uq_lead_wallet_shop"),
    )
    op.create_index("ix_lead_wallets_shop_id", "lead_wallets", ["shop_id"])

    op.create_table(
        "lead_credit_ledgers",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("delta", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "reason", sa.String(length=32), nullable=False, server_default="topup"
        ),
        sa.Column("balance_after", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("ref_type", sa.String(length=32), nullable=False, server_default=""),
        sa.Column("ref_id", sa.String(length=64), nullable=False, server_default=""),
        sa.Column("note", sa.String(length=255), nullable=False, server_default=""),
        sa.Column(
            "created_by_employee_id",
            sa.Integer(),
            sa.ForeignKey("employees.id", ondelete="SET NULL"),
            nullable=True,
        ),
        *_timestamps(),
    )
    op.create_index(
        "ix_lead_credit_ledgers_shop_id", "lead_credit_ledgers", ["shop_id"]
    )
    op.create_index(
        "ix_lead_credit_ledger_shop", "lead_credit_ledgers", ["shop_id", "id"]
    )

    op.create_table(
        "lead_purchase_orders",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("filters", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("lead_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("credits_total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="completed"
        ),
        sa.Column(
            "created_by_employee_id",
            sa.Integer(),
            sa.ForeignKey("employees.id", ondelete="SET NULL"),
            nullable=True,
        ),
        *_timestamps(),
    )
    op.create_index(
        "ix_lead_purchase_orders_shop_id", "lead_purchase_orders", ["shop_id"]
    )

    op.add_column(
        "leads",
        sa.Column(
            "lead_type", sa.String(length=16), nullable=False, server_default="shop"
        ),
    )
    op.add_column(
        "leads",
        sa.Column("platform_lead_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_leads_platform_lead_id",
        "leads",
        "platform_leads",
        ["platform_lead_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_leads_lead_type", "leads", ["lead_type"])

    op.create_table(
        "lead_purchases",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "order_id",
            sa.Integer(),
            sa.ForeignKey("lead_purchase_orders.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "shop_id",
            sa.String(length=20),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "platform_lead_id",
            sa.Integer(),
            sa.ForeignKey("platform_leads.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("credits_spent", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "shop_lead_id",
            sa.Integer(),
            sa.ForeignKey("leads.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "status", sa.String(length=16), nullable=False, server_default="active"
        ),
        sa.Column(
            "created_by_employee_id",
            sa.Integer(),
            sa.ForeignKey("employees.id", ondelete="SET NULL"),
            nullable=True,
        ),
        *_timestamps(),
        sa.UniqueConstraint(
            "shop_id", "platform_lead_id", name="uq_lead_purchase_shop_lead"
        ),
    )
    op.create_index("ix_lead_purchases_order_id", "lead_purchases", ["order_id"])
    op.create_index("ix_lead_purchases_shop_id", "lead_purchases", ["shop_id"])
    op.create_index(
        "ix_lead_purchases_platform_lead_id", "lead_purchases", ["platform_lead_id"]
    )
    op.create_index("ix_lead_purchases_shop", "lead_purchases", ["shop_id"])


def downgrade() -> None:
    op.drop_index("ix_lead_purchases_shop", table_name="lead_purchases")
    op.drop_index("ix_lead_purchases_platform_lead_id", table_name="lead_purchases")
    op.drop_index("ix_lead_purchases_shop_id", table_name="lead_purchases")
    op.drop_index("ix_lead_purchases_order_id", table_name="lead_purchases")
    op.drop_table("lead_purchases")

    op.drop_index("ix_leads_lead_type", table_name="leads")
    op.drop_constraint("fk_leads_platform_lead_id", "leads", type_="foreignkey")
    op.drop_column("leads", "platform_lead_id")
    op.drop_column("leads", "lead_type")

    op.drop_index("ix_lead_purchase_orders_shop_id", table_name="lead_purchase_orders")
    op.drop_table("lead_purchase_orders")
    op.drop_index("ix_lead_credit_ledger_shop", table_name="lead_credit_ledgers")
    op.drop_index("ix_lead_credit_ledgers_shop_id", table_name="lead_credit_ledgers")
    op.drop_table("lead_credit_ledgers")
    op.drop_index("ix_lead_wallets_shop_id", table_name="lead_wallets")
    op.drop_table("lead_wallets")
    op.drop_index("ix_lead_facet_key_value", table_name="lead_facet_values")
    op.drop_index("ix_lead_facet_values_lead_id", table_name="lead_facet_values")
    op.drop_table("lead_facet_values")
    op.drop_table("lead_facets")
    op.drop_index("ix_lead_suppressions_email", table_name="lead_suppressions")
    op.drop_index("ix_lead_suppressions_phone", table_name="lead_suppressions")
    op.drop_index("ix_lead_suppressions_shop_id", table_name="lead_suppressions")
    op.drop_table("lead_suppressions")
    op.drop_index(
        "ix_platform_lead_contacts_lead_id", table_name="platform_lead_contacts"
    )
    op.drop_table("platform_lead_contacts")
    op.drop_index("ix_platform_leads_email_hash", table_name="platform_leads")
    op.drop_index("ix_platform_leads_phone_hash", table_name="platform_leads")
    op.drop_index("ix_platform_leads_income", table_name="platform_leads")
    op.drop_index("ix_platform_leads_city", table_name="platform_leads")
    op.drop_index("ix_platform_leads_gender_age", table_name="platform_leads")
    op.drop_index("ix_platform_leads_status", table_name="platform_leads")
    op.drop_index("ix_platform_leads_external_ref", table_name="platform_leads")
    op.drop_table("platform_leads")
    op.drop_index("ix_lead_taxonomies_kind", table_name="lead_taxonomies")
    op.drop_table("lead_taxonomies")
