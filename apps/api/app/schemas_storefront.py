"""Public storefront (E-commerce) response models.

These are deliberately separate from the seller/POS schemas so the public API
only exposes customer-facing fields.
"""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class StoreShopOut(BaseModel):
    id: str
    name: str
    area: str
    distance_km: float


class StoreVariantOut(BaseModel):
    id: int
    size: str
    sku: str | None = None
    price: float
    available: int
    in_stock: bool


class StoreImageOut(BaseModel):
    url: str
    alt: str = ""
    kind: str = "gallery"


class StoreProductSummary(BaseModel):
    id: int
    name: str
    category: str
    brand: str = ""
    color: str = ""
    occasion: str = ""
    age_range: str = ""
    gender: str = "unisex"
    price: float
    price_with_tax: float
    discount_percent: float = 0
    image: str | None = None
    sizes: list[str] = []
    tags: list[str] = []
    in_stock: bool
    shop: StoreShopOut


class StoreProductDetail(StoreProductSummary):
    description: str = ""
    material: str = ""
    care: str = ""
    fit: str = ""
    season: str = ""
    size_system: str = ""
    safety_info: str = ""
    variants: list[StoreVariantOut] = []
    images: list[StoreImageOut] = []
    related: list[StoreProductSummary] = []


class StoreProductPage(BaseModel):
    items: list[StoreProductSummary]
    total: int
    limit: int
    offset: int


class StoreShopDetail(StoreShopOut):
    products: list[StoreProductSummary] = []


class StoreFacets(BaseModel):
    categories: list[str] = []
    brands: list[str] = []
    colors: list[str] = []
    occasions: list[str] = []
    age_ranges: list[str] = []
    sizes: list[str] = []
    price_min: float = 0
    price_max: float = 0


class StoreHomeOut(BaseModel):
    featured: list[StoreProductSummary] = []
    new_arrivals: list[StoreProductSummary] = []
    categories: list[str] = []
    shops: list[StoreShopOut] = []


# ------------------------- Cart & checkout (E2/E3) -------------------------


class StoreCheckoutItemIn(BaseModel):
    product_id: int
    size: str = Field(default="One Size", max_length=60)
    qty: int = Field(ge=1)


class StoreFulfilmentIn(BaseModel):
    shop_id: str
    fulfilment: Literal["delivery", "pickup"] = "delivery"


class StoreCheckoutIn(BaseModel):
    items: list[StoreCheckoutItemIn] = Field(min_length=1)
    groups: list[StoreFulfilmentIn] = Field(default_factory=list)
    promo_code: str | None = Field(default=None, max_length=32)


class StoreCartItemIn(BaseModel):
    product_id: int
    size: str = Field(default="One Size", max_length=60)
    qty: int = Field(default=1, ge=1)


class StoreCartQtyIn(BaseModel):
    qty: int = Field(ge=0)


class StoreCartLineOut(BaseModel):
    item_id: int
    product_id: int
    variant_id: int | None
    product_name: str
    image: str | None = None
    size: str
    qty: int
    unit_price: float
    line_total: float
    available: int
    conflict: bool = False


class StoreCartGroupOut(BaseModel):
    shop: StoreShopOut
    lines: list[StoreCartLineOut] = []
    subtotal: float


class StoreCartOut(BaseModel):
    id: str
    groups: list[StoreCartGroupOut] = []
    subtotal: float = 0
    count: int = 0


class PromotionIn(BaseModel):
    code: str = Field(min_length=2, max_length=32)
    description: str = Field(default="", max_length=255)
    discount_type: Literal["percentage", "fixed"] = "percentage"
    value: float = Field(ge=0)
    min_subtotal: float = Field(default=0, ge=0)
    starts_at: date | None = None
    ends_at: date | None = None
    max_uses: int | None = Field(default=None, ge=0)
    status: Literal["active", "inactive"] = "active"
    shop_id: str | None = None


class PromotionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    description: str
    discount_type: str
    value: float
    min_subtotal: float
    starts_at: date | None
    ends_at: date | None
    max_uses: int | None
    used_count: int
    priority: int
    status: str
    shop_id: str | None


class StoreCustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    phone: str = Field(min_length=6, max_length=20)
    email: str | None = None
    address_line1: str = Field(default="", max_length=255)
    city: str = Field(default="", max_length=120)
    state: str = Field(default="", max_length=120)
    pincode: str = Field(default="", max_length=20)


class StorePlaceIn(StoreCheckoutIn):
    customer: StoreCustomerIn


class StoreQuoteLineOut(BaseModel):
    product_id: int
    variant_id: int | None
    product_name: str
    size: str
    qty: int
    unit_price: float
    line_total: float
    available: int
    conflict: bool = False


class StoreQuoteGroupOut(BaseModel):
    shop: StoreShopOut
    fulfilment: str
    lines: list[StoreQuoteLineOut] = []
    subtotal: float
    discount: float = 0
    delivery_fee: float
    tax: float
    total: float


class StoreQuoteOut(BaseModel):
    groups: list[StoreQuoteGroupOut] = []
    subtotal: float = 0
    discount: float = 0
    delivery_fee: float = 0
    tax: float = 0
    total: float = 0
    promotion_code: str | None = None
    conflicts: list[str] = []


class StoreOrderLineOut(BaseModel):
    product_id: int | None
    variant_id: int | None
    product_name: str
    size: str
    qty: int
    unit_price: float
    line_total: float


class StoreSellerOrderOut(BaseModel):
    shop: StoreShopOut
    fulfilment: str
    status: str
    subtotal: float
    discount: float = 0
    delivery_fee: float
    tax: float
    total: float
    lines: list[StoreOrderLineOut] = []


class StoreOrderEventOut(BaseModel):
    event: str
    message: str
    created_at: datetime


class StoreOrderTransitionIn(BaseModel):
    status: Literal[
        "paid",
        "reserved",
        "picked",
        "shipped",
        "delivered",
        "cancelled",
        "returned",
        "refunded",
    ]


class StoreOrderOut(BaseModel):
    id: int
    reference: str
    customer_name: str
    phone: str
    email: str | None
    address_line1: str
    city: str
    state: str
    pincode: str
    status: str
    payment_status: str
    subtotal: float
    discount: float = 0
    promotion_code: str | None = None
    delivery_fee: float
    tax: float
    total: float
    created_at: datetime
    groups: list[StoreSellerOrderOut] = []
    events: list[StoreOrderEventOut] = []
