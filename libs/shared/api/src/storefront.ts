/** Public storefront (E-commerce) API client — Phase E1. */
import { apiRequest } from "./http";
import { resolveMediaUrl } from "./client";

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
  kind: "gallery" | "size_chart";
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
  tags: string[];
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
  tag?: string;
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
  tags: string[];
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
  images?: { url: string; alt: string; kind?: string }[];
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
    image: resolveMediaUrl(product.image),
    sizes: product.sizes ?? [],
    tags: product.tags ?? [],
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
      url: resolveMediaUrl(image.url) ?? image.url,
      alt: image.alt,
      kind: image.kind === "size_chart" ? "size_chart" : "gallery",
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
  if (filters.tag) params.set("tag", filters.tag);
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

/* ------------------------- Checkout & orders (E3/E4) ------------------------- */

export type StoreFulfilmentMethod = "delivery" | "pickup";

export interface StoreCheckoutItem {
  productId: number;
  size: string;
  qty: number;
}

export interface StoreFulfilmentGroup {
  shopId: string;
  fulfilment: StoreFulfilmentMethod;
}

export interface StoreCustomerInput {
  name: string;
  phone: string;
  email?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

export interface StoreQuoteLine {
  productId: number;
  variantId: number | null;
  productName: string;
  size: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  available: number;
  conflict: boolean;
}

export interface StoreQuoteGroup {
  shop: StoreShop;
  fulfilment: StoreFulfilmentMethod;
  lines: StoreQuoteLine[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  tax: number;
  total: number;
}

export interface StoreQuote {
  groups: StoreQuoteGroup[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  tax: number;
  total: number;
  promotionCode?: string | null;
  conflicts: string[];
}

export interface StoreOrderLine {
  productId: number | null;
  variantId: number | null;
  productName: string;
  size: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface StoreSellerOrder {
  shop: StoreShop;
  fulfilment: StoreFulfilmentMethod;
  status: string;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  tax: number;
  total: number;
  lines: StoreOrderLine[];
}

export interface StoreOrderEvent {
  event: string;
  message: string;
  createdAt: string;
}

export interface StoreOrder {
  id: number;
  reference: string;
  customerName: string;
  phone: string;
  email?: string | null;
  addressLine1: string;
  city: string;
  state: string;
  pincode: string;
  status: string;
  paymentStatus: string;
  subtotal: number;
  discount: number;
  promotionCode?: string | null;
  deliveryFee: number;
  tax: number;
  total: number;
  createdAt: string;
  groups: StoreSellerOrder[];
  events: StoreOrderEvent[];
}

interface ApiQuoteLine {
  product_id: number;
  variant_id: number | null;
  product_name: string;
  size: string;
  qty: number;
  unit_price: number;
  line_total: number;
  available: number;
  conflict: boolean;
}
interface ApiQuoteGroup {
  shop: ApiStoreShop;
  fulfilment: StoreFulfilmentMethod;
  lines: ApiQuoteLine[];
  subtotal: number;
  discount: number;
  delivery_fee: number;
  tax: number;
  total: number;
}
interface ApiQuote {
  groups: ApiQuoteGroup[];
  subtotal: number;
  discount: number;
  delivery_fee: number;
  tax: number;
  total: number;
  promotion_code: string | null;
  conflicts: string[];
}
interface ApiOrderLine {
  product_id: number | null;
  variant_id: number | null;
  product_name: string;
  size: string;
  qty: number;
  unit_price: number;
  line_total: number;
}
interface ApiSellerOrder {
  shop: ApiStoreShop;
  fulfilment: StoreFulfilmentMethod;
  status: string;
  subtotal: number;
  discount: number;
  delivery_fee: number;
  tax: number;
  total: number;
  lines: ApiOrderLine[];
}
interface ApiOrder {
  id: number;
  reference: string;
  customer_name: string;
  phone: string;
  email: string | null;
  address_line1: string;
  city: string;
  state: string;
  pincode: string;
  status: string;
  payment_status: string;
  subtotal: number;
  discount: number;
  promotion_code: string | null;
  delivery_fee: number;
  tax: number;
  total: number;
  created_at: string;
  groups: ApiSellerOrder[];
  events: { event: string; message: string; created_at: string }[];
}

function mapQuoteGroup(group: ApiQuoteGroup): StoreQuoteGroup {
  return {
    shop: mapShop(group.shop),
    fulfilment: group.fulfilment,
    lines: group.lines.map((line) => ({
      productId: line.product_id,
      variantId: line.variant_id,
      productName: line.product_name,
      size: line.size,
      qty: line.qty,
      unitPrice: line.unit_price,
      lineTotal: line.line_total,
      available: line.available,
      conflict: line.conflict,
    })),
    subtotal: group.subtotal,
    discount: group.discount,
    deliveryFee: group.delivery_fee,
    tax: group.tax,
    total: group.total,
  };
}

function mapOrder(order: ApiOrder): StoreOrder {
  return {
    id: order.id,
    reference: order.reference,
    customerName: order.customer_name,
    phone: order.phone,
    email: order.email,
    addressLine1: order.address_line1,
    city: order.city,
    state: order.state,
    pincode: order.pincode,
    status: order.status,
    paymentStatus: order.payment_status,
    subtotal: order.subtotal,
    discount: order.discount,
    promotionCode: order.promotion_code,
    deliveryFee: order.delivery_fee,
    tax: order.tax,
    total: order.total,
    createdAt: order.created_at,
    groups: order.groups.map((group) => ({
      shop: mapShop(group.shop),
      fulfilment: group.fulfilment,
      status: group.status,
      subtotal: group.subtotal,
      discount: group.discount,
      deliveryFee: group.delivery_fee,
      tax: group.tax,
      total: group.total,
      lines: group.lines.map((line) => ({
        productId: line.product_id,
        variantId: line.variant_id,
        productName: line.product_name,
        size: line.size,
        qty: line.qty,
        unitPrice: line.unit_price,
        lineTotal: line.line_total,
      })),
    })),
    events: order.events.map((event) => ({
      event: event.event,
      message: event.message,
      createdAt: event.created_at,
    })),
  };
}

function checkoutBody(
  items: StoreCheckoutItem[],
  groups: StoreFulfilmentGroup[],
) {
  return {
    items: items.map((item) => ({
      product_id: item.productId,
      size: item.size,
      qty: item.qty,
    })),
    groups: groups.map((group) => ({
      shop_id: group.shopId,
      fulfilment: group.fulfilment,
    })),
  };
}

export async function fetchStoreQuote(
  items: StoreCheckoutItem[],
  groups: StoreFulfilmentGroup[],
  promoCode?: string,
): Promise<StoreQuote> {
  const data = await apiRequest<ApiQuote>("/storefront/checkout/quote", {
    method: "POST",
    body: JSON.stringify({
      ...checkoutBody(items, groups),
      promo_code: promoCode || null,
    }),
  });
  return {
    groups: data.groups.map(mapQuoteGroup),
    subtotal: data.subtotal,
    discount: data.discount,
    deliveryFee: data.delivery_fee,
    tax: data.tax,
    total: data.total,
    promotionCode: data.promotion_code,
    conflicts: data.conflicts,
  };
}

export async function placeStoreOrder(input: {
  items: StoreCheckoutItem[];
  groups: StoreFulfilmentGroup[];
  customer: StoreCustomerInput;
  idempotencyKey: string;
  promoCode?: string;
}): Promise<StoreOrder> {
  const order = await apiRequest<ApiOrder>("/storefront/checkout/place", {
    method: "POST",
    headers: { "Idempotency-Key": input.idempotencyKey },
    body: JSON.stringify({
      ...checkoutBody(input.items, input.groups),
      promo_code: input.promoCode || null,
      customer: {
        name: input.customer.name,
        phone: input.customer.phone,
        email: input.customer.email,
        address_line1: input.customer.addressLine1,
        city: input.customer.city,
        state: input.customer.state,
        pincode: input.customer.pincode,
      },
    }),
  });
  return mapOrder(order);
}

export async function fetchStoreOrder(
  reference: string,
  phone: string,
): Promise<StoreOrder> {
  const order = await apiRequest<ApiOrder>(
    `/storefront/orders/${encodeURIComponent(reference)}?phone=${encodeURIComponent(phone)}`,
  );
  return mapOrder(order);
}

export async function cancelStoreOrder(
  reference: string,
  phone: string,
): Promise<StoreOrder> {
  const order = await apiRequest<ApiOrder>(
    `/storefront/orders/${encodeURIComponent(reference)}/cancel?phone=${encodeURIComponent(phone)}`,
    { method: "POST" },
  );
  return mapOrder(order);
}

/* ----------------------------- Server cart ----------------------------- */

export interface StoreCartLine {
  itemId: number;
  productId: number;
  variantId: number | null;
  productName: string;
  image?: string | null;
  size: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  available: number;
  conflict: boolean;
  shopId: string;
  shopName: string;
}

export interface StoreCartGroup {
  shop: StoreShop;
  lines: StoreCartLine[];
  subtotal: number;
}

export interface StoreCart {
  id: string;
  groups: StoreCartGroup[];
  subtotal: number;
  count: number;
}

interface ApiCartLine {
  item_id: number;
  product_id: number;
  variant_id: number | null;
  product_name: string;
  image: string | null;
  size: string;
  qty: number;
  unit_price: number;
  line_total: number;
  available: number;
  conflict: boolean;
}
interface ApiCartGroup {
  shop: ApiStoreShop;
  lines: ApiCartLine[];
  subtotal: number;
}
interface ApiCart {
  id: string;
  groups: ApiCartGroup[];
  subtotal: number;
  count: number;
}

function mapCart(cart: ApiCart): StoreCart {
  return {
    id: cart.id,
    subtotal: cart.subtotal,
    count: cart.count,
    groups: cart.groups.map((group) => ({
      shop: mapShop(group.shop),
      subtotal: group.subtotal,
      lines: group.lines.map((line) => ({
        itemId: line.item_id,
        productId: line.product_id,
        variantId: line.variant_id,
        productName: line.product_name,
        image: line.image,
        size: line.size,
        qty: line.qty,
        unitPrice: line.unit_price,
        lineTotal: line.line_total,
        available: line.available,
        conflict: line.conflict,
        shopId: group.shop.id,
        shopName: group.shop.name,
      })),
    })),
  };
}

export async function createStoreCart(): Promise<StoreCart> {
  const cart = await apiRequest<ApiCart>("/storefront/cart", { method: "POST" });
  return mapCart(cart);
}

export async function fetchStoreCart(cartId: string): Promise<StoreCart> {
  const cart = await apiRequest<ApiCart>(`/storefront/cart/${cartId}`);
  return mapCart(cart);
}

export async function addStoreCartItem(
  cartId: string,
  item: { productId: number; size: string; qty?: number },
): Promise<StoreCart> {
  const cart = await apiRequest<ApiCart>(`/storefront/cart/${cartId}/items`, {
    method: "POST",
    body: JSON.stringify({
      product_id: item.productId,
      size: item.size,
      qty: item.qty ?? 1,
    }),
  });
  return mapCart(cart);
}

export async function updateStoreCartItem(
  cartId: string,
  itemId: number,
  qty: number,
): Promise<StoreCart> {
  const cart = await apiRequest<ApiCart>(
    `/storefront/cart/${cartId}/items/${itemId}`,
    { method: "PATCH", body: JSON.stringify({ qty }) },
  );
  return mapCart(cart);
}

export async function removeStoreCartItem(
  cartId: string,
  itemId: number,
): Promise<StoreCart> {
  const cart = await apiRequest<ApiCart>(
    `/storefront/cart/${cartId}/items/${itemId}`,
    { method: "DELETE" },
  );
  return mapCart(cart);
}

export async function clearStoreCart(cartId: string): Promise<StoreCart> {
  const cart = await apiRequest<ApiCart>(`/storefront/cart/${cartId}`, {
    method: "DELETE",
  });
  return mapCart(cart);
}
