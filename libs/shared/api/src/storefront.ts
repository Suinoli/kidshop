/** Public storefront (E-commerce) API client — Phase E1. */
import { apiRequest } from "./http";

export interface StoreShop {
  id: string;
  name: string;
  area: string;
  distanceKm: number;
}

export interface StoreVariant {
  id: number;
  size: string;
  sku?: string | null;
  price: number;
  available: number;
  inStock: boolean;
}

export interface StoreImage {
  url: string;
  alt: string;
}

export interface StoreProductSummary {
  id: number;
  name: string;
  category: string;
  brand: string;
  color: string;
  occasion: string;
  ageRange: string;
  gender: string;
  price: number;
  priceWithTax: number;
  discountPercent: number;
  image?: string | null;
  sizes: string[];
  inStock: boolean;
  shop: StoreShop;
}

export interface StoreProductDetail extends StoreProductSummary {
  description: string;
  material: string;
  care: string;
  fit: string;
  season: string;
  sizeSystem: string;
  safetyInfo: string;
  variants: StoreVariant[];
  images: StoreImage[];
  related: StoreProductSummary[];
}

export interface StoreProductPage {
  items: StoreProductSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface StoreFacets {
  categories: string[];
  brands: string[];
  colors: string[];
  occasions: string[];
  ageRanges: string[];
  sizes: string[];
  priceMin: number;
  priceMax: number;
}

export interface StoreShopDetail extends StoreShop {
  products: StoreProductSummary[];
}

export interface StoreHome {
  featured: StoreProductSummary[];
  newArrivals: StoreProductSummary[];
  categories: string[];
  shops: StoreShop[];
}

export interface StoreProductFilters {
  q?: string;
  category?: string;
  brand?: string;
  color?: string;
  occasion?: string;
  ageRange?: string;
  gender?: string;
  size?: string;
  minPrice?: number;
  maxPrice?: number;
  shopId?: string;
  inStock?: boolean;
  sort?: string;
  limit?: number;
  offset?: number;
}

/* ------------------------------ DTOs ------------------------------ */

interface ApiStoreShop {
  id: string;
  name: string;
  area: string;
  distance_km: number;
}
interface ApiStoreProduct {
  id: number;
  name: string;
  category: string;
  brand: string;
  color: string;
  occasion: string;
  age_range: string;
  gender: string;
  price: number;
  price_with_tax: number;
  discount_percent: number;
  image: string | null;
  sizes: string[];
  in_stock: boolean;
  shop: ApiStoreShop;
  description?: string;
  material?: string;
  care?: string;
  fit?: string;
  season?: string;
  size_system?: string;
  safety_info?: string;
  variants?: {
    id: number;
    size: string;
    sku: string | null;
    price: number;
    available: number;
    in_stock: boolean;
  }[];
  images?: { url: string; alt: string }[];
  related?: ApiStoreProduct[];
}
interface ApiStorePage {
  items: ApiStoreProduct[];
  total: number;
  limit: number;
  offset: number;
}
interface ApiStoreFacets {
  categories: string[];
  brands: string[];
  colors: string[];
  occasions: string[];
  age_ranges: string[];
  sizes: string[];
  price_min: number;
  price_max: number;
}
interface ApiStoreHome {
  featured: ApiStoreProduct[];
  new_arrivals: ApiStoreProduct[];
  categories: string[];
  shops: ApiStoreShop[];
}
interface ApiStoreShopDetail extends ApiStoreShop {
  products: ApiStoreProduct[];
}

function mapShop(shop: ApiStoreShop): StoreShop {
  return {
    id: shop.id,
    name: shop.name,
    area: shop.area,
    distanceKm: shop.distance_km,
  };
}

function mapProduct(product: ApiStoreProduct): StoreProductSummary {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    brand: product.brand,
    color: product.color,
    occasion: product.occasion,
    ageRange: product.age_range,
    gender: product.gender,
    price: product.price,
    priceWithTax: product.price_with_tax,
    discountPercent: product.discount_percent,
    image: product.image,
    sizes: product.sizes ?? [],
    inStock: product.in_stock,
    shop: mapShop(product.shop),
  };
}

function mapDetail(product: ApiStoreProduct): StoreProductDetail {
  return {
    ...mapProduct(product),
    description: product.description ?? "",
    material: product.material ?? "",
    care: product.care ?? "",
    fit: product.fit ?? "",
    season: product.season ?? "",
    sizeSystem: product.size_system ?? "",
    safetyInfo: product.safety_info ?? "",
    variants: (product.variants ?? []).map((variant) => ({
      id: variant.id,
      size: variant.size,
      sku: variant.sku,
      price: variant.price,
      available: variant.available,
      inStock: variant.in_stock,
    })),
    images: (product.images ?? []).map((image) => ({
      url: image.url,
      alt: image.alt,
    })),
    related: (product.related ?? []).map(mapProduct),
  };
}

export async function fetchStoreHome(): Promise<StoreHome> {
  const data = await apiRequest<ApiStoreHome>("/storefront/home");
  return {
    featured: data.featured.map(mapProduct),
    newArrivals: data.new_arrivals.map(mapProduct),
    categories: data.categories,
    shops: data.shops.map(mapShop),
  };
}

export async function fetchStoreProducts(
  filters: StoreProductFilters = {},
): Promise<StoreProductPage> {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.brand) params.set("brand", filters.brand);
  if (filters.color) params.set("color", filters.color);
  if (filters.occasion) params.set("occasion", filters.occasion);
  if (filters.ageRange) params.set("age_range", filters.ageRange);
  if (filters.gender) params.set("gender", filters.gender);
  if (filters.size) params.set("size", filters.size);
  if (filters.minPrice !== undefined) params.set("min_price", String(filters.minPrice));
  if (filters.maxPrice !== undefined) params.set("max_price", String(filters.maxPrice));
  if (filters.shopId) params.set("shop_id", filters.shopId);
  if (filters.inStock) params.set("in_stock", "true");
  if (filters.sort) params.set("sort", filters.sort);
  params.set("limit", String(filters.limit ?? 24));
  params.set("offset", String(filters.offset ?? 0));

  const data = await apiRequest<ApiStorePage>(
    `/storefront/products?${params.toString()}`,
  );
  return {
    items: data.items.map(mapProduct),
    total: data.total,
    limit: data.limit,
    offset: data.offset,
  };
}

export async function fetchStoreProduct(id: number): Promise<StoreProductDetail> {
  const data = await apiRequest<ApiStoreProduct>(`/storefront/products/${id}`);
  return mapDetail(data);
}

export async function fetchStoreFacets(): Promise<StoreFacets> {
  const data = await apiRequest<ApiStoreFacets>("/storefront/facets");
  return {
    categories: data.categories,
    brands: data.brands,
    colors: data.colors,
    occasions: data.occasions,
    ageRanges: data.age_ranges,
    sizes: data.sizes,
    priceMin: data.price_min,
    priceMax: data.price_max,
  };
}

export async function fetchStoreShops(): Promise<StoreShop[]> {
  const shops = await apiRequest<ApiStoreShop[]>("/storefront/shops");
  return shops.map(mapShop);
}

export async function fetchStoreShop(id: string): Promise<StoreShopDetail> {
  const shop = await apiRequest<ApiStoreShopDetail>(`/storefront/shops/${id}`);
  return { ...mapShop(shop), products: shop.products.map(mapProduct) };
}

export async function fetchStoreSuggestions(q: string): Promise<string[]> {
  if (q.trim().length < 2) return [];
  return apiRequest<string[]>(
    `/storefront/search/suggest?q=${encodeURIComponent(q.trim())}`,
  );
}
