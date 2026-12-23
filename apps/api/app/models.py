from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


product_tags = Table(
    "product_tags",
    Base.metadata,
    Column(
        "product_id",
        ForeignKey("products.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "tag_id",
        ForeignKey("product_tags_meta.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class Shop(Base, TimestampMixin):
    __tablename__ = "shops"

    id: Mapped[str] = mapped_column(String(20), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    area: Mapped[str] = mapped_column(String(160), default="")
    distance_km: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal("0"))
    commission_rate: Mapped[Decimal] = mapped_column(
        Numeric(5, 4), default=Decimal("0.08")
    )
    # Invoice / customer-facing business details (editable in POS settings).
    address: Mapped[str] = mapped_column(String(500), default="")
    # GSTIN shown on invoices for tax compliance.
    gstin: Mapped[str] = mapped_column(String(20), default="")
    # Shop logo stored as a media URL (e.g. /api/v1/media/12).
    logo_url: Mapped[str | None] = mapped_column(String(1024), nullable=True)

    products: Mapped[list["Product"]] = relationship(back_populates="shop")
    customers: Mapped[list["Customer"]] = relationship(back_populates="shop")
    employees: Mapped[list["Employee"]] = relationship(back_populates="shop")


class Product(Base, TimestampMixin):
    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("shop_id", "name", name="uq_products_shop_name"),
        Index("ix_products_shop_category", "shop_id", "category"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(255), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"))
    # Maximum Retail Price. When the POS tax-inclusive setting is on, the MRP
    # already includes tax and the tax component is derived from ``tax_percent``.
    mrp: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    price_with_tax: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0")
    )
    tax_percent: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal("0"))
    discount_percent: Mapped[Decimal] = mapped_column(
        Numeric(8, 4), default=Decimal("0")
    )
    purchase_price: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0")
    )
    # POS-only by default; sellers opt products into the storefront explicitly.
    is_online: Mapped[bool] = mapped_column(Boolean, default=False)
    is_not_for_sale: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(24), default="active")
    legacy_product_name: Mapped[str | None] = mapped_column(String(255), nullable=True)

    # Kids-fashion / catalog attributes (Phase C)
    brand: Mapped[str] = mapped_column(String(120), default="")
    color: Mapped[str] = mapped_column(String(64), default="")
    age_range: Mapped[str] = mapped_column(String(32), default="")
    size_system: Mapped[str] = mapped_column(String(32), default="")
    fit: Mapped[str] = mapped_column(String(64), default="")
    material: Mapped[str] = mapped_column(String(120), default="")
    care: Mapped[str] = mapped_column(String(255), default="")
    occasion: Mapped[str] = mapped_column(String(64), default="")
    season: Mapped[str] = mapped_column(String(32), default="")
    gender: Mapped[str] = mapped_column(String(16), default="unisex")
    safety_info: Mapped[str] = mapped_column(String(255), default="")
    # approved | pending | rejected
    moderation_state: Mapped[str] = mapped_column(
        String(16), default="approved", index=True
    )

    shop: Mapped[Shop] = relationship(back_populates="products")
    variants: Mapped[list["ProductVariant"]] = relationship(
        back_populates="product", cascade="all, delete-orphan"
    )
    images: Mapped[list["ProductImage"]] = relationship(
        back_populates="product",
        cascade="all, delete-orphan",
        order_by="ProductImage.position",
    )
    channel_listings: Mapped[list["ChannelListing"]] = relationship(
        back_populates="product", cascade="all, delete-orphan"
    )
    tags: Mapped[list["Tag"]] = relationship(
        secondary=product_tags, back_populates="products"
    )


class Category(Base, TimestampMixin):
    """Seller-defined product category (per shop)."""

    __tablename__ = "product_categories"
    __table_args__ = (
        UniqueConstraint("shop_id", "name", name="uq_category_shop_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)


class Tag(Base, TimestampMixin):
    """Seller-defined tag that can be attached to many products."""

    __tablename__ = "product_tags_meta"
    __table_args__ = (UniqueConstraint("shop_id", "name", name="uq_tag_shop_name"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)

    products: Mapped[list["Product"]] = relationship(
        secondary=product_tags, back_populates="tags"
    )


class TagDiscount(Base, TimestampMixin):
    """Auto-applied discount rule attached to a product tag.

    ``rule_type`` is either ``bogo`` (buy one get one free — every second
    unit of a tagged product is free) or ``tiered`` (quantity tiers stored in
    ``tiers`` as ``[{"min_qty": 1, "percent": 10}, ...]``; the best tier that
    the total tagged quantity qualifies for applies to all tagged units).
    """

    __tablename__ = "tag_discounts"
    __table_args__ = (UniqueConstraint("tag_id", name="uq_tag_discount_tag"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    tag_id: Mapped[int] = mapped_column(
        ForeignKey("product_tags_meta.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(120), default="")
    # bogo | tiered
    rule_type: Mapped[str] = mapped_column(String(16), default="tiered")
    tiers: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(16), default="active", index=True)

    tag: Mapped[Tag] = relationship()


class ProductVariant(Base, TimestampMixin):
    __tablename__ = "product_variants"
    __table_args__ = (
        UniqueConstraint("product_id", "size", name="uq_variants_product_size"),
        Index("ix_variants_barcode", "barcode"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    size: Mapped[str] = mapped_column(String(60), default="One Size")
    barcode: Mapped[str | None] = mapped_column(String(64), nullable=True)
    sku: Mapped[str | None] = mapped_column(String(64), nullable=True)
    stock: Mapped[int] = mapped_column(Integer, default=0)
    raw_qty: Mapped[int] = mapped_column(Integer, default=0)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"))
    # Variant-specific MRP. When null/zero the product-level MRP is used.
    mrp: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    # Variant-specific cost price. When null the product purchase price is used.
    purchase_price: Mapped[Decimal | None] = mapped_column(
        Numeric(12, 2), nullable=True
    )
    # Variant-specific tax rate. When null the product tax rate is used.
    tax_percent: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)

    product: Mapped[Product] = relationship(back_populates="variants")


class Customer(Base, TimestampMixin):
    __tablename__ = "customers"
    __table_args__ = (
        UniqueConstraint("shop_id", "phone", name="uq_customers_shop_phone"),
        Index("ix_customers_shop_name", "shop_id", "name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    company: Mapped[str | None] = mapped_column(String(255), nullable=True)
    address_line1: Mapped[str | None] = mapped_column(String(255), nullable=True)
    address_line2: Mapped[str | None] = mapped_column(String(255), nullable=True)
    city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    state: Mapped[str | None] = mapped_column(String(120), nullable=True)
    pincode: Mapped[str | None] = mapped_column(String(20), nullable=True)
    country: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Legacy comma-separated tag text. Structured tags live in ``tag_rows``;
    # this column is kept in sync for backwards compatibility.
    tags_text: Mapped[str | None] = mapped_column("tags", String(255), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    opening_balance: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), default=Decimal("0")
    )
    net_balance: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    credit_limit: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    discount_percent: Mapped[Decimal] = mapped_column(
        Numeric(8, 4), default=Decimal("0")
    )
    visits: Mapped[int] = mapped_column(Integer, default=0)
    orders: Mapped[int] = mapped_column(Integer, default=0)
    total_spend: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    last_visit: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    shop: Mapped[Shop] = relationship(back_populates="customers")
    tag_rows: Mapped[list["CustomerTag"]] = relationship(
        back_populates="customer",
        cascade="all, delete-orphan",
        order_by="CustomerTag.id",
    )

    @property
    def tags(self) -> list[str]:
        """Structured tags, falling back to the legacy comma-separated text."""
        if self.tag_rows:
            return [row.tag for row in self.tag_rows]
        if self.tags_text:
            return [t.strip() for t in self.tags_text.split(",") if t.strip()]
        return []


class CustomerTag(Base, TimestampMixin):
    """A seller-defined tag attached to a customer (many tags per customer)."""

    __tablename__ = "customer_tags"
    __table_args__ = (
        UniqueConstraint("customer_id", "tag", name="uq_customer_tag"),
        Index("ix_customer_tags_tag", "tag"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    tag: Mapped[str] = mapped_column(String(60), nullable=False)

    customer: Mapped[Customer] = relationship(back_populates="tag_rows")


class Lead(Base, TimestampMixin):
    """A potential customer captured from any source, before conversion."""

    __tablename__ = "leads"
    __table_args__ = (
        Index("ix_leads_shop_stage", "shop_id", "stage"),
        Index("ix_leads_shop_phone", "shop_id", "phone"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    company: Mapped[str | None] = mapped_column(String(255), nullable=True)
    city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Where the lead came from (instagram, whatsapp, walk-in, referral, form…).
    source: Mapped[str] = mapped_column(String(64), default="manual")
    # new | contacted | qualified | converted | lost
    stage: Mapped[str] = mapped_column(String(24), default="new", index=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    tags_text: Mapped[str | None] = mapped_column("tags", String(255), nullable=True)
    assigned_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), nullable=True
    )
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id", ondelete="SET NULL"), nullable=True
    )
    converted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_contacted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # shop | platform
    lead_type: Mapped[str] = mapped_column(String(16), default="shop", index=True)
    platform_lead_id: Mapped[int | None] = mapped_column(
        ForeignKey("platform_leads.id", ondelete="SET NULL"), nullable=True
    )

    @property
    def tags(self) -> list[str]:
        if self.tags_text:
            return [t.strip() for t in self.tags_text.split(",") if t.strip()]
        return []


class LeadTaxonomy(Base, TimestampMixin):
    """Canonical facet values (income groups, occupations, languages, …)."""

    __tablename__ = "lead_taxonomies"
    __table_args__ = (
        UniqueConstraint("kind", "slug", name="uq_lead_taxonomy_kind_slug"),
        Index("ix_lead_taxonomies_kind", "kind"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)
    label: Mapped[str] = mapped_column(String(160), default="")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class PlatformLead(Base, TimestampMixin):
    """Global lead catalog sold to shops via credits. Contact PII is separate."""

    __tablename__ = "platform_leads"
    __table_args__ = (
        Index("ix_platform_leads_status", "status"),
        Index("ix_platform_leads_gender_age", "gender", "age_band"),
        Index("ix_platform_leads_city", "city"),
        Index("ix_platform_leads_income", "income_group"),
        Index("ix_platform_leads_phone_hash", "phone_hash"),
        Index("ix_platform_leads_email_hash", "email_hash"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    external_ref: Mapped[str] = mapped_column(String(80), default="", index=True)
    # active | paused | archived | draft
    status: Mapped[str] = mapped_column(String(16), default="active")
    first_name: Mapped[str] = mapped_column(String(120), default="")
    last_name: Mapped[str] = mapped_column(String(120), default="")
    display_name: Mapped[str] = mapped_column(String(255), default="")
    gender: Mapped[str] = mapped_column(String(16), default="unknown")
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    age_years: Mapped[int | None] = mapped_column(Integer, nullable=True)
    age_band: Mapped[str] = mapped_column(String(16), default="")
    income_group: Mapped[str] = mapped_column(String(32), default="")
    occupation: Mapped[str] = mapped_column(String(64), default="")
    occupation_level: Mapped[str] = mapped_column(String(32), default="")
    education_level: Mapped[str] = mapped_column(String(32), default="")
    ethnicity: Mapped[str] = mapped_column(String(64), default="")
    primary_language: Mapped[str] = mapped_column(String(32), default="")
    city: Mapped[str] = mapped_column(String(120), default="")
    state: Mapped[str] = mapped_column(String(120), default="")
    pincode: Mapped[str] = mapped_column(String(20), default="")
    country: Mapped[str] = mapped_column(String(120), default="India")
    geo_tier: Mapped[str] = mapped_column(String(16), default="")
    marital_status: Mapped[str] = mapped_column(String(16), default="")
    has_kids: Mapped[bool] = mapped_column(Boolean, default=False)
    kids_count: Mapped[int] = mapped_column(Integer, default=0)
    household_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    purchase_total_spend: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), default=Decimal("0")
    )
    purchase_order_count: Mapped[int] = mapped_column(Integer, default=0)
    purchase_avg_order_value: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0")
    )
    last_purchase_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    purchase_frequency: Mapped[str] = mapped_column(String(16), default="")
    preferred_channel: Mapped[str] = mapped_column(String(16), default="")
    preferred_payment: Mapped[str] = mapped_column(String(16), default="")
    lead_score: Mapped[int] = mapped_column(Integer, default=50)
    quality_score: Mapped[int] = mapped_column(Integer, default=50)
    source_kind: Mapped[str] = mapped_column(String(32), default="")
    source_name: Mapped[str] = mapped_column(String(120), default="")
    source_ref: Mapped[str] = mapped_column(String(120), default="")
    tags: Mapped[list] = mapped_column(JSON, default=list)
    attributes: Mapped[dict] = mapped_column(JSON, default=dict)
    phone_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    email_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    purchased_count: Mapped[int] = mapped_column(Integer, default=0)
    max_sales: Mapped[int | None] = mapped_column(Integer, nullable=True)

    contact: Mapped["PlatformLeadContact | None"] = relationship(
        back_populates="lead", cascade="all, delete-orphan", uselist=False
    )
    facet_values: Mapped[list["LeadFacetValue"]] = relationship(
        back_populates="lead", cascade="all, delete-orphan"
    )


class PlatformLeadContact(Base, TimestampMixin):
    """Locked contact PII + consent for a platform lead."""

    __tablename__ = "platform_lead_contacts"
    __table_args__ = (UniqueConstraint("lead_id", name="uq_platform_lead_contact"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    lead_id: Mapped[int] = mapped_column(
        ForeignKey("platform_leads.id", ondelete="CASCADE"), nullable=False, index=True
    )
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    phone_e164: Mapped[str | None] = mapped_column(String(24), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    whatsapp: Mapped[str | None] = mapped_column(String(32), nullable=True)
    phone_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    whatsapp_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    do_not_call: Mapped[bool] = mapped_column(Boolean, default=False)
    # opt-in | legitimate-interest | revoked
    consent_status: Mapped[str] = mapped_column(String(24), default="opt-in")
    consent_channels: Mapped[dict] = mapped_column(JSON, default=dict)
    consent_source: Mapped[str] = mapped_column(String(160), default="")
    consent_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    consent_evidence_ref: Mapped[str] = mapped_column(String(160), default="")

    lead: Mapped[PlatformLead] = relationship(back_populates="contact")


class LeadSuppression(Base, TimestampMixin):
    """Global/shop opt-out list checked before selling or messaging a contact."""

    __tablename__ = "lead_suppressions"
    __table_args__ = (
        Index("ix_lead_suppressions_phone", "phone_hash"),
        Index("ix_lead_suppressions_email", "email_hash"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str | None] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=True, index=True
    )
    phone_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    email_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    channel: Mapped[str] = mapped_column(String(16), default="")
    reason: Mapped[str] = mapped_column(String(32), default="")
    note: Mapped[str] = mapped_column(String(255), default="")


class LeadFacet(Base, TimestampMixin):
    __tablename__ = "lead_facets"
    __table_args__ = (UniqueConstraint("key", name="uq_lead_facet_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    key: Mapped[str] = mapped_column(String(64), nullable=False)
    label: Mapped[str] = mapped_column(String(120), default="")
    kind: Mapped[str] = mapped_column(String(16), default="multi")
    options: Mapped[list] = mapped_column(JSON, default=list)
    filterable: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class LeadFacetValue(Base, TimestampMixin):
    __tablename__ = "lead_facet_values"
    __table_args__ = (
        UniqueConstraint(
            "lead_id", "facet_key", "value_slug", name="uq_lead_facet_value"
        ),
        Index("ix_lead_facet_key_value", "facet_key", "value_slug"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    lead_id: Mapped[int] = mapped_column(
        ForeignKey("platform_leads.id", ondelete="CASCADE"), nullable=False, index=True
    )
    facet_key: Mapped[str] = mapped_column(String(64), nullable=False)
    value_slug: Mapped[str] = mapped_column(String(80), nullable=False)
    value_label: Mapped[str] = mapped_column(String(160), default="")
    value_num: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)

    lead: Mapped[PlatformLead] = relationship(back_populates="facet_values")


class LeadWallet(Base, TimestampMixin):
    __tablename__ = "lead_wallets"
    __table_args__ = (UniqueConstraint("shop_id", name="uq_lead_wallet_shop"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    balance: Mapped[int] = mapped_column(Integer, default=0)


class LeadCreditLedger(Base, TimestampMixin):
    __tablename__ = "lead_credit_ledgers"
    __table_args__ = (Index("ix_lead_credit_ledger_shop", "shop_id", "id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    delta: Mapped[int] = mapped_column(Integer, default=0)
    reason: Mapped[str] = mapped_column(String(32), default="topup")
    balance_after: Mapped[int] = mapped_column(Integer, default=0)
    ref_type: Mapped[str] = mapped_column(String(32), default="")
    ref_id: Mapped[str] = mapped_column(String(64), default="")
    note: Mapped[str] = mapped_column(String(255), default="")
    created_by_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), nullable=True
    )


class LeadPurchaseOrder(Base, TimestampMixin):
    __tablename__ = "lead_purchase_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    filters: Mapped[dict] = mapped_column(JSON, default=dict)
    lead_count: Mapped[int] = mapped_column(Integer, default=0)
    credits_total: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(16), default="completed")
    created_by_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), nullable=True
    )


class LeadPurchase(Base, TimestampMixin):
    __tablename__ = "lead_purchases"
    __table_args__ = (
        UniqueConstraint(
            "shop_id", "platform_lead_id", name="uq_lead_purchase_shop_lead"
        ),
        Index("ix_lead_purchases_shop", "shop_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("lead_purchase_orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    platform_lead_id: Mapped[int] = mapped_column(
        ForeignKey("platform_leads.id", ondelete="CASCADE"), nullable=False, index=True
    )
    credits_spent: Mapped[int] = mapped_column(Integer, default=0)
    shop_lead_id: Mapped[int | None] = mapped_column(
        ForeignKey("leads.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(16), default="active")
    created_by_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), nullable=True
    )


class MarketingConnection(Base, TimestampMixin):
    """Per-shop credentials for outbound marketing channels (WhatsApp/SMS).

    WhatsApp uses the Meta Cloud API (phone_number_id + access_token); SMS uses
    Twilio (account_sid + auth_token + from_number). Secret values are stored
    in ``config`` and masked in API responses.
    """

    __tablename__ = "marketing_connections"
    __table_args__ = (
        UniqueConstraint("shop_id", "channel", name="uq_marketing_connection"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # whatsapp | sms
    channel: Mapped[str] = mapped_column(String(16), nullable=False)
    # meta | twilio
    provider: Mapped[str] = mapped_column(String(24), default="")
    # connected | disconnected | error
    status: Mapped[str] = mapped_column(String(16), default="disconnected")
    account_ref: Mapped[str] = mapped_column(String(160), default="")
    phone_number: Mapped[str] = mapped_column(String(24), default="")
    config: Mapped[dict] = mapped_column(JSON, default=dict)
    last_tested_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_error: Mapped[str | None] = mapped_column(String(255), nullable=True)


class MarketingSetting(Base, TimestampMixin):
    """Per-shop marketing preferences (Google reviews + repeat-purchase radar)."""

    __tablename__ = "marketing_settings"
    __table_args__ = (UniqueConstraint("shop_id", name="uq_marketing_setting_shop"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    google_review_link: Mapped[str] = mapped_column(String(500), default="")
    google_message_template: Mapped[str] = mapped_column(Text, default="")
    google_default_channel: Mapped[str] = mapped_column(String(16), default="whatsapp")
    rebuy_recurrence_days: Mapped[int] = mapped_column(Integer, default=365)
    rebuy_first_lead_days: Mapped[int] = mapped_column(Integer, default=25)
    rebuy_second_lead_days: Mapped[int] = mapped_column(Integer, default=14)
    rebuy_default_channel: Mapped[str] = mapped_column(String(16), default="whatsapp")
    rebuy_message_template: Mapped[str] = mapped_column(Text, default="")


class RebuyReminder(Base, TimestampMixin):
    """A sent or scheduled repeat-purchase reminder for one prediction cycle."""

    __tablename__ = "rebuy_reminders"
    __table_args__ = (
        UniqueConstraint(
            "shop_id",
            "customer_id",
            "product_key",
            "predicted_date",
            "stage",
            name="uq_rebuy_reminder",
        ),
        Index("ix_rebuy_reminders_status", "shop_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"), nullable=True
    )
    product_key: Mapped[str] = mapped_column(String(160), nullable=False)
    product_name: Mapped[str] = mapped_column(String(255), default="")
    customer_name: Mapped[str] = mapped_column(String(255), default="")
    phone: Mapped[str] = mapped_column(String(24), default="")
    last_purchase_date: Mapped[date] = mapped_column(Date, nullable=False)
    predicted_date: Mapped[date] = mapped_column(Date, nullable=False)
    # first | second
    stage: Mapped[str] = mapped_column(String(8), nullable=False)
    channel: Mapped[str] = mapped_column(String(16), default="whatsapp")
    message: Mapped[str] = mapped_column(Text, default="")
    # scheduled | sent | failed | cancelled
    status: Mapped[str] = mapped_column(String(16), default="scheduled")
    scheduled_for: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    provider_message_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    error: Mapped[str | None] = mapped_column(String(255), nullable=True)


class Employee(Base, TimestampMixin):
    __tablename__ = "employees"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    phone: Mapped[str] = mapped_column(String(24), default="")
    role: Mapped[str] = mapped_column(String(24), nullable=False)
    permissions: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(16), default="invited")
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Short numeric PIN used to unlock the POS screen for billing.
    pos_passcode_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)

    shop: Mapped[Shop] = relationship(back_populates="employees")

    @property
    def has_passcode(self) -> bool:
        return bool(self.pos_passcode_hash)


class AssistedOrder(Base, TimestampMixin):
    __tablename__ = "assisted_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reference: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False)
    product_name: Mapped[str] = mapped_column(String(255), nullable=False)
    owning_shop_id: Mapped[str] = mapped_column(ForeignKey("shops.id"), nullable=False)
    referring_shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id"), nullable=False
    )
    fulfilment_shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id"), nullable=False
    )
    seller_of_record_shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id"), nullable=False
    )
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"))
    commission_rate: Mapped[Decimal] = mapped_column(
        Numeric(5, 4), default=Decimal("0.08")
    )
    commission_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0")
    )
    commission_paid_by_shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id"), nullable=False
    )
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(24), default="booked")


class PosSale(Base, TimestampMixin):
    __tablename__ = "pos_sales"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reference: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id"), nullable=True, index=True
    )
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    discount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    discount_type: Mapped[str] = mapped_column(String(16), default="fixed")
    discount_value: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0")
    )
    # Auto-applied tag discount (quantity offers such as BOGO / buy 2 get 30%).
    tag_discount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    tag_discounts: Mapped[list] = mapped_column(JSON, default=list)
    payments: Mapped[list] = mapped_column(JSON, default=list)
    tax: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    payment_method: Mapped[str] = mapped_column(String(24), default="Cash")
    # draft | completed. Drafts do not touch stock or customer stats.
    status: Mapped[str] = mapped_column(String(16), default="completed", index=True)
    # Business date of the invoice; may be back-dated. Falls back to created_at.
    sale_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    # Free-text order note. Deliberately NOT printed on the customer invoice.
    note: Mapped[str] = mapped_column(Text, default="")
    # Post-sale Google review tracking (none | pending | requested | done | skipped).
    google_review_status: Mapped[str] = mapped_column(
        String(16), default="none", index=True
    )
    google_review_requested_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    google_review_marked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    google_review_note: Mapped[str] = mapped_column(String(255), default="")
    sold_by_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id"), nullable=True
    )
    # Salesperson credited with the sale (may differ from the cashier).
    sales_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id"), nullable=True, index=True
    )

    customer: Mapped[Customer | None] = relationship()
    sold_by: Mapped[Employee | None] = relationship(foreign_keys=[sold_by_employee_id])
    sales_person: Mapped[Employee | None] = relationship(
        foreign_keys=[sales_employee_id]
    )
    lines: Mapped[list["PosSaleLine"]] = relationship(
        back_populates="sale", cascade="all, delete-orphan"
    )

    @property
    def customer_name(self) -> str | None:
        return self.customer.name if self.customer else None

    @property
    def customer_phone(self) -> str | None:
        return self.customer.phone if self.customer else None

    @property
    def sold_by_name(self) -> str | None:
        return self.sold_by.name if self.sold_by else None

    @property
    def sales_person_name(self) -> str | None:
        return self.sales_person.name if self.sales_person else None

    @property
    def items_count(self) -> int:
        return sum(line.qty for line in self.lines)


class PosSaleLine(Base):
    __tablename__ = "pos_sale_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sale_id: Mapped[int] = mapped_column(
        ForeignKey("pos_sales.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # NULL product_id marks a free-text / ad-hoc line item added at the counter.
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id"), nullable=True
    )
    variant_id: Mapped[int | None] = mapped_column(
        ForeignKey("product_variants.id"), nullable=True
    )
    product_name: Mapped[str] = mapped_column(String(255), nullable=False)
    size: Mapped[str] = mapped_column(String(60), default="One Size")
    qty: Mapped[int] = mapped_column(Integer, default=1)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"))
    tax_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("0"))
    discount_type: Mapped[str] = mapped_column(String(16), default="fixed")
    discount_value: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0")
    )
    discount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    line_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    # Portion of qty actually deducted from stock (0 for out-of-stock/custom).
    stock_qty: Mapped[int] = mapped_column(Integer, default=0)
    # Total quantity already returned against this line.
    returned_qty: Mapped[int] = mapped_column(Integer, default=0)

    sale: Mapped[PosSale] = relationship(back_populates="lines")


class Purchase(Base, TimestampMixin):
    """A vendor purchase recorded against the shop.

    Categories: ``store`` (stock/shop supplies), ``assets`` (equipment/fixtures)
    and ``miscellaneous``. Status lifecycle is kept simple so purchases can be
    recorded as drafts, marked pending/paid, or cancelled.
    """

    __tablename__ = "purchases"
    __table_args__ = (
        Index("ix_purchases_shop_date", "shop_id", "purchase_date"),
        Index("ix_purchases_shop_status", "shop_id", "status"),
        Index("ix_purchases_shop_category", "shop_id", "category"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reference: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    vendor_name: Mapped[str] = mapped_column(String(160), nullable=False)
    vendor_phone: Mapped[str | None] = mapped_column(String(24), nullable=True)
    # store | assets | miscellaneous
    category: Mapped[str] = mapped_column(String(24), default="store", index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    bill_number: Mapped[str] = mapped_column(String(64), default="")
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    # paid | pending | cancelled | draft
    status: Mapped[str] = mapped_column(String(16), default="draft", index=True)
    purchase_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    payment_method: Mapped[str] = mapped_column(String(24), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    created_by_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), nullable=True
    )


class SalesTarget(Base, TimestampMixin):
    """Monthly revenue target for a salesperson (one row per employee/month)."""

    __tablename__ = "sales_targets"
    __table_args__ = (
        UniqueConstraint("shop_id", "employee_id", "period", name="uq_sales_target"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    employee_id: Mapped[int] = mapped_column(
        ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # YYYY-MM
    period: Mapped[str] = mapped_column(String(7), nullable=False, index=True)
    target_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))


class PosSetting(Base, TimestampMixin):
    """Per-shop POS policy switches."""

    __tablename__ = "pos_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    # When false, refunds must be issued as store credit instead of cash.
    allow_cash_refund: Mapped[bool] = mapped_column(Boolean, default=False)
    # Hide products with no in-stock variants from the public storefront.
    hide_out_of_stock_online: Mapped[bool] = mapped_column(Boolean, default=False)
    # When true (default), the MRP already includes tax and the tax component is
    # extracted from the product's tax rate. When false, tax is added on top of
    # the price (tax-exclusive).
    tax_inclusive: Mapped[bool] = mapped_column(Boolean, default=True)
    # Customer-facing return/exchange policy printed on invoice PDFs.
    return_policy_message: Mapped[str] = mapped_column(String(500), default="")
    # Number of days after purchase during which an exchange is allowed.
    exchange_days: Mapped[int] = mapped_column(Integer, default=0)


class PosReturn(Base, TimestampMixin):
    """A customer return with refund, store credit or exchange settlement."""

    __tablename__ = "pos_returns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reference: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sale_id: Mapped[int] = mapped_column(
        ForeignKey("pos_sales.id", ondelete="CASCADE"), nullable=False, index=True
    )
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id"), nullable=True
    )
    # refund | credit_note | exchange
    resolution: Mapped[str] = mapped_column(String(16), nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    refund_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    credit_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    credit_note_reference: Mapped[str | None] = mapped_column(String(24), nullable=True)
    exchange_sale_id: Mapped[int | None] = mapped_column(
        ForeignKey("pos_sales.id"), nullable=True
    )
    reason: Mapped[str] = mapped_column(String(255), default="")
    note: Mapped[str] = mapped_column(Text, default="")
    processed_by_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id"), nullable=True
    )

    exchange_sale: Mapped[PosSale | None] = relationship(
        foreign_keys=[exchange_sale_id]
    )
    lines: Mapped[list["PosReturnLine"]] = relationship(
        back_populates="return_record", cascade="all, delete-orphan"
    )

    @property
    def exchange_reference(self) -> str | None:
        return self.exchange_sale.reference if self.exchange_sale else None


class PosReturnLine(Base):
    __tablename__ = "pos_return_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    return_id: Mapped[int] = mapped_column(
        ForeignKey("pos_returns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sale_line_id: Mapped[int | None] = mapped_column(
        ForeignKey("pos_sale_lines.id"), nullable=True
    )
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id"), nullable=True
    )
    variant_id: Mapped[int | None] = mapped_column(
        ForeignKey("product_variants.id"), nullable=True
    )
    product_name: Mapped[str] = mapped_column(String(255), nullable=False)
    size: Mapped[str] = mapped_column(String(60), default="One Size")
    qty: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"))
    line_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))

    return_record: Mapped[PosReturn] = relationship(back_populates="lines")


class ImportBatch(Base, TimestampMixin):
    __tablename__ = "import_batches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(24), nullable=False)
    filename: Mapped[str] = mapped_column(String(255), default="")
    dry_run: Mapped[bool] = mapped_column(Boolean, default=False)
    report: Mapped[dict] = mapped_column(JSON, default=dict)


# ---------------------------------------------------------------------------
# Phase E — E-commerce storefront orders
# ---------------------------------------------------------------------------


class StoreOrder(Base, TimestampMixin):
    """Guest storefront order (header). Split into per-shop groups."""

    __tablename__ = "store_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reference: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    customer_name: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    address_line1: Mapped[str] = mapped_column(String(255), default="")
    city: Mapped[str] = mapped_column(String(120), default="")
    state: Mapped[str] = mapped_column(String(120), default="")
    pincode: Mapped[str] = mapped_column(String(20), default="")
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    discount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    delivery_fee: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    tax: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    promotion_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    # created | paid | cancelled | returned
    status: Mapped[str] = mapped_column(String(24), default="created", index=True)
    payment_status: Mapped[str] = mapped_column(String(24), default="pending")
    idempotency_key: Mapped[str | None] = mapped_column(
        String(64), nullable=True, unique=True
    )

    seller_orders: Mapped[list["StoreSellerOrder"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )
    events: Mapped[list["StoreOrderEvent"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )


class StoreSellerOrder(Base, TimestampMixin):
    """One fulfilment slice of a storefront order (single shop)."""

    __tablename__ = "store_seller_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("store_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # delivery | pickup
    fulfilment: Mapped[str] = mapped_column(String(16), default="delivery")
    status: Mapped[str] = mapped_column(String(24), default="created")
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    discount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    delivery_fee: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    tax: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))

    order: Mapped[StoreOrder] = relationship(back_populates="seller_orders")
    shop: Mapped[Shop] = relationship()
    lines: Mapped[list["StoreOrderLine"]] = relationship(
        back_populates="seller_order", cascade="all, delete-orphan"
    )


class StoreOrderLine(Base):
    __tablename__ = "store_order_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    seller_order_id: Mapped[int] = mapped_column(
        ForeignKey("store_seller_orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id"), nullable=True
    )
    variant_id: Mapped[int | None] = mapped_column(
        ForeignKey("product_variants.id"), nullable=True
    )
    product_name: Mapped[str] = mapped_column(String(255), nullable=False)
    size: Mapped[str] = mapped_column(String(60), default="One Size")
    qty: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"))
    line_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))

    seller_order: Mapped[StoreSellerOrder] = relationship(back_populates="lines")


class StoreOrderEvent(Base):
    __tablename__ = "store_order_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("store_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    event: Mapped[str] = mapped_column(String(32), nullable=False)
    message: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    order: Mapped[StoreOrder] = relationship(back_populates="events")


class StoreCart(Base, TimestampMixin):
    """Guest storefront cart keyed by an opaque client-held token."""

    __tablename__ = "store_carts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)

    items: Mapped[list["StoreCartItem"]] = relationship(
        back_populates="cart", cascade="all, delete-orphan"
    )


class StoreCartItem(Base):
    __tablename__ = "store_cart_items"
    __table_args__ = (
        UniqueConstraint("cart_id", "product_id", "size", name="uq_store_cart_line"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    cart_id: Mapped[str] = mapped_column(
        ForeignKey("store_carts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False
    )
    size: Mapped[str] = mapped_column(String(60), default="One Size")
    qty: Mapped[int] = mapped_column(Integer, default=1)

    cart: Mapped[StoreCart] = relationship(back_populates="items")


class Promotion(Base, TimestampMixin):
    """Checkout promotion code (percentage or fixed)."""

    __tablename__ = "promotions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(String(255), default="")
    discount_type: Mapped[str] = mapped_column(String(16), default="percentage")
    value: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"))
    min_subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    starts_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    ends_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    max_uses: Mapped[int | None] = mapped_column(Integer, nullable=True)
    used_count: Mapped[int] = mapped_column(Integer, default=0)
    priority: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(16), default="active", index=True)
    # NULL = platform-wide; otherwise scoped to one shop.
    shop_id: Mapped[str | None] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=True, index=True
    )


# ---------------------------------------------------------------------------
# Phase A — shared foundation
# ---------------------------------------------------------------------------


class SellerLocation(Base, TimestampMixin):
    """A physical fulfilment location for a seller.

    For the MVP a ``Shop`` acts as the seller account; locations hang off it so
    inventory, POS registers and fulfilment can be scoped per location.
    """

    __tablename__ = "seller_locations"
    __table_args__ = (
        UniqueConstraint("shop_id", "name", name="uq_locations_shop_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    address_line1: Mapped[str] = mapped_column(String(255), default="")
    address_line2: Mapped[str] = mapped_column(String(255), default="")
    city: Mapped[str] = mapped_column(String(120), default="")
    state: Mapped[str] = mapped_column(String(120), default="")
    postal_code: Mapped[str] = mapped_column(String(20), default="")
    country: Mapped[str] = mapped_column(String(120), default="India")
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Kolkata")
    # e.g. ["pickup", "ship_from_store"]
    fulfillment_options: Mapped[list] = mapped_column(JSON, default=list)
    allow_negative_stock: Mapped[bool] = mapped_column(Boolean, default=False)
    adjustment_approval_threshold: Mapped[int] = mapped_column(Integer, default=10)
    low_stock_threshold: Mapped[int] = mapped_column(Integer, default=3)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    shop: Mapped[Shop] = relationship()


class AuditEvent(Base):
    """Immutable audit trail entry (FR-X-3). Append-only, no updated_at."""

    __tablename__ = "audit_events"
    __table_args__ = (Index("ix_audit_entity", "entity_type", "entity_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    actor_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(64), nullable=False)
    before: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    after: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class EventOutbox(Base, TimestampMixin):
    """Transactional outbox for async, idempotent cross-boundary events (FR-X-4)."""

    __tablename__ = "event_outbox"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    topic: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    # pending | processing | done | failed | dlq
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    idempotency_key: Mapped[str | None] = mapped_column(
        String(128), nullable=True, unique=True
    )
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)


class IdempotencyKey(Base, TimestampMixin):
    """Dedupes client-supplied mutating requests (FR-X-4)."""

    __tablename__ = "idempotency_keys"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    scope: Mapped[str] = mapped_column(String(64), default="")
    # in_progress | completed | failed
    status: Mapped[str] = mapped_column(String(16), default="in_progress")
    response: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class SizeTaxonomy(Base, TimestampMixin):
    """Normalised kids size system + label→canonical mapping (FR-X-5)."""

    __tablename__ = "size_taxonomy"
    __table_args__ = (
        UniqueConstraint("size_system", "label", name="uq_size_system_label"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    size_system: Mapped[str] = mapped_column(String(32), nullable=False)
    label: Mapped[str] = mapped_column(String(32), nullable=False)
    canonical_code: Mapped[str] = mapped_column(String(32), nullable=False)
    age_min_months: Mapped[int] = mapped_column(Integer, default=0)
    age_max_months: Mapped[int] = mapped_column(Integer, default=0)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class FeatureFlag(Base, TimestampMixin):
    """Simple feature flags for phased rollout (e.g. external channels)."""

    __tablename__ = "feature_flags"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    description: Mapped[str] = mapped_column(String(255), default="")


# ---------------------------------------------------------------------------
# Phase B — seller onboarding & workspace
# ---------------------------------------------------------------------------


class SellerProfile(Base, TimestampMixin):
    """Business profile for a seller (1:1 with ``Shop`` for the MVP)."""

    __tablename__ = "seller_profiles"

    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), primary_key=True
    )
    business_name: Mapped[str] = mapped_column(String(160), nullable=False)
    # store | multi_location | brand | combination
    business_type: Mapped[str] = mapped_column(String(32), default="store")
    contact_email: Mapped[str] = mapped_column(String(255), nullable=False)
    contact_phone: Mapped[str] = mapped_column(String(32), default="")
    legal_entity_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    description: Mapped[str] = mapped_column(String(500), default="")
    # pending | active | suspended
    status: Mapped[str] = mapped_column(String(16), default="pending")
    # unverified | verified | tbd
    payout_status: Mapped[str] = mapped_column(String(16), default="unverified")

    shop: Mapped[Shop] = relationship()


class PayoutProfile(Base, TimestampMixin):
    """Payout & tax placeholders (FR-SO-3). Only masked account numbers stored."""

    __tablename__ = "payout_profiles"

    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), primary_key=True
    )
    # bank | upi
    method: Mapped[str] = mapped_column(String(16), default="bank")
    account_name: Mapped[str] = mapped_column(String(160), default="")
    account_number_masked: Mapped[str] = mapped_column(String(32), default="")
    ifsc: Mapped[str] = mapped_column(String(16), default="")
    upi_id: Mapped[str] = mapped_column(String(120), default="")
    gstin: Mapped[str] = mapped_column(String(20), default="")
    # unverified | verified | tbd
    verification_status: Mapped[str] = mapped_column(String(16), default="unverified")


class OnboardingTask(Base, TimestampMixin):
    """Progress/gating tasks for a seller (FR-SO-5)."""

    __tablename__ = "onboarding_tasks"
    __table_args__ = (
        UniqueConstraint("shop_id", "key", name="uq_onboarding_shop_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    key: Mapped[str] = mapped_column(String(32), nullable=False)
    label: Mapped[str] = mapped_column(String(120), default="")
    # pending | done | blocked
    status: Mapped[str] = mapped_column(String(16), default="pending")
    blocked_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


# ---------------------------------------------------------------------------
# Phase C — catalog & product information
# ---------------------------------------------------------------------------


class ProductImage(Base, TimestampMixin):
    __tablename__ = "product_images"
    __table_args__ = (
        UniqueConstraint("product_id", "position", name="uq_product_image_position"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    url: Mapped[str] = mapped_column(String(1024), nullable=False)
    alt: Mapped[str] = mapped_column(String(255), default="")
    position: Mapped[int] = mapped_column(Integer, default=0)
    # gallery | size_chart
    kind: Mapped[str] = mapped_column(String(16), default="gallery")

    product: Mapped[Product] = relationship(back_populates="images")


class MediaAsset(Base, TimestampMixin):
    """Shop-level reusable image library.

    Assets are stored in the database so an uploaded image (for example a size
    chart) can be attached to many products without depending on an ephemeral
    server filesystem.
    """

    __tablename__ = "media_assets"
    __table_args__ = (Index("ix_media_assets_shop_sha", "shop_id", "sha256"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    filename: Mapped[str] = mapped_column(String(255), default="")
    content_type: Mapped[str] = mapped_column(String(64), default="image/jpeg")
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    sha256: Mapped[str] = mapped_column(String(64), default="")
    alt: Mapped[str] = mapped_column(String(255), default="")
    # db | s3 (S3-compatible object storage, e.g. a Railway bucket)
    storage_backend: Mapped[str] = mapped_column(String(16), default="db")
    storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)


class ChannelListing(Base, TimestampMixin):
    """Canonical product + per-channel overrides (FR-CAT-3)."""

    __tablename__ = "channel_listings"
    __table_args__ = (
        UniqueConstraint("product_id", "channel", name="uq_channel_listing"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # kidone | amazon | flipkart | myntra
    channel: Mapped[str] = mapped_column(String(32), default="kidone")
    # draft | published | rejected | error
    status: Mapped[str] = mapped_column(String(16), default="draft")
    overrides: Mapped[dict] = mapped_column(JSON, default=dict)
    external_listing_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_synced_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    error: Mapped[str | None] = mapped_column(String(255), nullable=True)

    product: Mapped[Product] = relationship(back_populates="channel_listings")


class ChannelConnection(Base, TimestampMixin):
    """Per-shop connection to an external marketplace (FR-EC-8, P1).

    Connections are gated by feature flags; credentials are never stored here —
    only a non-sensitive account reference for the marketplace seller account.
    """

    __tablename__ = "channel_connections"
    __table_args__ = (
        UniqueConstraint("shop_id", "channel", name="uq_channel_connection"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # amazon | flipkart | myntra
    channel: Mapped[str] = mapped_column(String(32), nullable=False)
    # disconnected | connected | error
    status: Mapped[str] = mapped_column(String(16), default="disconnected")
    account_ref: Mapped[str] = mapped_column(String(120), default="")
    auto_publish: Mapped[bool] = mapped_column(Boolean, default=False)
    last_sync_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_error: Mapped[str | None] = mapped_column(String(255), nullable=True)

    shop: Mapped[Shop] = relationship()


class ChannelSyncLog(Base):
    """Audit trail for channel listing publishes/sync attempts (FR-EC-8)."""

    __tablename__ = "channel_sync_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    channel: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    # publish | unpublish | health | resync
    action: Mapped[str] = mapped_column(String(24), nullable=False)
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"), nullable=True
    )
    # ok | failed
    status: Mapped[str] = mapped_column(String(16), default="ok")
    message: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class ModerationReview(Base):
    __tablename__ = "moderation_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # approved | rejected
    state: Mapped[str] = mapped_column(String(16), nullable=False)
    reviewer_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reason: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# ---------------------------------------------------------------------------
# Phase D — omnichannel POS & inventory
# ---------------------------------------------------------------------------


class StockLevel(Base, TimestampMixin):
    """Materialised on-hand/reserved per variant per location (derived from ledger)."""

    __tablename__ = "stock_levels"
    __table_args__ = (
        UniqueConstraint("variant_id", "location_id", name="uq_stock_variant_location"),
        Index("ix_stock_level_location", "location_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    location_id: Mapped[int] = mapped_column(
        ForeignKey("seller_locations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    on_hand: Mapped[int] = mapped_column(Integer, default=0)
    reserved: Mapped[int] = mapped_column(Integer, default=0)
    damaged: Mapped[int] = mapped_column(Integer, default=0)
    in_transit: Mapped[int] = mapped_column(Integer, default=0)

    @property
    def available(self) -> int:
        return self.on_hand - self.reserved


class InventoryLedger(Base):
    """Append-only inventory events with resulting snapshots (FR-INV-1)."""

    __tablename__ = "inventory_ledger"
    __table_args__ = (Index("ix_ledger_variant_location", "variant_id", "location_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    location_id: Mapped[int] = mapped_column(
        ForeignKey("seller_locations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # opening | receipt | sale | reservation | release | adjustment | transfer | damage | return
    event_type: Mapped[str] = mapped_column(String(24), nullable=False)
    qty_delta: Mapped[int] = mapped_column(Integer, default=0)
    reserved_delta: Mapped[int] = mapped_column(Integer, default=0)
    on_hand_after: Mapped[int] = mapped_column(Integer, default=0)
    reserved_after: Mapped[int] = mapped_column(Integer, default=0)
    available_after: Mapped[int] = mapped_column(Integer, default=0)
    reason: Mapped[str] = mapped_column(String(255), default="")
    actor_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    ref_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    ref_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Reservation(Base, TimestampMixin):
    """Temporary hold on available stock (FR-INV-2)."""

    __tablename__ = "reservations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    location_id: Mapped[int] = mapped_column(
        ForeignKey("seller_locations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    qty: Mapped[int] = mapped_column(Integer, nullable=False)
    # web | pos
    origin: Mapped[str] = mapped_column(String(8), default="web")
    # active | released | consumed | expired
    status: Mapped[str] = mapped_column(String(16), default="active", index=True)
    order_ref: Mapped[str | None] = mapped_column(String(64), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class Segment(Base, TimestampMixin):
    """A saved audience definition (customers or leads) for marketing."""

    __tablename__ = "segments"
    __table_args__ = (UniqueConstraint("shop_id", "name", name="uq_segment_shop_name"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(String(255), default="")
    # customers | leads
    audience: Mapped[str] = mapped_column(String(16), default="customers")
    filters: Mapped[dict] = mapped_column(JSON, default=dict)


class Campaign(Base, TimestampMixin):
    """A marketing campaign targeting a segment/audience."""

    __tablename__ = "campaigns"
    __table_args__ = (Index("ix_campaigns_shop_status", "shop_id", "status"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    # whatsapp | sms | email | in-store
    channel: Mapped[str] = mapped_column(String(24), default="whatsapp")
    segment_id: Mapped[int | None] = mapped_column(
        ForeignKey("segments.id", ondelete="SET NULL"), nullable=True
    )
    # Snapshot of the audience definition at creation time.
    audience: Mapped[str] = mapped_column(String(16), default="customers")
    filters: Mapped[dict] = mapped_column(JSON, default=dict)
    message: Mapped[str] = mapped_column(Text, default="")
    offer_code: Mapped[str] = mapped_column(String(40), default="")
    # draft | scheduled | running | completed | cancelled
    status: Mapped[str] = mapped_column(String(24), default="draft", index=True)
    scheduled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    notes: Mapped[str] = mapped_column(Text, default="")
    created_by_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), nullable=True
    )


class CampaignRecipient(Base, TimestampMixin):
    """A materialised audience member and delivery status for a campaign."""

    __tablename__ = "campaign_recipients"
    __table_args__ = (
        Index("ix_campaign_recipients_campaign", "campaign_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id", ondelete="SET NULL"), nullable=True
    )
    lead_id: Mapped[int | None] = mapped_column(
        ForeignKey("leads.id", ondelete="SET NULL"), nullable=True
    )
    name: Mapped[str] = mapped_column(String(255), default="")
    phone: Mapped[str] = mapped_column(String(24), default="")
    email: Mapped[str] = mapped_column(String(255), default="")
    # pending | sent | failed | skipped
    status: Mapped[str] = mapped_column(String(16), default="pending")
    sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    provider_message_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    error: Mapped[str | None] = mapped_column(String(255), nullable=True)
