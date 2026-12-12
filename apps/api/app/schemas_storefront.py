"""Public storefront (E-commerce) response models.

These are deliberately separate from the seller/POS schemas so the public API
only exposes customer-facing fields.
"""

from pydantic import BaseModel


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
