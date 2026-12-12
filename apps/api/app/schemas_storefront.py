"""Public storefront (E-commerce) response models.

These are deliberately separate from the seller/POS schemas so the public API
only exposes customer-facing fields.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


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
    delivery_fee: float
    tax: float
    total: float


class StoreQuoteOut(BaseModel):
    groups: list[StoreQuoteGroupOut] = []
    subtotal: float = 0
    delivery_fee: float = 0
    tax: float = 0
    total: float = 0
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
    delivery_fee: float
    tax: float
    total: float
    lines: list[StoreOrderLineOut] = []


class StoreOrderEventOut(BaseModel):
    event: str
    message: str
    created_at: datetime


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
    delivery_fee: float
    tax: float
    total: float
    created_at: datetime
    groups: list[StoreSellerOrderOut] = []
    events: list[StoreOrderEventOut] = []
