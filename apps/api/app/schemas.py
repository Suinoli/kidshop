from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

# NOTE: date fields support back-dated invoices; see PosSale.sale_date.

EmailLike = Annotated[
    str,
    StringConstraints(
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
        max_length=255,
        strip_whitespace=True,
        to_lower=True,
    ),
]


class ShopOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    area: str
    distance_km: float
    commission_rate: float
    address: str = ""
    gstin: str = ""
    logo_url: str | None = None


class ShopUpdate(BaseModel):
    name: (
        Annotated[
            str, StringConstraints(min_length=1, max_length=160, strip_whitespace=True)
        ]
        | None
    ) = None
    address: Annotated[str, StringConstraints(max_length=500)] | None = None
    gstin: Annotated[str, StringConstraints(max_length=20)] | None = None
    logo_url: Annotated[str, StringConstraints(max_length=1024)] | None = None

    @field_validator("gstin", mode="after")
    @classmethod
    def _upper_gstin(cls, value: str | None) -> str | None:
        return value.strip().upper() if value is not None else value


class ProductImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    url: str
    alt: str = ""
    position: int = 0
    kind: str = "gallery"


class MediaAssetOut(BaseModel):
    id: int
    shop_id: str
    url: str
    filename: str = ""
    content_type: str = ""
    size_bytes: int = 0
    alt: str = ""


class VariantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    size: str
    barcode: str | None = None
    sku: str | None = None
    stock: int
    raw_qty: int
    unit_price: float
    mrp: float | None = None
    purchase_price: float | None = None
    tax_percent: float | None = None


class TagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    name: str
    category: str
    description: str
    unit_price: float
    mrp: float | None = None
    price_with_tax: float
    tax_percent: float
    discount_percent: float
    purchase_price: float
    is_online: bool
    is_not_for_sale: bool
    status: str
    brand: str = ""
    color: str = ""
    age_range: str = ""
    size_system: str = ""
    fit: str = ""
    material: str = ""
    care: str = ""
    occasion: str = ""
    season: str = ""
    gender: str = "unisex"
    safety_info: str = ""
    moderation_state: str = "approved"
    images: list[ProductImageOut] = []
    variants: list[VariantOut] = []
    tags: list[TagOut] = []


class CustomerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    name: str
    phone: str | None = None
    email: str | None = None
    company: str | None = None
    address_line1: str | None = None
    address_line2: str | None = None
    city: str | None = None
    state: str | None = None
    pincode: str | None = None
    country: str | None = None
    tags: list[str] = []
    notes: str | None = None
    opening_balance: float
    net_balance: float
    credit_limit: float
    discount_percent: float
    visits: int
    orders: int
    total_spend: float
    last_visit: datetime | None = None


class CustomerTagOut(BaseModel):
    tag: str
    count: int


class CustomerSummaryOut(BaseModel):
    total: int
    repeat_rate: float
    new_this_month: int
    avg_spend: float


class CustomerPage(BaseModel):
    items: list[CustomerOut]
    total: int
    limit: int
    offset: int


class ProductPage(BaseModel):
    items: list[ProductOut]
    total: int
    limit: int
    offset: int


class ProductSummaryOut(BaseModel):
    products: int
    units: int
    inventory_value: float


class CustomerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    phone: str | None = None
    email: EmailStr | None = None
    company: str | None = None
    address_line1: str | None = None
    address_line2: str | None = None
    city: str | None = None
    state: str | None = None
    pincode: str | None = None
    country: str | None = None
    notes: str | None = None
    # Accepts a list of tags or a legacy comma-separated string.
    tags: list[str] | str | None = None

    @field_validator("email", mode="before")
    @classmethod
    def _blank_email(cls, value):
        if isinstance(value, str) and not value.strip():
            return None
        return value


class CustomerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    phone: str | None = None
    email: str | None = None
    company: str | None = None
    address_line1: str | None = None
    address_line2: str | None = None
    city: str | None = None
    state: str | None = None
    pincode: str | None = None
    country: str | None = None
    notes: str | None = None
    tags: list[str] | str | None = None


LeadStage = Literal["new", "contacted", "qualified", "converted", "lost"]


class LeadOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    name: str
    phone: str | None = None
    email: str | None = None
    company: str | None = None
    city: str | None = None
    source: str = "manual"
    stage: str = "new"
    notes: str | None = None
    tags: list[str] = []
    assigned_employee_id: int | None = None
    customer_id: int | None = None
    lead_type: str = "shop"
    platform_lead_id: int | None = None
    converted_at: datetime | None = None
    last_contacted_at: datetime | None = None
    created_at: datetime | None = None


class LeadCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    phone: str | None = None
    email: EmailStr | None = None
    company: str | None = Field(default=None, max_length=255)
    city: str | None = Field(default=None, max_length=120)
    source: str = Field(default="manual", max_length=64)
    stage: LeadStage = "new"
    notes: str | None = None
    tags: list[str] | str | None = None
    assigned_employee_id: int | None = None

    @field_validator("email", mode="before")
    @classmethod
    def _blank_email(cls, value):
        if isinstance(value, str) and not value.strip():
            return None
        return value


class LeadUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    phone: str | None = None
    email: str | None = None
    company: str | None = Field(default=None, max_length=255)
    city: str | None = Field(default=None, max_length=120)
    source: str | None = Field(default=None, max_length=64)
    stage: LeadStage | None = None
    notes: str | None = None
    tags: list[str] | str | None = None
    assigned_employee_id: int | None = None


class LeadPage(BaseModel):
    items: list[LeadOut]
    total: int
    limit: int
    offset: int


class LeadSummaryOut(BaseModel):
    total: int
    new: int
    contacted: int
    qualified: int
    converted: int
    lost: int
    without_phone: int = 0


class LeadBulkDeleteOut(BaseModel):
    deleted: int = 0


class LeadSourceOut(BaseModel):
    source: str
    count: int


class LeadConvertOut(BaseModel):
    lead: LeadOut
    customer: CustomerOut


# --- Platform leads (marketplace + credits) ---------------------------------


class PlatformLeadFilter(BaseModel):
    q: str = ""
    gender: str = ""
    income_group: str = ""
    occupation: str = ""
    occupation_level: str = ""
    education_level: str = ""
    ethnicity: str = ""
    primary_language: str = ""
    city: str = ""
    state: str = ""
    pincode: str = ""
    geo_tier: str = ""
    marital_status: str = ""
    age_band: str = ""
    min_age: int | None = None
    max_age: int | None = None
    has_kids: bool | None = None
    purchase_frequency: str = ""
    preferred_channel: str = ""
    preferred_payment: str = ""
    source_kind: str = ""
    min_spend: float | None = None
    max_spend: float | None = None
    min_order_count: int | None = None
    min_lead_score: int | None = None
    min_quality_score: int | None = None
    tag: str = ""
    # Multi-select facet filters: {"languages": ["hindi"], "interests": ["fashion"]}
    facets: dict[str, list[str]] = {}


class PlatformLeadFacetValueOut(BaseModel):
    value: str
    label: str = ""
    count: int = 0


class PlatformLeadFacetsOut(BaseModel):
    total_active: int = 0
    fields: dict[str, list[PlatformLeadFacetValueOut]] = {}
    facets: dict[str, list[PlatformLeadFacetValueOut]] = {}


class PlatformLeadCardOut(BaseModel):
    id: int
    external_ref: str = ""
    display_name: str = ""
    gender: str = "unknown"
    age_years: int | None = None
    age_band: str = ""
    income_group: str = ""
    occupation: str = ""
    occupation_level: str = ""
    education_level: str = ""
    ethnicity: str = ""
    primary_language: str = ""
    city: str = ""
    state: str = ""
    pincode: str = ""
    geo_tier: str = ""
    marital_status: str = ""
    has_kids: bool = False
    kids_count: int = 0
    household_size: int | None = None
    purchase_total_spend: float = 0
    purchase_order_count: int = 0
    purchase_avg_order_value: float = 0
    last_purchase_at: date | None = None
    purchase_frequency: str = ""
    preferred_channel: str = ""
    preferred_payment: str = ""
    lead_score: int = 50
    quality_score: int = 50
    source_kind: str = ""
    source_name: str = ""
    tags: list[str] = []
    facets: dict[str, list[str]] = {}
    phone_hint: str = ""
    email_hint: str = ""
    phone_verified: bool = False
    email_verified: bool = False
    whatsapp_verified: bool = False
    consent_status: str = ""
    consent_channels: dict = {}
    purchased: bool = False


class PlatformLeadPageOut(BaseModel):
    items: list[PlatformLeadCardOut] = []
    total: int = 0
    limit: int = 50
    offset: int = 0
    credits_per_lead: int = 10


class PlatformLeadQuoteIn(BaseModel):
    filters: PlatformLeadFilter = PlatformLeadFilter()
    lead_ids: list[int] = []
    max_leads: int | None = Field(default=None, ge=1, le=5000)


class PlatformLeadQuoteOut(BaseModel):
    total_matching: int = 0
    already_owned: int = 0
    purchasable: int = 0
    credits_per_lead: int = 10
    credits_total: int = 0
    wallet_balance: int = 0


class PlatformLeadPurchaseIn(BaseModel):
    filters: PlatformLeadFilter | None = None
    lead_ids: list[int] = []
    max_leads: int | None = Field(default=None, ge=1, le=5000)


class PlatformLeadPurchaseOut(BaseModel):
    order_id: int
    purchased: int
    skipped_owned: int = 0
    skipped_ineligible: int = 0
    credits_per_lead: int = 10
    credits_spent: int = 0
    balance_after: int = 0
    platform_lead_ids: list[int] = []
    shop_lead_ids: list[int] = []


class PurchasedLeadOut(BaseModel):
    purchase_id: int
    platform_lead_id: int
    shop_lead_id: int | None = None
    name: str = ""
    phone: str | None = None
    email: str | None = None
    whatsapp: str | None = None
    gender: str = ""
    age_years: int | None = None
    age_band: str = ""
    income_group: str = ""
    occupation: str = ""
    education_level: str = ""
    primary_language: str = ""
    city: str = ""
    state: str = ""
    pincode: str = ""
    purchase_total_spend: float = 0
    purchase_order_count: int = 0
    lead_score: int = 50
    source_kind: str = ""
    source_name: str = ""
    consent_channels: dict = {}
    credits_spent: int = 0
    status: str = "active"
    purchased_at: datetime | None = None


class PurchasedLeadPageOut(BaseModel):
    items: list[PurchasedLeadOut] = []
    total: int = 0
    limit: int = 50
    offset: int = 0


class LeadWalletOut(BaseModel):
    shop_id: str
    balance: int = 0
    updated_at: datetime | None = None


class LeadCreditLedgerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    delta: int
    reason: str
    balance_after: int
    ref_type: str = ""
    ref_id: str = ""
    note: str = ""
    created_at: datetime | None = None


class LeadWalletTopupIn(BaseModel):
    credits: int = Field(ge=1, le=100000)
    note: str = Field(default="", max_length=255)


# --- Segments ---------------------------------------------------------------

AudienceType = Literal["customers", "leads"]


class SegmentFilters(BaseModel):
    tags: list[str] = []
    tag_match: Literal["any", "all"] = "any"
    city: str | None = Field(default=None, max_length=120)
    created_within_days: int | None = Field(default=None, ge=1)
    # Customer-specific
    min_total_spend: float | None = Field(default=None, ge=0)
    max_total_spend: float | None = Field(default=None, ge=0)
    min_orders: int | None = Field(default=None, ge=0)
    max_orders: int | None = Field(default=None, ge=0)
    min_visits: int | None = Field(default=None, ge=0)
    dormant_days: int | None = Field(default=None, ge=1)
    # Lead-specific
    stages: list[str] = []
    sources: list[str] = []


class SegmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    name: str
    description: str = ""
    audience: str = "customers"
    filters: dict = {}
    member_count: int = 0
    created_at: datetime | None = None


class SegmentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=255)
    audience: AudienceType = "customers"
    filters: SegmentFilters = SegmentFilters()


class SegmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=255)
    audience: AudienceType | None = None
    filters: SegmentFilters | None = None


class SegmentPreviewIn(BaseModel):
    audience: AudienceType = "customers"
    filters: SegmentFilters = SegmentFilters()
    limit: int = Field(default=10, ge=1, le=100)


class SegmentMemberOut(BaseModel):
    id: int
    name: str
    phone: str | None = None
    email: str | None = None
    city: str | None = None
    tags: list[str] = []
    detail: str = ""
    customer_id: int | None = None


class SegmentPreviewOut(BaseModel):
    total: int
    items: list[SegmentMemberOut] = []


# --- Campaigns --------------------------------------------------------------

CampaignChannel = Literal["whatsapp", "sms", "email", "in-store"]
CampaignStatus = Literal["draft", "scheduled", "running", "completed", "cancelled"]


class CampaignOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    name: str
    channel: str = "whatsapp"
    segment_id: int | None = None
    segment_name: str | None = None
    audience: str = "customers"
    filters: dict = {}
    message: str = ""
    offer_code: str = ""
    status: str = "draft"
    scheduled_at: datetime | None = None
    notes: str = ""
    audience_count: int = 0
    sent_count: int = 0
    pending_count: int = 0
    created_at: datetime | None = None


class CampaignCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    channel: CampaignChannel = "whatsapp"
    segment_id: int | None = None
    audience: AudienceType = "customers"
    filters: SegmentFilters | None = None
    message: str = Field(default="", max_length=2000)
    offer_code: str = Field(default="", max_length=40)
    scheduled_at: datetime | None = None
    notes: str = Field(default="", max_length=1000)


class CampaignUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    channel: CampaignChannel | None = None
    segment_id: int | None = None
    audience: AudienceType | None = None
    filters: SegmentFilters | None = None
    message: str | None = Field(default=None, max_length=2000)
    offer_code: str | None = Field(default=None, max_length=40)
    scheduled_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=1000)
    status: CampaignStatus | None = None


class CampaignRecipientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    campaign_id: int
    customer_id: int | None = None
    lead_id: int | None = None
    name: str = ""
    phone: str = ""
    email: str = ""
    status: str = "pending"
    sent_at: datetime | None = None
    provider_message_id: str | None = None
    error: str | None = None


class CampaignDispatchOut(BaseModel):
    campaign: CampaignOut
    recipients_total: int
    sent: int
    failed: int


# --- Marketing hub: connections, settings, Google reviews, repeat radar ---

MarketingChannel = Literal["whatsapp", "sms"]


class MarketingConnectionUpdate(BaseModel):
    provider: str = Field(default="", max_length=24)
    account_ref: str = Field(default="", max_length=160)
    phone_number: str = Field(default="", max_length=24)
    config: dict = {}
    status: Literal["connected", "disconnected"] = "connected"


class MarketingConnectionOut(BaseModel):
    id: int
    shop_id: str
    channel: str
    provider: str = ""
    status: str = "disconnected"
    account_ref: str = ""
    phone_number: str = ""
    config: dict = {}
    connected: bool = False
    last_tested_at: datetime | None = None
    last_error: str | None = None


class MarketingTestIn(BaseModel):
    to: str = Field(min_length=3, max_length=24)
    message: str = Field(default="ShopKid test message", max_length=1000)


class MarketingTestOut(BaseModel):
    ok: bool
    provider_message_id: str | None = None
    error: str | None = None
    simulated: bool = False


class MarketingSettingOut(BaseModel):
    shop_id: str
    google_review_link: str = ""
    google_message_template: str = ""
    google_default_channel: str = "whatsapp"
    rebuy_recurrence_days: int = 365
    rebuy_first_lead_days: int = 25
    rebuy_second_lead_days: int = 14
    rebuy_default_channel: str = "whatsapp"
    rebuy_message_template: str = ""


class MarketingSettingUpdate(BaseModel):
    google_review_link: str | None = Field(default=None, max_length=500)
    google_message_template: str | None = Field(default=None, max_length=2000)
    google_default_channel: MarketingChannel | None = None
    rebuy_recurrence_days: int | None = Field(default=None, ge=7, le=1825)
    rebuy_first_lead_days: int | None = Field(default=None, ge=0, le=180)
    rebuy_second_lead_days: int | None = Field(default=None, ge=0, le=180)
    rebuy_default_channel: MarketingChannel | None = None
    rebuy_message_template: str | None = Field(default=None, max_length=2000)


class GoogleReviewOut(BaseModel):
    sale_id: int
    reference: str
    customer_id: int | None = None
    customer_name: str = ""
    customer_phone: str = ""
    sale_date: date | None = None
    total: float = 0
    status: str = "pending"
    requested_at: datetime | None = None
    marked_at: datetime | None = None
    note: str = ""


class GoogleReviewUpdate(BaseModel):
    status: Literal["pending", "requested", "done", "skipped"]
    note: str | None = Field(default=None, max_length=255)


class GoogleReviewSendIn(BaseModel):
    channel: MarketingChannel | None = None
    message: str | None = Field(default=None, max_length=2000)
    sale_ids: list[int] = []


class GoogleReviewSendDetail(BaseModel):
    sale_id: int
    customer_name: str = ""
    status: str
    error: str | None = None


class GoogleReviewSendOut(BaseModel):
    sent: int
    failed: int
    skipped: int
    details: list[GoogleReviewSendDetail] = []


class RebuyPredictionOut(BaseModel):
    customer_id: int
    customer_name: str = ""
    phone: str = ""
    product_id: int | None = None
    product_key: str
    product_name: str = ""
    last_purchase_date: date
    predicted_date: date
    first_due_date: date
    second_due_date: date
    first_sent_at: datetime | None = None
    second_sent_at: datetime | None = None
    first_scheduled_for: datetime | None = None
    second_scheduled_for: datetime | None = None
    status: str = "upcoming"
    days_until: int = 0


class RebuyReminderIn(BaseModel):
    customer_id: int
    product_key: str = Field(min_length=1, max_length=160)
    predicted_date: date
    stage: Literal["first", "second"]
    channel: MarketingChannel | None = None
    message: str | None = Field(default=None, max_length=2000)
    scheduled_for: datetime | None = None


class RebuyReminderOut(BaseModel):
    id: int | None = None
    ok: bool = True
    status: str = "sent"
    provider_message_id: str | None = None
    error: str | None = None
    simulated: bool = False


class EmployeeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    name: str
    email: str
    phone: str
    role: str
    permissions: list[str]
    status: str
    has_passcode: bool = False


class EmployeeCreate(BaseModel):
    name: str = Field(min_length=2)
    email: EmailLike
    phone: str = ""
    role: str
    permissions: list[str] = Field(default_factory=list)
    # Optional initial password. When supplied the account is created active so
    # the user can sign in immediately (POS user management).
    password: str | None = Field(default=None, min_length=6, max_length=128)
    # Optional 4-8 digit POS screen-lock passcode.
    passcode: str | None = Field(default=None, pattern=r"^\d{4,8}$")


class EmployeeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    email: EmailLike | None = None
    phone: str | None = Field(default=None, max_length=32)
    role: str | None = None
    permissions: list[str] | None = None
    status: Literal["active", "invited", "disabled"] | None = None
    passcode: str | None = Field(default=None, pattern=r"^\d{4,8}$")


class PasswordResetIn(BaseModel):
    password: str = Field(min_length=6, max_length=128)


class LoginIn(BaseModel):
    email: EmailLike
    password: str = Field(min_length=6)


class UnlockIn(BaseModel):
    passcode: str = Field(min_length=1, max_length=128)


class UnlockOut(BaseModel):
    ok: bool


class TokenOut(BaseModel):
    token: str
    employee: EmployeeOut


class AssistedOrderCreate(BaseModel):
    product_id: int
    referring_shop_id: str
    customer_id: int | None = None


class AssistedOrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    reference: str
    product_id: int
    product_name: str
    owning_shop_id: str
    referring_shop_id: str
    fulfilment_shop_id: str
    seller_of_record_shop_id: str
    price: float
    commission_rate: float
    commission_amount: float
    commission_paid_by_shop_id: str
    customer_id: int | None
    status: str


class PosSaleLineIn(BaseModel):
    # Either a catalogue product (product_id) or a free-text custom item.
    product_id: int | None = None
    product_name: str | None = Field(default=None, max_length=255)
    size: str = Field(default="One Size", max_length=60)
    qty: int = Field(ge=1)
    unit_price: float | None = Field(default=None, ge=0)
    # Optional per-line tax override (useful when the product has no tax rate).
    tax_percent: float | None = Field(default=None, ge=0, le=100)
    discount_type: Literal["fixed", "percentage"] = "fixed"
    discount_value: float = Field(default=0, ge=0)
    # Allow selling when stock is insufficient (out-of-stock / oversell).
    allow_oversell: bool = False

    @model_validator(mode="after")
    def _validate_custom_item(self):
        if self.product_id is None:
            if not (self.product_name or "").strip():
                raise ValueError("Custom items need a product_name")
            if self.unit_price is None:
                raise ValueError("Custom items need a unit_price")
        return self


class PosSalePaymentIn(BaseModel):
    method: str = Field(min_length=1, max_length=24)
    amount: float = Field(gt=0)


class PosSaleCreate(BaseModel):
    customer_id: int | None = None
    # Staff member who gets credit for the sale.
    sales_employee_id: int | None = None
    payment_method: str = Field(default="Cash", min_length=1, max_length=24)
    discount: float = Field(default=0, ge=0)
    discount_type: Literal["fixed", "percentage"] = "fixed"
    discount_value: float | None = Field(default=None, ge=0)
    # Fallback tax rate for ad-hoc/custom lines only. Catalogue lines use the
    # product's own tax_percent.
    tax_percent: float = Field(default=0, ge=0, le=100)
    payments: list[PosSalePaymentIn] = Field(default_factory=list)
    # Invoice can be created/edit for a past business date.
    sale_date: date | None = None
    # Order note; intentionally excluded from the customer-facing invoice.
    note: str = Field(default="", max_length=2000)
    # Save as a draft (no stock/customer impact) or complete the sale.
    status: Literal["draft", "completed"] = "completed"
    items: list[PosSaleLineIn] = Field(min_length=1)


class PosSaleLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    product_id: int | None
    variant_id: int | None
    product_name: str
    size: str
    qty: int
    unit_price: float
    tax_percent: float = 0
    discount_type: str = "fixed"
    discount_value: float = 0
    discount: float = 0
    line_total: float
    returned_qty: int = 0


class PosSaleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    reference: str
    shop_id: str
    customer_id: int | None
    customer_name: str | None = None
    customer_phone: str | None = None
    subtotal: float
    discount: float
    discount_type: str = "fixed"
    discount_value: float = 0
    tag_discount: float = 0
    tag_discounts: list[dict] = []
    payments: list[dict] = []
    tax: float
    total: float
    payment_method: str
    sale_date: date | None = None
    note: str = ""
    google_review_status: str = "none"
    google_review_requested_at: datetime | None = None
    google_review_marked_at: datetime | None = None
    google_review_note: str = ""
    status: str = "completed"
    sold_by_employee_id: int | None = None
    sold_by_name: str | None = None
    sales_employee_id: int | None = None
    sales_person_name: str | None = None
    created_at: datetime
    items_count: int
    lines: list[PosSaleLineOut] = []


class TeamSalesSummaryOut(BaseModel):
    employee_id: int
    name: str
    role: str
    orders: int
    revenue: float
    target_amount: float
    achieved_percent: float
    period: str


class SalesTargetIn(BaseModel):
    employee_id: int
    period: str = Field(pattern=r"^\d{4}-\d{2}$")
    target_amount: float = Field(ge=0)


class SalesTargetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    employee_id: int
    period: str
    target_amount: float


class PosSettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    shop_id: str
    allow_cash_refund: bool
    hide_out_of_stock_online: bool = False
    tax_inclusive: bool = True
    return_policy_message: str = ""
    exchange_days: int = 0


class PosSettingUpdate(BaseModel):
    allow_cash_refund: bool = False
    hide_out_of_stock_online: bool = False
    tax_inclusive: bool = True
    return_policy_message: str = Field(default="", max_length=500)
    exchange_days: int = Field(default=0, ge=0, le=365)


class PosReturnLineIn(BaseModel):
    line_id: int
    qty: int = Field(ge=1)


class PosReturnCreate(BaseModel):
    lines: list[PosReturnLineIn] = Field(min_length=1)
    resolution: Literal["refund", "credit_note", "exchange"]
    # Replacement items when resolution == "exchange".
    exchange_items: list[PosSaleLineIn] = Field(default_factory=list)
    reason: str = Field(default="", max_length=255)
    note: str = Field(default="", max_length=2000)


class PosReturnLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    sale_line_id: int | None
    product_id: int | None
    variant_id: int | None
    product_name: str
    size: str
    qty: int
    unit_price: float
    line_total: float


class PosReturnOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    reference: str
    shop_id: str
    sale_id: int
    customer_id: int | None
    resolution: str
    total: float
    refund_amount: float
    credit_amount: float
    credit_note_reference: str | None
    exchange_sale_id: int | None
    exchange_reference: str | None = None
    reason: str
    note: str
    created_at: datetime
    lines: list[PosReturnLineOut] = []


class PosSalePage(BaseModel):
    items: list[PosSaleOut]
    total: int
    limit: int
    offset: int
    # Sum of invoice totals across the whole filtered range (not just page).
    total_value: float = 0


class ImportErrorItem(BaseModel):
    row: int
    message: str


class ImportReport(BaseModel):
    kind: str
    shop_id: str
    filename: str = ""
    dry_run: bool = False
    rows_read: int = 0
    created: int = 0
    updated: int = 0
    skipped: int = 0
    errors: list[ImportErrorItem] = []
    details: dict[str, int] = {}


class ImportBatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    kind: str
    filename: str
    dry_run: bool
    report: dict
    created_at: datetime


# --- Phase A ops schemas ---------------------------------------------------


class AuditEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str | None = None
    actor_id: int | None = None
    action: str
    entity_type: str
    entity_id: str
    before: dict | None = None
    after: dict | None = None
    reason: str | None = None
    created_at: datetime


class EventOutboxOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    topic: str
    payload: dict
    status: str
    attempts: int
    idempotency_key: str | None = None
    last_error: str | None = None
    created_at: datetime


class SizeTaxonomyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    size_system: str
    label: str
    canonical_code: str
    age_min_months: int
    age_max_months: int
    sort_order: int


class FeatureFlagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    key: str
    enabled: bool
    description: str


class FeatureFlagUpdateIn(BaseModel):
    enabled: bool


# --- Phase B seller onboarding schemas -------------------------------------

BusinessType = Literal["store", "multi_location", "brand", "combination"]
FulfillmentOption = Literal["pickup", "ship_from_store"]


class SellerProfileIn(BaseModel):
    business_name: Annotated[
        str, StringConstraints(min_length=1, max_length=160, strip_whitespace=True)
    ]
    business_type: BusinessType = "store"
    contact_email: EmailLike
    contact_phone: Annotated[str, StringConstraints(max_length=32)] = ""
    legal_entity_id: Annotated[str, StringConstraints(max_length=64)] | None = None
    description: Annotated[str, StringConstraints(max_length=500)] = ""


class SellerProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    shop_id: str
    business_name: str
    business_type: str
    contact_email: str
    contact_phone: str
    legal_entity_id: str | None = None
    description: str
    status: str
    payout_status: str
    created_at: datetime
    updated_at: datetime


class SellerRegisterIn(BaseModel):
    business_name: Annotated[
        str, StringConstraints(min_length=1, max_length=160, strip_whitespace=True)
    ]
    business_type: BusinessType = "store"
    owner_name: Annotated[
        str, StringConstraints(min_length=2, max_length=160, strip_whitespace=True)
    ]
    contact_email: EmailLike
    contact_phone: Annotated[str, StringConstraints(max_length=32)] = ""
    password: Annotated[str, StringConstraints(min_length=6, max_length=128)]
    city: Annotated[str, StringConstraints(max_length=120)] = ""
    state: Annotated[str, StringConstraints(max_length=120)] = ""
    postal_code: Annotated[str, StringConstraints(max_length=20)] = ""


class LocationIn(BaseModel):
    name: Annotated[
        str, StringConstraints(min_length=1, max_length=160, strip_whitespace=True)
    ]
    address_line1: Annotated[str, StringConstraints(max_length=255)] = ""
    address_line2: Annotated[str, StringConstraints(max_length=255)] = ""
    city: Annotated[str, StringConstraints(min_length=1, max_length=120)] = ""
    state: Annotated[str, StringConstraints(max_length=120)] = ""
    postal_code: Annotated[str, StringConstraints(min_length=1, max_length=20)] = ""
    country: Annotated[str, StringConstraints(max_length=120)] = "India"
    timezone: str = "Asia/Kolkata"
    fulfillment_options: list[FulfillmentOption] = ["pickup", "ship_from_store"]
    allow_negative_stock: bool = False
    adjustment_approval_threshold: int = Field(default=10, ge=0)

    @field_validator("timezone")
    @classmethod
    def _valid_iana_timezone(cls, value: str) -> str:
        from zoneinfo import ZoneInfo

        try:
            ZoneInfo(value)
        except Exception as exc:  # noqa: BLE001
            raise ValueError(f"Invalid IANA timezone: {value}") from exc
        return value


class LocationUpdate(BaseModel):
    name: Annotated[str, StringConstraints(min_length=1, max_length=160)] | None = None
    address_line1: Annotated[str, StringConstraints(max_length=255)] | None = None
    address_line2: Annotated[str, StringConstraints(max_length=255)] | None = None
    city: Annotated[str, StringConstraints(max_length=120)] | None = None
    state: Annotated[str, StringConstraints(max_length=120)] | None = None
    postal_code: Annotated[str, StringConstraints(max_length=20)] | None = None
    country: Annotated[str, StringConstraints(max_length=120)] | None = None
    timezone: str | None = None
    fulfillment_options: list[FulfillmentOption] | None = None
    allow_negative_stock: bool | None = None
    adjustment_approval_threshold: int | None = Field(default=None, ge=0)
    is_active: bool | None = None


class LocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    name: str
    address_line1: str
    address_line2: str
    city: str
    state: str
    postal_code: str
    country: str
    timezone: str
    fulfillment_options: list[str]
    allow_negative_stock: bool
    adjustment_approval_threshold: int
    is_active: bool


class PayoutIn(BaseModel):
    method: Literal["bank", "upi"] = "bank"
    account_name: Annotated[str, StringConstraints(max_length=160)] = ""
    account_number: Annotated[str, StringConstraints(max_length=34)] = ""
    ifsc: Annotated[str, StringConstraints(max_length=16)] = ""
    upi_id: Annotated[str, StringConstraints(max_length=120)] = ""
    gstin: Annotated[str, StringConstraints(max_length=20)] = ""


class PayoutOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    method: str
    account_name: str
    account_number_masked: str
    ifsc: str
    upi_id: str
    gstin: str
    verification_status: str


class OnboardingTaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    key: str
    label: str
    status: str
    blocked_reason: str | None = None
    sort_order: int


class OnboardingOut(BaseModel):
    tasks: list[OnboardingTaskOut]
    completed: int
    total: int
    percent: int


class SellerMeOut(BaseModel):
    profile: SellerProfileOut | None = None
    locations: list[LocationOut] = []
    payout: PayoutOut | None = None
    onboarding: OnboardingOut


# --- Phase C catalog schemas -----------------------------------------------

ChannelName = Literal["kidone", "amazon", "flipkart", "myntra"]


class VariantInput(BaseModel):
    # Optional id lets updates rename a size without deleting/recreating.
    id: int | None = None
    size: Annotated[str, StringConstraints(min_length=1, max_length=60)] = "One Size"
    sku: Annotated[str, StringConstraints(max_length=64)] | None = None
    barcode: Annotated[str, StringConstraints(max_length=64)] | None = None
    unit_price: float = 0
    mrp: float | None = None
    purchase_price: float | None = None
    tax_percent: float | None = None
    stock: int = 0


class ProductImageInput(BaseModel):
    url: Annotated[str, StringConstraints(min_length=1, max_length=1024)]
    alt: Annotated[str, StringConstraints(max_length=255)] = ""
    position: int = 0
    kind: Literal["gallery", "size_chart"] = "gallery"


class ProductCreate(BaseModel):
    name: Annotated[
        str, StringConstraints(min_length=1, max_length=255, strip_whitespace=True)
    ]
    category: Annotated[str, StringConstraints(max_length=255)] = ""
    description: str = ""
    unit_price: float = 0
    mrp: float | None = None
    price_with_tax: float = 0
    tax_percent: float = 0
    # POS-only by default; sellers explicitly opt into online selling.
    is_online: bool = False
    is_not_for_sale: bool = False
    brand: Annotated[str, StringConstraints(max_length=120)] = ""
    color: Annotated[str, StringConstraints(max_length=64)] = ""
    age_range: Annotated[str, StringConstraints(max_length=32)] = ""
    size_system: Annotated[str, StringConstraints(max_length=32)] = ""
    fit: Annotated[str, StringConstraints(max_length=64)] = ""
    material: Annotated[str, StringConstraints(max_length=120)] = ""
    care: Annotated[str, StringConstraints(max_length=255)] = ""
    occasion: Annotated[str, StringConstraints(max_length=64)] = ""
    season: Annotated[str, StringConstraints(max_length=32)] = ""
    gender: Annotated[str, StringConstraints(max_length=16)] = "unisex"
    safety_info: Annotated[str, StringConstraints(max_length=255)] = ""
    tags: list[Annotated[str, StringConstraints(max_length=60)]] = []
    variants: list[VariantInput] = []
    images: list[ProductImageInput] = []


class ProductUpdate(BaseModel):
    name: Annotated[str, StringConstraints(min_length=1, max_length=255)] | None = None
    category: Annotated[str, StringConstraints(max_length=255)] | None = None
    description: str | None = None
    unit_price: float | None = None
    mrp: float | None = None
    price_with_tax: float | None = None
    tax_percent: float | None = None
    purchase_price: float | None = None
    discount_percent: float | None = None
    is_online: bool | None = None
    is_not_for_sale: bool | None = None
    brand: Annotated[str, StringConstraints(max_length=120)] | None = None
    color: Annotated[str, StringConstraints(max_length=64)] | None = None
    age_range: Annotated[str, StringConstraints(max_length=32)] | None = None
    size_system: Annotated[str, StringConstraints(max_length=32)] | None = None
    fit: Annotated[str, StringConstraints(max_length=64)] | None = None
    material: Annotated[str, StringConstraints(max_length=120)] | None = None
    care: Annotated[str, StringConstraints(max_length=255)] | None = None
    occasion: Annotated[str, StringConstraints(max_length=64)] | None = None
    season: Annotated[str, StringConstraints(max_length=32)] | None = None
    gender: Annotated[str, StringConstraints(max_length=16)] | None = None
    safety_info: Annotated[str, StringConstraints(max_length=255)] | None = None
    status: Literal["draft", "active", "rejected", "error"] | None = None
    tags: list[Annotated[str, StringConstraints(max_length=60)]] | None = None
    images: list[ProductImageInput] | None = None
    variants: list[VariantInput] | None = None


class CategoryIn(BaseModel):
    name: Annotated[
        str, StringConstraints(min_length=1, max_length=120, strip_whitespace=True)
    ]


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    name: str


class TagIn(BaseModel):
    name: Annotated[
        str, StringConstraints(min_length=1, max_length=60, strip_whitespace=True)
    ]


class TagRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    name: str


class TagDiscountIn(BaseModel):
    """Create or replace the auto-applied discount for a tag."""

    # Provide either tag_id (preferred) or tag_name (created if missing).
    tag_id: int | None = None
    tag_name: (
        Annotated[
            str, StringConstraints(min_length=1, max_length=60, strip_whitespace=True)
        ]
        | None
    ) = None
    name: Annotated[str, StringConstraints(max_length=120)] = ""
    rule_type: Literal["bogo", "tiered"] = "tiered"
    tiers: list[dict] = []
    status: Literal["active", "inactive"] = "active"


class TagDiscountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shop_id: str
    tag_id: int
    tag_name: str = ""
    name: str = ""
    rule_type: str = "tiered"
    tiers: list[dict] = []
    status: str = "active"


class BulkTagIn(BaseModel):
    """Attach/detach a tag from a set of products (or all matching products)."""

    tag: Annotated[
        str, StringConstraints(min_length=1, max_length=60, strip_whitespace=True)
    ]
    product_ids: list[int] = []
    apply_to_all: bool = False
    q: Annotated[str, StringConstraints(max_length=120)] = ""
    remove: bool = False


class BulkTagOut(BaseModel):
    tag: str
    updated: int
    total: int


class BulkDeleteIn(BaseModel):
    """Delete a set of products (removed from the catalogue, history kept)."""

    product_ids: list[int] = Field(min_length=1)


class BulkDeleteOut(BaseModel):
    deleted: int
    total: int


class ChannelListingIn(BaseModel):
    status: Literal["draft", "published", "rejected", "error"] | None = None
    overrides: dict = {}


class ChannelListingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    channel: str
    status: str
    overrides: dict
    last_synced_at: datetime | None = None
    error: str | None = None


class ModerationActionIn(BaseModel):
    decision: Literal["approve", "reject"]
    reason: Annotated[str, StringConstraints(max_length=255)] = ""


# --- Phase D inventory schemas ---------------------------------------------


class StockLevelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    variant_id: int
    location_id: int
    on_hand: int
    reserved: int
    available: int
    damaged: int
    in_transit: int


class StockRowOut(BaseModel):
    variant_id: int
    product_id: int
    product_name: str
    size: str
    sku: str | None = None
    location_id: int
    on_hand: int
    reserved: int
    available: int
    damaged: int
    in_transit: int
    low_stock: bool


class AvailabilityOut(BaseModel):
    variant_id: int
    location_id: int
    on_hand: int
    reserved: int
    available: int


# --- Purchases --------------------------------------------------------------

PurchaseCategory = Literal["store", "assets", "miscellaneous"]
PurchaseStatus = Literal["paid", "pending", "cancelled", "draft"]


class PurchaseIn(BaseModel):
    vendor_name: str = Field(min_length=1, max_length=160)
    vendor_phone: str | None = Field(default=None, max_length=24)
    category: PurchaseCategory = "store"
    description: str = Field(default="", max_length=255)
    bill_number: str = Field(default="", max_length=64)
    amount: float = Field(default=0, ge=0)
    status: PurchaseStatus = "draft"
    purchase_date: date | None = None
    payment_method: str = Field(default="", max_length=24)
    notes: str = ""

    @field_validator("vendor_name")
    @classmethod
    def _vendor_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Vendor name is required")
        return cleaned


class PurchaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    reference: str
    shop_id: str
    vendor_name: str
    vendor_phone: str | None = None
    category: str
    description: str = ""
    bill_number: str = ""
    amount: float
    status: str
    purchase_date: date | None = None
    payment_method: str = ""
    notes: str = ""
    created_by_employee_id: int | None = None
    created_at: datetime
    updated_at: datetime


class PurchasePage(BaseModel):
    items: list[PurchaseOut]
    total: int
    limit: int
    offset: int
    total_value: float = 0


class PurchaseSummaryOut(BaseModel):
    total: int = 0
    total_value: float = 0
    paid_value: float = 0
    pending_value: float = 0
    drafts_value: float = 0
    paid_count: int = 0
    pending_count: int = 0
    draft_count: int = 0
    cancelled_count: int = 0


class ReceiveIn(BaseModel):
    variant_id: int
    location_id: int
    qty: int = Field(gt=0)
    reason: Annotated[str, StringConstraints(max_length=255)] = ""


class AdjustIn(BaseModel):
    variant_id: int
    location_id: int
    new_on_hand: int = Field(ge=0)
    reason: Annotated[str, StringConstraints(min_length=1, max_length=255)]


class DamageIn(BaseModel):
    variant_id: int
    location_id: int
    qty: int = Field(gt=0)
    reason: Annotated[str, StringConstraints(max_length=255)] = ""


class TransferIn(BaseModel):
    variant_id: int
    from_location_id: int
    to_location_id: int
    qty: int = Field(gt=0)


class ReserveIn(BaseModel):
    variant_id: int
    location_id: int
    qty: int = Field(gt=0)
    origin: Literal["web", "pos"] = "web"
    order_ref: Annotated[str, StringConstraints(max_length=64)] | None = None
    ttl_minutes: int = Field(default=15, ge=0)


class ReservationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    variant_id: int
    location_id: int
    qty: int
    origin: str
    status: str
    order_ref: str | None = None
    expires_at: datetime | None = None


class LedgerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    variant_id: int
    location_id: int
    event_type: str
    qty_delta: int
    reserved_delta: int
    on_hand_after: int
    reserved_after: int
    available_after: int
    reason: str
    created_at: datetime


class LowStockOut(BaseModel):
    variant_id: int
    location_id: int
    available: int
    threshold: int
    product_name: str = ""
    size: str = ""


class BackfillIn(BaseModel):
    location_id: int


# --- Phase E5 external channel schemas ------------------------------------


class ChannelConnectionIn(BaseModel):
    account_ref: Annotated[str, StringConstraints(max_length=120)] = ""
    auto_publish: bool = False


class ChannelConnectionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    channel: str
    status: str
    account_ref: str
    auto_publish: bool
    last_sync_at: datetime | None = None
    last_error: str | None = None


class ChannelOverviewOut(BaseModel):
    channel: str
    label: str
    enabled: bool
    connection: ChannelConnectionOut | None = None


class ChannelListingAdminOut(BaseModel):
    product_id: int
    product_name: str
    channel: str
    status: str
    external_listing_id: str | None = None
    published_at: datetime | None = None
    last_synced_at: datetime | None = None
    error: str | None = None


class ChannelSyncLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    channel: str
    action: str
    product_id: int | None = None
    status: str
    message: str
    created_at: datetime


class ChannelResyncOut(BaseModel):
    published: int
    failed: int
