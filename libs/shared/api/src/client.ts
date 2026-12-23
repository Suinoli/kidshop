import {
  AssistedOrderSchema,
  CreateAssistedOrderInputSchema,
  CreateEmployeeInputSchema,
  UpdateEmployeeInputSchema,
  CustomerSchema,
  EmployeeSchema,
  LoginInputSchema,
  ManagedProductSchema,
  MediaAssetSchema,
  PosSaleSchema,
  PurchaseSchema,
  PurchasePageSchema,
  PurchaseSummarySchema,
  ProductSchema,
  TagDiscountSchema,
  BulkTagResultSchema,
  MarketingConnectionSchema,
  MarketingSettingSchema,
  GoogleReviewSchema,
  GoogleReviewSendResultSchema,
  RebuyPredictionSchema,
  RebuyReminderResultSchema,
  LedgerEntrySchema,
  LeadSchema,
  LeadSummarySchema,
  LeadSourceSchema,
  PlatformLeadFacetsSchema,
  PlatformLeadCardSchema,
  PlatformLeadPageSchema,
  PlatformLeadQuoteSchema,
  PlatformLeadPurchaseSchema,
  PurchasedLeadPageSchema,
  LeadWalletSchema,
  LeadCreditLedgerSchema,
  SegmentSchema,
  SegmentPreviewSchema,
  SegmentFiltersSchema,
  CampaignSchema,
  CampaignRecipientSchema,
  LowStockSchema,
  StockRowSchema,
  PayoutInfoSchema,
  SellerLocationSchema,
  SellerMeSchema,
  SellerProfileSchema,
  SessionSchema,
  ShopSchema,
  type AssistedOrder,
  type CreateAssistedOrderInput,
  type CreateEmployeeInput,
  type UpdateEmployeeInput,
  type Customer,
  type Employee,
  type EmployeeStatus,
  type LoginInput,
  type Permission,
  type ManagedProduct,
  type ManagedProductImage,
  type MediaAsset,
  type PosSale,
  type Purchase,
  type PurchaseCategory,
  type PurchaseInput,
  type PurchasePage,
  type PurchaseStatus,
  type PurchaseSummary,
  type Product,
  type TagDiscount,
  type BulkTagResult,
  type MarketingConnection,
  type MarketingSetting,
  type GoogleReview,
  type GoogleReviewSendResult,
  type RebuyPrediction,
  type RebuyReminderResult,
  type BusinessType,
  type FulfillmentOption,
  type LedgerEntry,
  type Lead,
  type LeadStage,
  type LeadSummary,
  type LeadSource,
  type PlatformLeadFacets,
  type PlatformLeadPage,
  type PlatformLeadQuote,
  type PlatformLeadPurchase,
  type PurchasedLeadPage,
  type LeadWallet,
  type LeadCreditLedger,
  type Segment,
  type SegmentFilters,
  type SegmentPreview,
  type Campaign,
  type CampaignRecipient,
  type CampaignStatus,
  type CampaignChannel,
  type AudienceType,
  type LowStock,
  type StockRow,
  type PayoutInfo,
  type SellerLocation,
  type SellerMe,
  type SellerProfile,
  type Session,
  type Shop,
} from "@shopkid/schemas";
import { API_BASE_URL, apiRequest } from "./http";

/** Resolve DB-stored relative media paths (e.g. /api/v1/media/3) to a full URL. */
export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return url ?? null;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (url.startsWith("/")) {
    const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, "");
    return `${origin}${url}`;
  }
  return url;
}

/* Backend DTOs (snake_case) */
interface ApiShop {
  id: string;
  name: string;
  area: string;
  distance_km: number;
  commission_rate: number;
  address?: string;
  gstin?: string;
  logo_url?: string | null;
}

interface ApiVariant {
  id: number;
  size: string;
  barcode: string | null;
  sku: string | null;
  stock: number;
  raw_qty: number;
  unit_price: number;
  mrp: number | null;
  purchase_price?: number | null;
  tax_percent?: number | null;
}

interface ApiProduct {
  id: number;
  shop_id: string;
  name: string;
  category: string;
  description: string;
  unit_price: number;
  mrp: number | null;
  price_with_tax: number;
  tax_percent: number;
  discount_percent: number;
  purchase_price: number;
  is_online: boolean;
  is_not_for_sale: boolean;
  status: string;
  brand?: string;
  color?: string;
  age_range?: string;
  size_system?: string;
  fit?: string;
  material?: string;
  care?: string;
  occasion?: string;
  season?: string;
  gender?: string;
  safety_info?: string;
  moderation_state?: string;
  tags?: { id: number; name: string }[];
  images?: { url: string; alt?: string; kind?: string; position?: number }[];
  variants: ApiVariant[];
}

interface ApiMediaAsset {
  id: number;
  shop_id: string;
  url: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  alt: string;
}

interface ApiCustomer {
  id: number;
  shop_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
  tags: string[] | string | null;
  notes: string | null;
  opening_balance: number;
  net_balance: number;
  credit_limit: number;
  discount_percent: number;
  visits: number;
  orders: number;
  total_spend: number;
  last_visit: string | null;
}

interface ApiCustomerSummary {
  total: number;
  repeat_rate: number;
  new_this_month: number;
  avg_spend: number;
}

interface ApiProductSummary {
  products: number;
  units: number;
  inventory_value: number;
}

interface ApiPage<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface CreatePosSaleItem {
  productId?: string;
  productName?: string;
  size: string;
  qty: number;
  unitPrice?: number;
  taxPercent?: number;
  discountType?: "fixed" | "percentage";
  discountValue?: number;
  allowOversell?: boolean;
}

export interface CreatePosSaleInput {
  customerId?: string;
  salesEmployeeId?: string;
  status?: "draft" | "completed";
  paymentMethod: string;
  discountType: "fixed" | "percentage";
  discountValue: number;
  taxPercent?: number;
  saleDate?: string;
  note?: string;
  payments: { method: string; amount: number }[];
  items: CreatePosSaleItem[];
}

interface ApiPosSaleLine {
  id: number;
  product_id: number | null;
  variant_id: number | null;
  product_name: string;
  size: string;
  qty: number;
  unit_price: number;
  tax_percent?: number;
  discount_type: string;
  discount_value: number;
  discount: number;
  line_total: number;
  returned_qty: number;
}

interface ApiPosSale {
  id: number;
  reference: string;
  shop_id: string;
  customer_id: number | null;
  customer_name: string | null;
  customer_phone?: string | null;
  subtotal: number;
  discount: number;
  discount_type: string;
  discount_value: number;
  tag_discount?: number;
  tag_discounts?: {
    tag_id?: number | null;
    tag_name: string;
    rule_type: string;
    qty: number;
    percent?: number;
    min_qty?: number;
    free_qty?: number;
    discount: number;
  }[];
  payments: { method: string; amount: number }[];
  google_review_status?: string;
  google_review_requested_at?: string | null;
  google_review_marked_at?: string | null;
  google_review_note?: string;
  tax: number;
  total: number;
  payment_method: string;
  status: string;
  sale_date: string | null;
  note: string;
  sold_by_employee_id: number | null;
  sold_by_name: string | null;
  sales_employee_id: number | null;
  sales_person_name: string | null;
  created_at: string;
  items_count: number;
  lines: ApiPosSaleLine[];
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface PosSalePage extends Page<PosSale> {
  /** Sum of totals across the whole filtered range. */
  totalValue: number;
}

interface ApiEmployee {
  id: number;
  shop_id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  permissions: string[];
  has_passcode?: boolean;
  status: string;
}

interface ApiAssistedOrder {
  id: number;
  reference: string;
  product_id: number;
  product_name: string;
  owning_shop_id: string;
  referring_shop_id: string;
  fulfilment_shop_id: string;
  seller_of_record_shop_id: string;
  price: number;
  commission_rate: number;
  commission_amount: number;
  commission_paid_by_shop_id: string;
  customer_id: number | null;
  status: string;
}

const EMOJI_BY_CATEGORY: Record<string, string> = {
  birthday: "🎂",
  girls: "👗",
  boys: "👕",
  baby: "🧸",
  ethnic: "🪔",
  festive: "✨",
  casual: "👖",
  accessories: "🎀",
};

function mapShop(shop: ApiShop): Shop {
  return ShopSchema.parse({
    id: shop.id,
    name: shop.name,
    area: shop.area,
    distanceKm: shop.distance_km,
    commissionRate: shop.commission_rate,
    address: shop.address ?? "",
    gstin: shop.gstin ?? "",
    logoUrl: shop.logo_url ?? null,
  });
}

function mapProduct(product: ApiProduct): Product {
  const variants = product.variants ?? [];
  const sizes = variants.map((v) => v.size).filter(Boolean);
  const stock = variants.reduce((total, v) => total + Math.max(v.stock, 0), 0);
  const category = product.category || "misc";
  // The POS sells at MRP; fall back to the product MRP, then the variant's own
  // unit price, then the product unit price. Legacy imports store size-specific
  // prices on variants while leaving the product-level MRP empty.
  const productMrp = product.mrp && product.mrp > 0 ? product.mrp : product.unit_price;
  return ProductSchema.parse({
    id: String(product.id),
    shopId: product.shop_id,
    name: product.name,
    category,
    price: productMrp,
    mrp: productMrp,
    taxPercent: product.tax_percent ?? 0,
    stock,
    sizes: sizes.length ? sizes : ["One Size"],
    variants: variants.map((v) => {
      const variantPrice =
        v.mrp && v.mrp > 0
          ? v.mrp
          : product.mrp && product.mrp > 0
            ? product.mrp
            : v.unit_price && v.unit_price > 0
              ? v.unit_price
              : product.unit_price;
      return {
        size: v.size,
        stock: Math.max(v.stock, 0),
        barcode: v.barcode,
        sku: v.sku,
        mrp: variantPrice,
      };
    }),
    tags: (product.tags ?? []).map((tag) => tag.name),
    emoji: EMOJI_BY_CATEGORY[category] ?? "👕",
  });
}

function parseCustomerTags(raw: string[] | string | null | undefined): string[] {
  if (Array.isArray(raw)) return raw.map((t) => t.trim()).filter(Boolean);
  if (typeof raw === "string") {
    return raw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
}

function mapCustomer(customer: ApiCustomer): Customer {
  const tags = parseCustomerTags(customer.tags);
  return CustomerSchema.parse({
    id: String(customer.id),
    shopId: customer.shop_id,
    name: customer.name,
    mobile: customer.phone ?? "",
    email: customer.email ?? undefined,
    company: customer.company ?? undefined,
    addressLine1: customer.address_line1 ?? undefined,
    addressLine2: customer.address_line2 ?? undefined,
    city: customer.city ?? undefined,
    state: customer.state ?? undefined,
    pincode: customer.pincode ?? undefined,
    country: customer.country ?? undefined,
    tags,
    visits: customer.visits,
    lastVisit: customer.last_visit ?? "",
    memberSince: "",
    totalSpend: customer.total_spend,
    orders: customer.orders,
    preferredCategory: tags.join(", "),
    notes: customer.notes ?? undefined,
    history: [],
  });
}

function mapEmployee(employee: ApiEmployee): Employee {
  return EmployeeSchema.parse({
    id: String(employee.id),
    shopId: employee.shop_id,
    name: employee.name,
    email: employee.email,
    phone: employee.phone,
    role: employee.role,
    permissions: employee.permissions as Permission[],
    hasPasscode: employee.has_passcode ?? false,
    status: employee.status,
    createdAt: "",
  });
}

function mapAssistedOrder(order: ApiAssistedOrder): AssistedOrder {
  return AssistedOrderSchema.parse({
    id: order.reference || String(order.id),
    productId: String(order.product_id),
    productName: order.product_name,
    owningShopId: order.owning_shop_id,
    referringShopId: order.referring_shop_id,
    fulfilmentShopId: order.fulfilment_shop_id,
    sellerOfRecordShopId: order.seller_of_record_shop_id,
    price: order.price,
    commissionRate: order.commission_rate,
    commissionAmount: order.commission_amount,
    commissionPaidByShopId: order.commission_paid_by_shop_id,
    customerId: order.customer_id === null ? undefined : String(order.customer_id),
    status: order.status as AssistedOrder["status"],
    createdAt: "",
  });
}

/* ----------------------------- Queries ----------------------------- */

export interface ShopUpdateInput {
  name?: string;
  address?: string;
  gstin?: string;
  logoUrl?: string | null;
}

export async function updateShop(
  shopId: string,
  input: ShopUpdateInput,
): Promise<Shop> {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body.name = input.name;
  if (input.address !== undefined) body.address = input.address;
  if (input.gstin !== undefined) body.gstin = input.gstin;
  if (input.logoUrl !== undefined) body.logo_url = input.logoUrl;
  const shop = await apiRequest<ApiShop>(
    `/shops/${encodeURIComponent(shopId)}`,
    { method: "PUT", body: JSON.stringify(body) },
  );
  return mapShop(shop);
}

export async function fetchShops(): Promise<Shop[]> {
  const shops = await apiRequest<ApiShop[]>("/shops");
  return shops.map(mapShop);
}

export async function fetchProducts(
  shopId: string,
  q = "",
  page = 1,
  pageSize = 30,
): Promise<Page<Product>> {
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
  });
  if (q.trim()) params.set("q", q.trim());
  const response = await apiRequest<ApiPage<ApiProduct>>(
    `/products?${params.toString()}`,
  );
  return { ...response, items: response.items.map(mapProduct) };
}

/* ---------------------- Product management ---------------------- */

export interface ManagedVariantInput {
  id?: number;
  size: string;
  sku?: string | null;
  barcode?: string | null;
  stock: number;
  unitPrice: number;
  mrp: number;
  purchasePrice?: number | null;
  taxPercent?: number | null;
}

export interface ManagedImageInput {
  url: string;
  alt?: string;
  kind?: "gallery" | "size_chart";
}

export interface UpdateManagedProductInput {
  name: string;
  category: string;
  description: string;
  unitPrice: number;
  mrp: number;
  priceWithTax: number;
  taxPercent: number;
  purchasePrice: number;
  isOnline: boolean;
  isNotForSale: boolean;
  brand: string;
  color: string;
  ageRange: string;
  sizeSystem: string;
  fit: string;
  material: string;
  care: string;
  occasion: string;
  season: string;
  gender: string;
  safetyInfo: string;
  status?: string;
  tags?: string[];
  images?: ManagedImageInput[];
  variants: ManagedVariantInput[];
}

export interface ImportReport {
  kind: string;
  shop_id: string;
  filename: string;
  dry_run: boolean;
  rows_read: number;
  created: number;
  updated: number;
  skipped: number;
  errors: { row: number; message: string }[];
  details: Record<string, number>;
}

function mapManagedProduct(product: ApiProduct): ManagedProduct {
  return ManagedProductSchema.parse({
    id: product.id,
    shopId: product.shop_id,
    name: product.name,
    category: product.category,
    description: product.description,
    unitPrice: product.unit_price,
    mrp: product.mrp ?? 0,
    priceWithTax: product.price_with_tax,
    taxPercent: product.tax_percent,
    purchasePrice: product.purchase_price,
    isOnline: product.is_online,
    isNotForSale: product.is_not_for_sale,
    status: product.status,
    brand: product.brand ?? "",
    color: product.color ?? "",
    ageRange: product.age_range ?? "",
    sizeSystem: product.size_system ?? "",
    fit: product.fit ?? "",
    material: product.material ?? "",
    care: product.care ?? "",
    occasion: product.occasion ?? "",
    season: product.season ?? "",
    gender: product.gender ?? "unisex",
    safetyInfo: product.safety_info ?? "",
    moderationState: product.moderation_state ?? "approved",
    tags: (product.tags ?? []).map((tag) => tag.name),
    images: (product.images ?? []).map((image) => ({
      url: image.url,
      alt: image.alt ?? "",
      kind: image.kind === "size_chart" ? "size_chart" : "gallery",
    })),
    variants: (product.variants ?? []).map((variant) => ({
      id: variant.id,
      size: variant.size,
      sku: variant.sku,
      barcode: variant.barcode,
      stock: variant.stock,
      unitPrice: variant.unit_price,
      mrp: variant.mrp ?? 0,
      purchasePrice: variant.purchase_price ?? null,
      taxPercent: variant.tax_percent ?? null,
    })),
  });
}

export async function fetchManagedProducts(
  shopId: string,
  q = "",
  page = 1,
  pageSize = 25,
): Promise<Page<ManagedProduct>> {
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
  });
  if (q.trim()) params.set("q", q.trim());
  const response = await apiRequest<ApiPage<ApiProduct>>(
    `/products?${params.toString()}`,
  );
  return { ...response, items: response.items.map(mapManagedProduct) };
}

export async function updateManagedProduct(
  productId: number,
  input: UpdateManagedProductInput,
): Promise<ManagedProduct> {
  const product = await apiRequest<ApiProduct>(`/products/${productId}`, {
    method: "PATCH",
    body: JSON.stringify({
      name: input.name,
      category: input.category,
      description: input.description,
      unit_price: input.unitPrice,
      mrp: input.mrp,
      price_with_tax: input.priceWithTax,
      tax_percent: input.taxPercent,
      purchase_price: input.purchasePrice,
      is_online: input.isOnline,
      is_not_for_sale: input.isNotForSale,
      brand: input.brand,
      color: input.color,
      age_range: input.ageRange,
      size_system: input.sizeSystem,
      fit: input.fit,
      material: input.material,
      care: input.care,
      occasion: input.occasion,
      season: input.season,
      gender: input.gender,
      safety_info: input.safetyInfo,
      status: input.status,
      tags: input.tags ?? [],
      images: (input.images ?? []).map((image, index) => ({
        url: image.url,
        alt: image.alt ?? "",
        kind: image.kind ?? "gallery",
        position: index,
      })),
      variants: input.variants.map((variant) => ({
        id: variant.id,
        size: variant.size,
        sku: variant.sku || null,
        barcode: variant.barcode || null,
        stock: variant.stock,
        unit_price: variant.unitPrice,
        mrp: variant.mrp,
        purchase_price: variant.purchasePrice ?? null,
        tax_percent: variant.taxPercent ?? null,
      })),
    }),
  });
  return mapManagedProduct(product);
}

function mapMediaAsset(asset: ApiMediaAsset): MediaAsset {
  return MediaAssetSchema.parse({
    id: asset.id,
    shopId: asset.shop_id,
    url: asset.url,
    filename: asset.filename ?? "",
    contentType: asset.content_type ?? "",
    sizeBytes: asset.size_bytes ?? 0,
    alt: asset.alt ?? "",
  });
}

export async function fetchMediaLibrary(shopId: string): Promise<MediaAsset[]> {
  const params = new URLSearchParams({ shop_id: shopId });
  const rows = await apiRequest<ApiMediaAsset[]>(`/media?${params.toString()}`);
  return rows.map(mapMediaAsset);
}

export async function uploadMediaFile(
  shopId: string,
  file: File,
  alt = "",
): Promise<MediaAsset> {
  const form = new FormData();
  form.append("file", file);
  if (alt.trim()) form.append("alt", alt.trim());
  const params = new URLSearchParams({ shop_id: shopId });
  const asset = await apiRequest<ApiMediaAsset>(`/media?${params.toString()}`, {
    method: "POST",
    body: form,
  });
  return mapMediaAsset(asset);
}

export async function deleteMediaAsset(
  shopId: string,
  assetId: number,
): Promise<void> {
  const params = new URLSearchParams({ shop_id: shopId });
  await apiRequest(`/media/${assetId}?${params.toString()}`, { method: "DELETE" });
}

export async function importProductsFile(
  shopId: string,
  file: File,
  dryRun = false,
): Promise<ImportReport> {
  const form = new FormData();
  form.append("file", file);
  const params = new URLSearchParams({
    shop_id: shopId,
    dry_run: String(dryRun),
  });
  return apiRequest<ImportReport>(`/imports/products?${params.toString()}`, {
    method: "POST",
    body: form,
  });
}

export interface PatchManagedProductInput {
  name?: string;
  category?: string;
  description?: string;
  unitPrice?: number;
  mrp?: number;
  priceWithTax?: number;
  taxPercent?: number;
  isOnline?: boolean;
  isNotForSale?: boolean;
  status?: string;
  tags?: string[];
}

/** Lightweight partial PATCH used for inline edits (e.g. tax %). */
export async function patchManagedProduct(
  productId: number,
  patch: PatchManagedProductInput,
): Promise<ManagedProduct> {
  const body: Record<string, unknown> = {};
  if (patch.name !== undefined) body.name = patch.name;
  if (patch.category !== undefined) body.category = patch.category;
  if (patch.description !== undefined) body.description = patch.description;
  if (patch.unitPrice !== undefined) body.unit_price = patch.unitPrice;
  if (patch.mrp !== undefined) body.mrp = patch.mrp;
  if (patch.priceWithTax !== undefined) body.price_with_tax = patch.priceWithTax;
  if (patch.taxPercent !== undefined) body.tax_percent = patch.taxPercent;
  if (patch.isOnline !== undefined) body.is_online = patch.isOnline;
  if (patch.isNotForSale !== undefined) body.is_not_for_sale = patch.isNotForSale;
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.tags !== undefined) body.tags = patch.tags;
  const product = await apiRequest<ApiProduct>(`/products/${productId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return mapManagedProduct(product);
}

export interface BulkTagInput {
  tag: string;
  productIds?: number[];
  applyToAll?: boolean;
  q?: string;
  remove?: boolean;
}

export async function bulkTagProducts(
  shopId: string,
  input: BulkTagInput,
): Promise<BulkTagResult> {
  const result = await apiRequest<{ tag: string; updated: number; total: number }>(
    `/products/bulk-tag?shop_id=${encodeURIComponent(shopId)}`,
    {
      method: "POST",
      body: JSON.stringify({
        tag: input.tag,
        product_ids: input.productIds ?? [],
        apply_to_all: input.applyToAll ?? false,
        q: input.q ?? "",
        remove: input.remove ?? false,
      }),
    },
  );
  return BulkTagResultSchema.parse(result);
}

export async function deleteManagedProduct(productId: number): Promise<void> {
  await apiRequest(`/products/${productId}`, { method: "DELETE" });
}

export async function bulkDeleteManagedProducts(
  productIds: number[],
): Promise<{ deleted: number; total: number }> {
  return apiRequest<{ deleted: number; total: number }>("/products/bulk-delete", {
    method: "POST",
    body: JSON.stringify({ product_ids: productIds }),
  });
}

/* ---------------------- Tag discounts (auto offers) ---------------------- */

interface ApiTagDiscount {
  id: number;
  shop_id: string;
  tag_id: number;
  tag_name: string;
  name: string;
  rule_type: string;
  tiers: { min_qty?: number; minQty?: number; percent?: number }[];
  status: string;
}

function mapTagDiscount(row: ApiTagDiscount): TagDiscount {
  return TagDiscountSchema.parse({
    id: row.id,
    shopId: row.shop_id,
    tagId: row.tag_id,
    tagName: row.tag_name ?? "",
    name: row.name ?? "",
    ruleType: row.rule_type === "bogo" ? "bogo" : "tiered",
    tiers: (row.tiers ?? []).map((tier) => ({
      minQty: Number(tier.min_qty ?? tier.minQty ?? 1),
      percent: Number(tier.percent ?? 0),
    })),
    status: row.status === "inactive" ? "inactive" : "active",
  });
}

export interface SaveTagDiscountInput {
  tagId?: number;
  tagName?: string;
  name?: string;
  ruleType: "bogo" | "tiered";
  tiers: { minQty: number; percent: number }[];
  status?: "active" | "inactive";
}

export async function fetchTagDiscounts(shopId: string): Promise<TagDiscount[]> {
  const rows = await apiRequest<ApiTagDiscount[]>(
    `/tag-discounts?shop_id=${encodeURIComponent(shopId)}`,
  );
  return rows.map(mapTagDiscount);
}

export async function saveTagDiscount(
  shopId: string,
  input: SaveTagDiscountInput,
): Promise<TagDiscount> {
  const row = await apiRequest<ApiTagDiscount>(
    `/tag-discounts?shop_id=${encodeURIComponent(shopId)}`,
    {
      method: "POST",
      body: JSON.stringify({
        tag_id: input.tagId,
        tag_name: input.tagName,
        name: input.name ?? "",
        rule_type: input.ruleType,
        tiers: input.tiers.map((tier) => ({
          min_qty: tier.minQty,
          percent: tier.percent,
        })),
        status: input.status ?? "active",
      }),
    },
  );
  return mapTagDiscount(row);
}

export async function deleteTagDiscount(ruleId: number): Promise<void> {
  await apiRequest(`/tag-discounts/${ruleId}`, { method: "DELETE" });
}

export async function fetchCustomers(
  shopId: string,
  q = "",
  page = 1,
  pageSize = 50,
  tag = "",
): Promise<Page<Customer>> {
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
  });
  if (q.trim()) params.set("q", q.trim());
  if (tag.trim()) params.set("tag", tag.trim());
  const response = await apiRequest<ApiPage<ApiCustomer>>(
    `/customers?${params.toString()}`,
  );
  return { ...response, items: response.items.map(mapCustomer) };
}

export interface CustomerTagStat {
  tag: string;
  count: number;
}

export async function fetchCustomerTags(
  shopId: string,
): Promise<CustomerTagStat[]> {
  return apiRequest<CustomerTagStat[]>(
    `/customers/tags?shop_id=${encodeURIComponent(shopId)}`,
  );
}

/* ------------------------------- Leads ------------------------------- */

interface ApiLead {
  id: number;
  shop_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  city: string | null;
  source: string;
  stage: string;
  notes: string | null;
  tags: string[] | string | null;
  assigned_employee_id: number | null;
  customer_id: number | null;
  lead_type?: string | null;
  platform_lead_id?: number | null;
  converted_at: string | null;
  last_contacted_at: string | null;
  created_at: string;
}

function mapLead(lead: ApiLead): Lead {
  return LeadSchema.parse({
    id: String(lead.id),
    shopId: lead.shop_id,
    name: lead.name,
    phone: lead.phone ?? undefined,
    email: lead.email ?? undefined,
    company: lead.company ?? undefined,
    city: lead.city ?? undefined,
    source: lead.source ?? "manual",
    stage: lead.stage as LeadStage,
    notes: lead.notes ?? undefined,
    tags: parseCustomerTags(lead.tags),
    assignedEmployeeId:
      lead.assigned_employee_id == null ? null : String(lead.assigned_employee_id),
    customerId: lead.customer_id == null ? null : String(lead.customer_id),
    leadType: lead.lead_type === "platform" ? "platform" : "shop",
    platformLeadId: lead.platform_lead_id ?? null,
    convertedAt: lead.converted_at,
    createdAt: lead.created_at,
  });
}

export interface LeadInput {
  name: string;
  phone?: string;
  email?: string;
  company?: string;
  city?: string;
  source?: string;
  stage?: LeadStage;
  notes?: string;
  tags?: string[];
  assignedEmployeeId?: string;
}

function leadBody(input: Partial<LeadInput>) {
  return {
    name: input.name,
    phone: input.phone,
    email: input.email,
    company: input.company,
    city: input.city,
    source: input.source,
    stage: input.stage,
    notes: input.notes,
    tags: input.tags,
    assigned_employee_id:
      input.assignedEmployeeId === undefined || input.assignedEmployeeId === ""
        ? undefined
        : Number(input.assignedEmployeeId),
  };
}

export async function fetchLeads(
  shopId: string,
  opts: {
    q?: string;
    page?: number;
    pageSize?: number;
    stage?: string;
    source?: string;
  } = {},
): Promise<Page<Lead>> {
  const { q = "", page = 1, pageSize = 50, stage = "", source = "" } = opts;
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
  });
  if (q.trim()) params.set("q", q.trim());
  if (stage.trim()) params.set("stage", stage.trim());
  if (source.trim()) params.set("source", source.trim());
  const response = await apiRequest<ApiPage<ApiLead>>(`/leads?${params.toString()}`);
  return { ...response, items: response.items.map(mapLead) };
}

export async function fetchLeadSummary(shopId: string): Promise<LeadSummary> {
  const summary = await apiRequest<{
    total: number;
    new: number;
    contacted: number;
    qualified: number;
    converted: number;
    lost: number;
    without_phone?: number;
  }>(`/leads/summary?shop_id=${encodeURIComponent(shopId)}`);
  return LeadSummarySchema.parse({
    ...summary,
    withoutPhone: summary.without_phone ?? 0,
  });
}

export async function fetchLeadSources(shopId: string): Promise<LeadSource[]> {
  const rows = await apiRequest<{ source: string; count: number }[]>(
    `/leads/sources?shop_id=${encodeURIComponent(shopId)}`,
  );
  return rows.map((row) => LeadSourceSchema.parse(row));
}

export async function createLead(
  shopId: string,
  input: LeadInput,
): Promise<Lead> {
  const lead = await apiRequest<ApiLead>(
    `/leads?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST", body: JSON.stringify(leadBody(input)) },
  );
  return mapLead(lead);
}

export async function updateLead(
  shopId: string,
  leadId: string,
  input: Partial<LeadInput>,
): Promise<Lead> {
  const lead = await apiRequest<ApiLead>(`/leads/${leadId}`, {
    method: "PATCH",
    body: JSON.stringify(leadBody(input)),
  });
  return mapLead(lead);
}

export interface LeadConvertResult {
  lead: Lead;
  customer: Customer;
}

export async function convertLead(
  shopId: string,
  leadId: string,
): Promise<LeadConvertResult> {
  const result = await apiRequest<{ lead: ApiLead; customer: ApiCustomer }>(
    `/leads/${leadId}/convert?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST" },
  );
  return { lead: mapLead(result.lead), customer: mapCustomer(result.customer) };
}

export async function deleteLead(leadId: string): Promise<void> {
  await apiRequest(`/leads/${leadId}`, { method: "DELETE" });
}

export async function deleteLeadsWithoutPhone(shopId: string): Promise<number> {
  const result = await apiRequest<{ deleted: number }>(
    `/leads/without-phone?shop_id=${encodeURIComponent(shopId)}`,
    { method: "DELETE" },
  );
  return result.deleted ?? 0;
}

/* ----------------------- Platform lead marketplace ----------------------- */

export interface PlatformLeadFilters {
  q?: string;
  gender?: string;
  incomeGroup?: string;
  occupation?: string;
  occupationLevel?: string;
  educationLevel?: string;
  ethnicity?: string;
  primaryLanguage?: string;
  city?: string;
  state?: string;
  pincode?: string;
  geoTier?: string;
  maritalStatus?: string;
  ageBand?: string;
  minAge?: number | null;
  maxAge?: number | null;
  hasKids?: boolean | null;
  purchaseFrequency?: string;
  preferredChannel?: string;
  preferredPayment?: string;
  sourceKind?: string;
  minSpend?: number | null;
  maxSpend?: number | null;
  minOrderCount?: number | null;
  minLeadScore?: number | null;
  minQualityScore?: number | null;
  tag?: string;
  facets?: Record<string, string[]>;
}

interface ApiPlatformLeadFacetValue {
  value: string;
  label: string;
  count: number;
}

function mapPlatformFacetValues(
  input: Record<string, ApiPlatformLeadFacetValue[]> | undefined,
): Record<string, { value: string; label: string; count: number }[]> {
  const out: Record<string, { value: string; label: string; count: number }[]> = {};
  for (const [key, rows] of Object.entries(input ?? {})) {
    out[key] = (rows ?? []).map((row) => ({
      value: row.value,
      label: row.label ?? row.value,
      count: row.count ?? 0,
    }));
  }
  return out;
}

export async function fetchPlatformLeadFacets(shopId: string): Promise<PlatformLeadFacets> {
  const raw = await apiRequest<{
    total_active: number;
    fields: Record<string, ApiPlatformLeadFacetValue[]>;
    facets: Record<string, ApiPlatformLeadFacetValue[]>;
  }>(`/platform-leads/facets?shop_id=${encodeURIComponent(shopId)}`);
  return PlatformLeadFacetsSchema.parse({
    totalActive: raw.total_active ?? 0,
    fields: mapPlatformFacetValues(raw.fields),
    facets: mapPlatformFacetValues(raw.facets),
  });
}

interface ApiPlatformLeadCard {
  id: number;
  external_ref: string;
  display_name: string;
  gender: string;
  age_years: number | null;
  age_band: string;
  income_group: string;
  occupation: string;
  occupation_level: string;
  education_level: string;
  ethnicity: string;
  primary_language: string;
  city: string;
  state: string;
  pincode: string;
  geo_tier: string;
  marital_status: string;
  has_kids: boolean;
  kids_count: number;
  household_size: number | null;
  purchase_total_spend: number;
  purchase_order_count: number;
  purchase_avg_order_value: number;
  last_purchase_at: string | null;
  purchase_frequency: string;
  preferred_channel: string;
  preferred_payment: string;
  lead_score: number;
  quality_score: number;
  source_kind: string;
  source_name: string;
  tags: string[];
  facets: Record<string, string[]>;
  phone_hint: string;
  email_hint: string;
  phone_verified: boolean;
  email_verified: boolean;
  whatsapp_verified: boolean;
  consent_status: string;
  consent_channels: Record<string, boolean>;
  purchased: boolean;
}

function mapPlatformLeadCard(card: ApiPlatformLeadCard) {
  return PlatformLeadCardSchema.parse({
    id: card.id,
    externalRef: card.external_ref ?? "",
    displayName: card.display_name ?? "",
    gender: card.gender ?? "unknown",
    ageYears: card.age_years ?? null,
    ageBand: card.age_band ?? "",
    incomeGroup: card.income_group ?? "",
    occupation: card.occupation ?? "",
    occupationLevel: card.occupation_level ?? "",
    educationLevel: card.education_level ?? "",
    ethnicity: card.ethnicity ?? "",
    primaryLanguage: card.primary_language ?? "",
    city: card.city ?? "",
    state: card.state ?? "",
    pincode: card.pincode ?? "",
    geoTier: card.geo_tier ?? "",
    maritalStatus: card.marital_status ?? "",
    hasKids: card.has_kids ?? false,
    kidsCount: card.kids_count ?? 0,
    householdSize: card.household_size ?? null,
    purchaseTotalSpend: card.purchase_total_spend ?? 0,
    purchaseOrderCount: card.purchase_order_count ?? 0,
    purchaseAvgOrderValue: card.purchase_avg_order_value ?? 0,
    lastPurchaseAt: card.last_purchase_at ?? null,
    purchaseFrequency: card.purchase_frequency ?? "",
    preferredChannel: card.preferred_channel ?? "",
    preferredPayment: card.preferred_payment ?? "",
    leadScore: card.lead_score ?? 50,
    qualityScore: card.quality_score ?? 50,
    sourceKind: card.source_kind ?? "",
    sourceName: card.source_name ?? "",
    tags: card.tags ?? [],
    facets: card.facets ?? {},
    phoneHint: card.phone_hint ?? "",
    emailHint: card.email_hint ?? "",
    phoneVerified: card.phone_verified ?? false,
    emailVerified: card.email_verified ?? false,
    whatsappVerified: card.whatsapp_verified ?? false,
    consentStatus: card.consent_status ?? "",
    consentChannels: card.consent_channels ?? {},
    purchased: card.purchased ?? false,
  });
}

function platformFilterParams(filters: PlatformLeadFilters): Record<string, string> {
  const out: Record<string, string> = {};
  if (filters.q?.trim()) out.q = filters.q.trim();
  if (filters.gender) out.gender = filters.gender;
  if (filters.incomeGroup) out.income_group = filters.incomeGroup;
  if (filters.occupation) out.occupation = filters.occupation;
  if (filters.occupationLevel) out.occupation_level = filters.occupationLevel;
  if (filters.educationLevel) out.education_level = filters.educationLevel;
  if (filters.ethnicity) out.ethnicity = filters.ethnicity;
  if (filters.primaryLanguage) out.primary_language = filters.primaryLanguage;
  if (filters.city) out.city = filters.city;
  if (filters.state) out.state = filters.state;
  if (filters.pincode) out.pincode = filters.pincode;
  if (filters.geoTier) out.geo_tier = filters.geoTier;
  if (filters.maritalStatus) out.marital_status = filters.maritalStatus;
  if (filters.ageBand) out.age_band = filters.ageBand;
  if (filters.minAge != null) out.min_age = String(filters.minAge);
  if (filters.maxAge != null) out.max_age = String(filters.maxAge);
  if (filters.hasKids != null) out.has_kids = String(filters.hasKids);
  if (filters.purchaseFrequency) out.purchase_frequency = filters.purchaseFrequency;
  if (filters.preferredChannel) out.preferred_channel = filters.preferredChannel;
  if (filters.preferredPayment) out.preferred_payment = filters.preferredPayment;
  if (filters.sourceKind) out.source_kind = filters.sourceKind;
  if (filters.minSpend != null) out.min_spend = String(filters.minSpend);
  if (filters.maxSpend != null) out.max_spend = String(filters.maxSpend);
  if (filters.minOrderCount != null) out.min_order_count = String(filters.minOrderCount);
  if (filters.minLeadScore != null) out.min_lead_score = String(filters.minLeadScore);
  if (filters.minQualityScore != null) out.min_quality_score = String(filters.minQualityScore);
  if (filters.tag?.trim()) out.tag = filters.tag.trim();
  if (filters.facets && Object.keys(filters.facets).length > 0) {
    out.facets = JSON.stringify(filters.facets);
  }
  return out;
}

function platformFilterBody(filters: PlatformLeadFilters) {
  const body: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(platformFilterParams(filters))) {
    if (key === "facets") {
      body.facets = filters.facets ?? {};
    } else if (["min_age", "max_age", "has_kids", "min_spend", "max_spend", "min_order_count", "min_lead_score", "min_quality_score"].includes(key)) {
      const num = Number(value);
      body[key] = key === "has_kids" ? value === "true" : num;
    } else {
      body[key] = value;
    }
  }
  return body;
}

export async function fetchPlatformLeads(
  shopId: string,
  filters: PlatformLeadFilters = {},
  opts: { limit?: number; offset?: number } = {},
): Promise<PlatformLeadPage> {
  const { limit = 50, offset = 0 } = opts;
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(limit),
    offset: String(offset),
    ...platformFilterParams(filters),
  });
  const raw = await apiRequest<{
    items: ApiPlatformLeadCard[];
    total: number;
    limit: number;
    offset: number;
    credits_per_lead: number;
  }>(`/platform-leads?${params.toString()}`);
  return PlatformLeadPageSchema.parse({
    items: (raw.items ?? []).map(mapPlatformLeadCard),
    total: raw.total ?? 0,
    limit: raw.limit ?? limit,
    offset: raw.offset ?? offset,
    creditsPerLead: raw.credits_per_lead ?? 10,
  });
}

export interface PlatformLeadPurchaseRequest {
  filters?: PlatformLeadFilters;
  leadIds?: number[];
  maxLeads?: number | null;
}

export async function quotePlatformLeads(
  shopId: string,
  request: PlatformLeadPurchaseRequest = {},
): Promise<PlatformLeadQuote> {
  const raw = await apiRequest<{
    total_matching: number;
    already_owned: number;
    purchasable: number;
    credits_per_lead: number;
    credits_total: number;
    wallet_balance: number;
  }>(`/platform-leads/quote?shop_id=${encodeURIComponent(shopId)}`, {
    method: "POST",
    body: JSON.stringify({
      filters: platformFilterBody(request.filters ?? {}),
      lead_ids: request.leadIds ?? [],
      max_leads: request.maxLeads ?? null,
    }),
  });
  return PlatformLeadQuoteSchema.parse({
    totalMatching: raw.total_matching ?? 0,
    alreadyOwned: raw.already_owned ?? 0,
    purchasable: raw.purchasable ?? 0,
    creditsPerLead: raw.credits_per_lead ?? 10,
    creditsTotal: raw.credits_total ?? 0,
    walletBalance: raw.wallet_balance ?? 0,
  });
}

export async function purchasePlatformLeads(
  shopId: string,
  request: PlatformLeadPurchaseRequest = {},
): Promise<PlatformLeadPurchase> {
  const raw = await apiRequest<{
    order_id: number;
    purchased: number;
    skipped_owned: number;
    skipped_ineligible: number;
    credits_per_lead: number;
    credits_spent: number;
    balance_after: number;
    platform_lead_ids: number[];
    shop_lead_ids: number[];
  }>(`/platform-leads/purchase?shop_id=${encodeURIComponent(shopId)}`, {
    method: "POST",
    body: JSON.stringify({
      filters: request.filters ? platformFilterBody(request.filters) : null,
      lead_ids: request.leadIds ?? [],
      max_leads: request.maxLeads ?? null,
    }),
  });
  return PlatformLeadPurchaseSchema.parse({
    orderId: raw.order_id,
    purchased: raw.purchased ?? 0,
    skippedOwned: raw.skipped_owned ?? 0,
    skippedIneligible: raw.skipped_ineligible ?? 0,
    creditsPerLead: raw.credits_per_lead ?? 10,
    creditsSpent: raw.credits_spent ?? 0,
    balanceAfter: raw.balance_after ?? 0,
    platformLeadIds: raw.platform_lead_ids ?? [],
    shopLeadIds: raw.shop_lead_ids ?? [],
  });
}

interface ApiPurchasedLead {
  purchase_id: number;
  platform_lead_id: number;
  shop_lead_id: number | null;
  name: string;
  phone: string | null;
  email: string | null;
  whatsapp: string | null;
  gender: string;
  age_years: number | null;
  age_band: string;
  income_group: string;
  occupation: string;
  education_level: string;
  primary_language: string;
  city: string;
  state: string;
  pincode: string;
  purchase_total_spend: number;
  purchase_order_count: number;
  lead_score: number;
  source_kind: string;
  source_name: string;
  consent_channels: Record<string, boolean>;
  credits_spent: number;
  status: string;
  purchased_at: string | null;
}

export async function fetchPurchasedLeads(
  shopId: string,
  opts: { limit?: number; offset?: number } = {},
): Promise<PurchasedLeadPage> {
  const { limit = 50, offset = 0 } = opts;
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(limit),
    offset: String(offset),
  });
  const raw = await apiRequest<{
    items: ApiPurchasedLead[];
    total: number;
    limit: number;
    offset: number;
  }>(`/platform-leads/purchased?${params.toString()}`);
  return PurchasedLeadPageSchema.parse({
    items: (raw.items ?? []).map((item) => ({
      purchaseId: item.purchase_id,
      platformLeadId: item.platform_lead_id,
      shopLeadId: item.shop_lead_id ?? null,
      name: item.name ?? "",
      phone: item.phone ?? null,
      email: item.email ?? null,
      whatsapp: item.whatsapp ?? null,
      gender: item.gender ?? "",
      ageYears: item.age_years ?? null,
      ageBand: item.age_band ?? "",
      incomeGroup: item.income_group ?? "",
      occupation: item.occupation ?? "",
      educationLevel: item.education_level ?? "",
      primaryLanguage: item.primary_language ?? "",
      city: item.city ?? "",
      state: item.state ?? "",
      pincode: item.pincode ?? "",
      purchaseTotalSpend: item.purchase_total_spend ?? 0,
      purchaseOrderCount: item.purchase_order_count ?? 0,
      leadScore: item.lead_score ?? 0,
      sourceKind: item.source_kind ?? "",
      sourceName: item.source_name ?? "",
      consentChannels: item.consent_channels ?? {},
      creditsSpent: item.credits_spent ?? 0,
      status: item.status ?? "active",
      purchasedAt: item.purchased_at ?? null,
    })),
    total: raw.total ?? 0,
    limit: raw.limit ?? limit,
    offset: raw.offset ?? offset,
  });
}

export async function importPlatformLeadsFile(
  file: File,
  dryRun = false,
): Promise<ImportReport> {
  const form = new FormData();
  form.append("file", file);
  return apiRequest<ImportReport>(
    `/platform-leads/import?dry_run=${dryRun ? "true" : "false"}`,
    { method: "POST", body: form },
  );
}

export async function importLeadsFile(
  shopId: string,
  file: File,
  dryRun = false,
): Promise<ImportReport> {
  const form = new FormData();
  form.append("file", file);
  const params = new URLSearchParams({
    shop_id: shopId,
    dry_run: String(dryRun),
  });
  return apiRequest<ImportReport>(`/imports/leads?${params.toString()}`, {
    method: "POST",
    body: form,
  });
}

export async function importSalesFiles(
  shopId: string,
  salesFile: File,
  itemsFile: File,
  dryRun = false,
): Promise<ImportReport> {
  const form = new FormData();
  form.append("sales_file", salesFile);
  form.append("items_file", itemsFile);
  const params = new URLSearchParams({
    shop_id: shopId,
    dry_run: String(dryRun),
  });
  return apiRequest<ImportReport>(`/imports/sales?${params.toString()}`, {
    method: "POST",
    body: form,
  });
}

export async function fetchLeadWallet(shopId: string): Promise<LeadWallet> {
  const raw = await apiRequest<{ shop_id: string; balance: number; updated_at: string | null }>(
    `/lead-wallet?shop_id=${encodeURIComponent(shopId)}`,
  );
  return LeadWalletSchema.parse({
    shopId: raw.shop_id,
    balance: raw.balance ?? 0,
    updatedAt: raw.updated_at ?? null,
  });
}

export async function fetchLeadWalletLedger(
  shopId: string,
  limit = 100,
): Promise<LeadCreditLedger[]> {
  const rows = await apiRequest<
    {
      id: number;
      delta: number;
      reason: string;
      balance_after: number;
      ref_type: string;
      ref_id: string;
      note: string;
      created_at: string | null;
    }[]
  >(`/lead-wallet/ledger?shop_id=${encodeURIComponent(shopId)}&limit=${limit}`);
  return rows.map((row) =>
    LeadCreditLedgerSchema.parse({
      id: row.id,
      delta: row.delta,
      reason: row.reason ?? "",
      balanceAfter: row.balance_after ?? 0,
      refType: row.ref_type ?? "",
      refId: row.ref_id ?? "",
      note: row.note ?? "",
      createdAt: row.created_at ?? null,
    }),
  );
}

export async function topupLeadWallet(
  shopId: string,
  credits: number,
  note = "",
): Promise<LeadWallet> {
  const raw = await apiRequest<{ shop_id: string; balance: number; updated_at: string | null }>(
    `/lead-wallet/topup?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST", body: JSON.stringify({ credits, note }) },
  );
  return LeadWalletSchema.parse({
    shopId: raw.shop_id,
    balance: raw.balance ?? 0,
    updatedAt: raw.updated_at ?? null,
  });
}

/* --------------------------- Segments --------------------------- */

interface ApiSegment {
  id: number;
  shop_id: string;
  name: string;
  description: string;
  audience: string;
  filters: Record<string, unknown>;
  member_count: number;
  created_at?: string | null;
}

function mapFiltersFromApi(
  raw: Record<string, unknown> | null | undefined,
): SegmentFilters {
  const f = raw ?? {};
  return SegmentFiltersSchema.parse({
    tags: (f.tags as string[] | undefined) ?? [],
    tagMatch: (f.tag_match as "any" | "all" | undefined) ?? "any",
    city: (f.city as string | null | undefined) ?? null,
    createdWithinDays: (f.created_within_days as number | null | undefined) ?? null,
    minTotalSpend: (f.min_total_spend as number | null | undefined) ?? null,
    maxTotalSpend: (f.max_total_spend as number | null | undefined) ?? null,
    minOrders: (f.min_orders as number | null | undefined) ?? null,
    maxOrders: (f.max_orders as number | null | undefined) ?? null,
    minVisits: (f.min_visits as number | null | undefined) ?? null,
    dormantDays: (f.dormant_days as number | null | undefined) ?? null,
    stages: (f.stages as string[] | undefined) ?? [],
    sources: (f.sources as string[] | undefined) ?? [],
  });
}

function mapFiltersToApi(filters: Partial<SegmentFilters>) {
  return {
    tags: filters.tags ?? [],
    tag_match: filters.tagMatch ?? "any",
    city: filters.city || null,
    created_within_days: filters.createdWithinDays ?? null,
    min_total_spend: filters.minTotalSpend ?? null,
    max_total_spend: filters.maxTotalSpend ?? null,
    min_orders: filters.minOrders ?? null,
    max_orders: filters.maxOrders ?? null,
    min_visits: filters.minVisits ?? null,
    dormant_days: filters.dormantDays ?? null,
    stages: filters.stages ?? [],
    sources: filters.sources ?? [],
  };
}

function mapSegment(raw: ApiSegment): Segment {
  return SegmentSchema.parse({
    id: String(raw.id),
    shopId: raw.shop_id,
    name: raw.name,
    description: raw.description ?? "",
    audience: (raw.audience as AudienceType) ?? "customers",
    filters: mapFiltersFromApi(raw.filters),
    memberCount: raw.member_count ?? 0,
    createdAt: raw.created_at ?? undefined,
  });
}

export interface SegmentInput {
  name: string;
  description?: string;
  audience?: AudienceType;
  filters?: SegmentFilters;
}

export async function fetchSegments(shopId: string): Promise<Segment[]> {
  const rows = await apiRequest<ApiSegment[]>(
    `/segments?shop_id=${encodeURIComponent(shopId)}`,
  );
  return rows.map(mapSegment);
}

export async function createSegment(
  shopId: string,
  input: SegmentInput,
): Promise<Segment> {
  const row = await apiRequest<ApiSegment>(
    `/segments?shop_id=${encodeURIComponent(shopId)}`,
    {
      method: "POST",
      body: JSON.stringify({
        name: input.name,
        description: input.description ?? "",
        audience: input.audience ?? "customers",
        filters: mapFiltersToApi(input.filters ?? {}),
      }),
    },
  );
  return mapSegment(row);
}

export async function updateSegment(
  shopId: string,
  segmentId: string,
  input: Partial<SegmentInput>,
): Promise<Segment> {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body.name = input.name;
  if (input.description !== undefined) body.description = input.description;
  if (input.audience !== undefined) body.audience = input.audience;
  if (input.filters !== undefined) body.filters = mapFiltersToApi(input.filters);
  const row = await apiRequest<ApiSegment>(`/segments/${segmentId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return mapSegment(row);
}

export async function deleteSegment(
  _shopId: string,
  segmentId: string,
): Promise<void> {
  await apiRequest(`/segments/${segmentId}`, { method: "DELETE" });
}

interface ApiSegmentMember {
  id: number;
  name: string;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  tags?: string[];
  detail?: string;
  customer_id?: number | null;
}

interface ApiSegmentPreview {
  total: number;
  items: ApiSegmentMember[];
}

function mapSegmentPreview(raw: ApiSegmentPreview): SegmentPreview {
  return SegmentPreviewSchema.parse({
    total: raw.total ?? 0,
    items: (raw.items ?? []).map((member) => ({
      id: String(member.id),
      name: member.name,
      phone: member.phone ?? undefined,
      email: member.email ?? undefined,
      city: member.city ?? undefined,
      tags: member.tags ?? [],
      detail: member.detail ?? "",
      customerId: member.customer_id == null ? null : String(member.customer_id),
    })),
  });
}

export async function previewSegment(
  shopId: string,
  input: { audience: AudienceType; filters: SegmentFilters; limit?: number },
): Promise<SegmentPreview> {
  const raw = await apiRequest<ApiSegmentPreview>(
    `/segments/preview?shop_id=${encodeURIComponent(shopId)}`,
    {
      method: "POST",
      body: JSON.stringify({
        audience: input.audience,
        filters: mapFiltersToApi(input.filters),
        limit: input.limit ?? 10,
      }),
    },
  );
  return mapSegmentPreview(raw);
}

export async function fetchSegmentMembers(
  _shopId: string,
  segmentId: string,
  limit = 50,
): Promise<SegmentPreview> {
  const raw = await apiRequest<ApiSegmentPreview>(
    `/segments/${segmentId}/members?limit=${limit}`,
  );
  return mapSegmentPreview(raw);
}

/* --------------------------- Campaigns --------------------------- */

interface ApiCampaign {
  id: number;
  shop_id: string;
  name: string;
  channel: string;
  segment_id: number | null;
  segment_name: string | null;
  audience: string;
  filters: Record<string, unknown>;
  message: string;
  offer_code: string;
  status: string;
  scheduled_at: string | null;
  notes: string;
  audience_count: number;
  sent_count: number;
  pending_count: number;
  created_at?: string | null;
}

function mapCampaign(raw: ApiCampaign): Campaign {
  return CampaignSchema.parse({
    id: String(raw.id),
    shopId: raw.shop_id,
    name: raw.name,
    channel: (raw.channel as CampaignChannel) ?? "whatsapp",
    segmentId: raw.segment_id == null ? null : String(raw.segment_id),
    segmentName: raw.segment_name ?? null,
    audience: (raw.audience as AudienceType) ?? "customers",
    filters: mapFiltersFromApi(raw.filters),
    message: raw.message ?? "",
    offerCode: raw.offer_code ?? "",
    status: (raw.status as CampaignStatus) ?? "draft",
    scheduledAt: raw.scheduled_at,
    notes: raw.notes ?? "",
    audienceCount: raw.audience_count ?? 0,
    sentCount: raw.sent_count ?? 0,
    pendingCount: raw.pending_count ?? 0,
    createdAt: raw.created_at ?? undefined,
  });
}

export interface CampaignInput {
  name: string;
  channel?: CampaignChannel;
  segmentId?: string | null;
  audience?: AudienceType;
  filters?: SegmentFilters;
  message?: string;
  offerCode?: string;
  scheduledAt?: string | null;
  notes?: string;
  status?: CampaignStatus;
}

function campaignBody(input: Partial<CampaignInput>) {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body.name = input.name;
  if (input.channel !== undefined) body.channel = input.channel;
  if (input.segmentId !== undefined)
    body.segment_id =
      input.segmentId === null || input.segmentId === ""
        ? null
        : Number(input.segmentId);
  if (input.audience !== undefined) body.audience = input.audience;
  if (input.filters !== undefined) body.filters = mapFiltersToApi(input.filters);
  if (input.message !== undefined) body.message = input.message;
  if (input.offerCode !== undefined) body.offer_code = input.offerCode;
  if (input.scheduledAt !== undefined)
    body.scheduled_at = input.scheduledAt || null;
  if (input.notes !== undefined) body.notes = input.notes;
  if (input.status !== undefined) body.status = input.status;
  return body;
}

export async function fetchCampaigns(
  shopId: string,
  status = "",
): Promise<Campaign[]> {
  const params = new URLSearchParams({ shop_id: shopId });
  if (status.trim()) params.set("status", status.trim());
  const rows = await apiRequest<ApiCampaign[]>(
    `/campaigns?${params.toString()}`,
  );
  return rows.map(mapCampaign);
}

export async function createCampaign(
  shopId: string,
  input: CampaignInput,
): Promise<Campaign> {
  const raw = await apiRequest<ApiCampaign>(
    `/campaigns?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST", body: JSON.stringify(campaignBody(input)) },
  );
  return mapCampaign(raw);
}

export async function updateCampaign(
  _shopId: string,
  campaignId: string,
  input: Partial<CampaignInput>,
): Promise<Campaign> {
  const raw = await apiRequest<ApiCampaign>(`/campaigns/${campaignId}`, {
    method: "PATCH",
    body: JSON.stringify(campaignBody(input)),
  });
  return mapCampaign(raw);
}

export async function deleteCampaign(
  _shopId: string,
  campaignId: string,
): Promise<void> {
  await apiRequest(`/campaigns/${campaignId}`, { method: "DELETE" });
}

export async function previewCampaignAudience(
  _shopId: string,
  campaignId: string,
  limit = 10,
): Promise<SegmentPreview> {
  const raw = await apiRequest<ApiSegmentPreview>(
    `/campaigns/${campaignId}/preview?limit=${limit}`,
  );
  return mapSegmentPreview(raw);
}

export async function fetchCampaignRecipients(
  _shopId: string,
  campaignId: string,
): Promise<CampaignRecipient[]> {
  const rows = await apiRequest<
    {
      id: number;
      campaign_id: number;
      name: string;
      phone: string;
      email: string;
      status: string;
      sent_at: string | null;
      error: string | null;
    }[]
  >(`/campaigns/${campaignId}/recipients`);
  return rows.map((row) =>
    CampaignRecipientSchema.parse({
      id: String(row.id),
      campaignId: String(row.campaign_id),
      name: row.name ?? "",
      phone: row.phone ?? "",
      email: row.email ?? "",
      status: row.status,
      sentAt: row.sent_at,
      error: row.error,
    }),
  );
}

export interface CampaignDispatchResult {
  campaign: Campaign;
  recipientsTotal: number;
  sent: number;
  failed: number;
}

export async function dispatchCampaign(
  _shopId: string,
  campaignId: string,
): Promise<CampaignDispatchResult> {
  const raw = await apiRequest<{
    campaign: ApiCampaign;
    recipients_total: number;
    sent: number;
    failed: number;
  }>(`/campaigns/${campaignId}/dispatch`, { method: "POST" });
  return {
    campaign: mapCampaign(raw.campaign),
    recipientsTotal: raw.recipients_total,
    sent: raw.sent,
    failed: raw.failed,
  };
}

export async function fetchCustomerSummary(shopId: string) {
  const summary = await apiRequest<ApiCustomerSummary>(
    `/customers/summary?shop_id=${encodeURIComponent(shopId)}`,
  );
  return {
    total: summary.total,
    repeatRate: summary.repeat_rate,
    newThisMonth: summary.new_this_month,
    avgSpend: summary.avg_spend,
  };
}

export async function fetchProductSummary(shopId: string) {
  const summary = await apiRequest<ApiProductSummary>(
    `/products/summary?shop_id=${encodeURIComponent(shopId)}`,
  );
  return {
    products: summary.products,
    units: summary.units,
    inventoryValue: summary.inventory_value,
  };
}

export async function fetchCrossStoreAvailability(
  query: string,
  excludeShopId: string,
): Promise<Product[]> {
  const params = new URLSearchParams({ exclude_shop_id: excludeShopId, limit: "100" });
  if (query.trim()) params.set("q", query.trim());
  const products = await apiRequest<ApiProduct[]>(
    `/products/cross-store?${params.toString()}`,
  );
  return products.map(mapProduct);
}

export async function fetchAssistedOrders(referringShopId: string): Promise<AssistedOrder[]> {
  const orders = await apiRequest<ApiAssistedOrder[]>(
    `/assisted-orders?shop_id=${encodeURIComponent(referringShopId)}`,
  );
  return orders.map(mapAssistedOrder);
}

/* ---------------------------- Mutations ---------------------------- */

export async function login(rawInput: LoginInput): Promise<Session> {
  const input = LoginInputSchema.parse(rawInput);
  const response = await apiRequest<{ token: string; employee: ApiEmployee }>(
    "/auth/login",
    { method: "POST", body: JSON.stringify(input) },
  );
  return SessionSchema.parse({
    token: response.token,
    employee: mapEmployee(response.employee),
  });
}

export async function createAssistedOrder(
  rawInput: CreateAssistedOrderInput,
): Promise<AssistedOrder> {
  const input = CreateAssistedOrderInputSchema.parse(rawInput);
  const order = await apiRequest<ApiAssistedOrder>("/assisted-orders", {
    method: "POST",
    body: JSON.stringify({
      product_id: Number(input.productId),
      referring_shop_id: input.referringShopId,
      customer_id: input.customerId ? Number(input.customerId) : undefined,
    }),
  });
  return mapAssistedOrder(order);
}

export async function fetchStaff(shopId: string): Promise<Employee[]> {
  const staff = await apiRequest<ApiEmployee[]>(
    `/staff?shop_id=${encodeURIComponent(shopId)}`,
  );
  return staff.map(mapEmployee);
}

export async function createEmployee(
  _shopId: string,
  rawInput: CreateEmployeeInput,
): Promise<Employee> {
  const input = CreateEmployeeInputSchema.parse(rawInput);
  const employee = await apiRequest<ApiEmployee>("/staff", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return mapEmployee(employee);
}

export async function updateEmployeeStatus(
  _shopId: string,
  employeeId: string,
  status: EmployeeStatus,
): Promise<Employee> {
  const employee = await apiRequest<ApiEmployee>(
    `/staff/${employeeId}/status?status=${encodeURIComponent(status)}`,
    { method: "PATCH" },
  );
  return mapEmployee(employee);
}

export async function updateEmployee(
  employeeId: string,
  rawInput: UpdateEmployeeInput,
): Promise<Employee> {
  const input = UpdateEmployeeInputSchema.parse(rawInput);
  const employee = await apiRequest<ApiEmployee>(`/staff/${employeeId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return mapEmployee(employee);
}

export async function resetEmployeePassword(
  employeeId: string,
  password: string,
): Promise<Employee> {
  const employee = await apiRequest<ApiEmployee>(
    `/staff/${employeeId}/reset-password`,
    { method: "POST", body: JSON.stringify({ password }) },
  );
  return mapEmployee(employee);
}

export async function deleteEmployee(employeeId: string): Promise<void> {
  await apiRequest(`/staff/${employeeId}`, { method: "DELETE" });
}

export async function unlockPos(passcode: string): Promise<boolean> {
  const response = await apiRequest<{ ok: boolean }>("/auth/unlock", {
    method: "POST",
    body: JSON.stringify({ passcode }),
  });
  return Boolean(response.ok);
}

/* ------------------------- POS sales & barcode ------------------------- */

function mapPosSale(sale: ApiPosSale): PosSale {
  return PosSaleSchema.parse({
    id: String(sale.id),
    reference: sale.reference,
    shopId: sale.shop_id,
    customerId: sale.customer_id === null ? null : String(sale.customer_id),
    customerName: sale.customer_name,
    customerPhone: sale.customer_phone ?? null,
    itemsCount: sale.items_count,
    subtotal: sale.subtotal,
    discount: sale.discount,
    discountType: sale.discount_type === "percentage" ? "percentage" : "fixed",
    tagDiscount: sale.tag_discount ?? 0,
    tagDiscounts: (sale.tag_discounts ?? []).map((offer) => ({
      tagName: offer.tag_name,
      ruleType: offer.rule_type === "bogo" ? "bogo" : "tiered",
      qty: offer.qty,
      percent: offer.percent,
      minQty: offer.min_qty,
      freeQty: offer.free_qty,
      discount: offer.discount,
    })),
    discountValue: sale.discount_value,
    payments: sale.payments ?? [],
    tax: sale.tax,
    total: sale.total,
    googleReviewStatus: sale.google_review_status ?? "none",
    googleReviewRequestedAt: sale.google_review_requested_at ?? null,
    googleReviewMarkedAt: sale.google_review_marked_at ?? null,
    googleReviewNote: sale.google_review_note ?? "",
    paymentMethod: sale.payment_method,
    status: sale.status ?? "completed",
    saleDate: sale.sale_date,
    note: sale.note ?? "",
    soldByName: sale.sold_by_name,
    salesEmployeeId:
      sale.sales_employee_id === null || sale.sales_employee_id === undefined
        ? null
        : String(sale.sales_employee_id),
    salesPersonName: sale.sales_person_name,
    createdAt: sale.created_at,
    lines: (sale.lines ?? []).map((line) => ({
      id: String(line.id),
      productId: line.product_id === null ? null : String(line.product_id),
      productName: line.product_name,
      size: line.size,
      qty: line.qty,
      unitPrice: line.unit_price,
      taxPercent: line.tax_percent ?? 0,
      discountType: line.discount_type === "percentage" ? "percentage" : "fixed",
      discountValue: line.discount_value,
      discount: line.discount,
      lineTotal: line.line_total,
      returnedQty: line.returned_qty ?? 0,
    })),
  });
}

export async function fetchProductByBarcode(
  shopId: string,
  barcode: string,
): Promise<Product> {
  const product = await apiRequest<ApiProduct>(
    `/products/barcode/${encodeURIComponent(barcode)}?shop_id=${encodeURIComponent(shopId)}`,
  );
  return mapProduct(product);
}

export interface CustomerInput {
  name: string;
  phone?: string;
  email?: string;
  company?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  notes?: string;
  tags?: string[];
}

export type CustomerUpdateInput = Partial<CustomerInput>;

function customerBody(input: CustomerUpdateInput) {
  return {
    name: input.name,
    phone: input.phone,
    email: input.email,
    company: input.company,
    address_line1: input.addressLine1,
    address_line2: input.addressLine2,
    city: input.city,
    state: input.state,
    pincode: input.pincode,
    country: input.country,
    notes: input.notes,
    tags: input.tags,
  };
}

export async function createCustomer(
  shopId: string,
  input: CustomerInput,
): Promise<Customer> {
  const customer = await apiRequest<ApiCustomer>(
    `/customers?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST", body: JSON.stringify(customerBody(input)) },
  );
  return mapCustomer(customer);
}

export async function fetchPosSales(
  shopId: string,
  dateFrom?: string,
  dateTo?: string,
  page = 1,
  pageSize = 25,
  status: "draft" | "completed" = "completed",
): Promise<PosSalePage> {
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
    status,
  });
  if (dateFrom) params.set("from", dateFrom);
  if (dateTo) params.set("to", dateTo);
  const response = await apiRequest<ApiPage<ApiPosSale> & { total_value?: number }>(
    `/pos-sales?${params.toString()}`,
  );
  return {
    ...response,
    totalValue: response.total_value ?? 0,
    items: response.items.map(mapPosSale),
  };
}

function posSaleBody(input: CreatePosSaleInput) {
  return {
    customer_id: input.customerId ? Number(input.customerId) : undefined,
    sales_employee_id: input.salesEmployeeId
      ? Number(input.salesEmployeeId)
      : undefined,
    payment_method: input.paymentMethod,
    status: input.status ?? "completed",
    discount_type: input.discountType,
    discount_value: input.discountValue,
    sale_date: input.saleDate,
    note: input.note ?? "",
    payments: input.payments.map((payment) => ({
      method: payment.method,
      amount: payment.amount,
    })),
    tax_percent: input.taxPercent ?? 0,
    items: input.items.map((item) => ({
      product_id: item.productId ? Number(item.productId) : undefined,
      product_name: item.productName,
      size: item.size,
      qty: item.qty,
      unit_price: item.unitPrice,
      tax_percent: item.taxPercent,
      discount_type: item.discountType ?? "fixed",
      discount_value: item.discountValue ?? 0,
      allow_oversell: item.allowOversell ?? false,
    })),
  };
}

export async function createPosSale(input: CreatePosSaleInput): Promise<PosSale> {
  const sale = await apiRequest<ApiPosSale>("/pos-sales", {
    method: "POST",
    body: JSON.stringify(posSaleBody(input)),
  });
  return mapPosSale(sale);
}

export async function updatePosSale(
  saleId: string,
  input: CreatePosSaleInput,
): Promise<PosSale> {
  const sale = await apiRequest<ApiPosSale>(`/pos-sales/${saleId}`, {
    method: "PUT",
    body: JSON.stringify(posSaleBody(input)),
  });
  return mapPosSale(sale);
}

export async function deletePosSale(saleId: string): Promise<void> {
  await apiRequest(`/pos-sales/${saleId}`, { method: "DELETE" });
}

interface ApiPurchase {
  id: number;
  reference: string;
  shop_id: string;
  vendor_name: string;
  vendor_phone: string | null;
  category: string;
  description: string;
  bill_number: string;
  amount: number;
  status: string;
  purchase_date: string | null;
  payment_method: string;
  notes: string;
  created_by_employee_id: number | null;
  created_at: string;
  updated_at: string;
}

function mapPurchase(purchase: ApiPurchase): Purchase {
  return PurchaseSchema.parse({
    id: String(purchase.id),
    reference: purchase.reference,
    shopId: purchase.shop_id,
    vendorName: purchase.vendor_name,
    vendorPhone: purchase.vendor_phone,
    category: purchase.category,
    description: purchase.description ?? "",
    billNumber: purchase.bill_number ?? "",
    amount: purchase.amount,
    status: purchase.status,
    purchaseDate: purchase.purchase_date,
    paymentMethod: purchase.payment_method ?? "",
    notes: purchase.notes ?? "",
    createdByEmployeeId:
      purchase.created_by_employee_id === null ||
      purchase.created_by_employee_id === undefined
        ? null
        : String(purchase.created_by_employee_id),
    createdAt: purchase.created_at,
    updatedAt: purchase.updated_at,
  });
}

function purchaseBody(input: PurchaseInput) {
  return {
    vendor_name: input.vendorName,
    vendor_phone: input.vendorPhone,
    category: input.category,
    description: input.description ?? "",
    bill_number: input.billNumber ?? "",
    amount: input.amount,
    status: input.status,
    purchase_date: input.purchaseDate || undefined,
    payment_method: input.paymentMethod ?? "",
    notes: input.notes ?? "",
  };
}

export async function fetchPurchases(
  shopId: string,
  q = "",
  status: PurchaseStatus | "" = "",
  category: PurchaseCategory | "" = "",
  page = 1,
  pageSize = 25,
): Promise<PurchasePage> {
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
  });
  if (q.trim()) params.set("q", q.trim());
  if (status) params.set("status", status);
  if (category) params.set("category", category);
  const response = await apiRequest<
    { items: ApiPurchase[]; total: number; limit: number; offset: number; total_value?: number }
  >(`/purchases?${params.toString()}`);
  return PurchasePageSchema.parse({
    items: response.items.map(mapPurchase),
    total: response.total,
    limit: response.limit,
    offset: response.offset,
    totalValue: response.total_value ?? 0,
  });
}

export async function fetchPurchaseSummary(
  shopId: string,
): Promise<PurchaseSummary> {
  const summary = await apiRequest<{
    total: number;
    total_value?: number;
    paid_value?: number;
    pending_value?: number;
    drafts_value?: number;
    paid_count?: number;
    pending_count?: number;
    draft_count?: number;
    cancelled_count?: number;
  }>(`/purchases/summary?shop_id=${encodeURIComponent(shopId)}`);
  return PurchaseSummarySchema.parse({
    total: summary.total ?? 0,
    totalValue: summary.total_value ?? 0,
    paidValue: summary.paid_value ?? 0,
    pendingValue: summary.pending_value ?? 0,
    draftsValue: summary.drafts_value ?? 0,
    paidCount: summary.paid_count ?? 0,
    pendingCount: summary.pending_count ?? 0,
    draftCount: summary.draft_count ?? 0,
    cancelledCount: summary.cancelled_count ?? 0,
  });
}

export async function createPurchase(
  shopId: string,
  input: PurchaseInput,
): Promise<Purchase> {
  const purchase = await apiRequest<ApiPurchase>(
    `/purchases?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST", body: JSON.stringify(purchaseBody(input)) },
  );
  return mapPurchase(purchase);
}

export async function updatePurchase(
  shopId: string,
  purchaseId: string,
  input: PurchaseInput,
): Promise<Purchase> {
  const purchase = await apiRequest<ApiPurchase>(
    `/purchases/${purchaseId}?shop_id=${encodeURIComponent(shopId)}`,
    { method: "PUT", body: JSON.stringify(purchaseBody(input)) },
  );
  return mapPurchase(purchase);
}

export async function updateCustomer(
  shopId: string,
  customerId: string,
  input: CustomerUpdateInput,
): Promise<Customer> {
  const customer = await apiRequest<ApiCustomer>(
    `/customers/${customerId}?shop_id=${encodeURIComponent(shopId)}`,
    { method: "PATCH", body: JSON.stringify(customerBody(input)) },
  );
  return mapCustomer(customer);
}

/* ------------------------- Sales team & targets ------------------------- */

interface ApiTeamSalesSummary {
  employee_id: number;
  name: string;
  role: string;
  orders: number;
  revenue: number;
  target_amount: number;
  achieved_percent: number;
  period: string;
}

export interface TeamSalesSummary {
  employeeId: string;
  name: string;
  role: string;
  orders: number;
  revenue: number;
  targetAmount: number;
  achievedPercent: number;
  period: string;
}

export async function fetchTeamSalesSummary(
  shopId: string,
  period?: string,
): Promise<TeamSalesSummary[]> {
  const params = new URLSearchParams({ shop_id: shopId });
  if (period) params.set("period", period);
  const rows = await apiRequest<ApiTeamSalesSummary[]>(
    `/pos-sales/team-summary?${params.toString()}`,
  );
  return rows.map((row) => ({
    employeeId: String(row.employee_id),
    name: row.name,
    role: row.role,
    orders: row.orders,
    revenue: row.revenue,
    targetAmount: row.target_amount,
    achievedPercent: row.achieved_percent,
    period: row.period,
  }));
}

export async function setSalesTarget(input: {
  employeeId: string;
  period: string;
  targetAmount: number;
}): Promise<void> {
  await apiRequest("/pos-sales/targets", {
    method: "POST",
    body: JSON.stringify({
      employee_id: Number(input.employeeId),
      period: input.period,
      target_amount: input.targetAmount,
    }),
  });
}

/* ------------------------ Returns & POS settings ------------------------ */

export interface PosSetting {
  shopId: string;
  allowCashRefund: boolean;
  hideOutOfStockOnline: boolean;
  taxInclusive: boolean;
  returnPolicyMessage: string;
  exchangeDays: number;
}

export interface ProductCategory {
  id: number;
  shopId: string;
  name: string;
}

export interface ProductTag {
  id: number;
  shopId: string;
  name: string;
}

export interface PosReturnInput {
  lines: { lineId: number; qty: number }[];
  resolution: "refund" | "credit_note" | "exchange";
  exchangeItems?: CreatePosSaleItem[];
  reason?: string;
  note?: string;
}

interface ApiPosReturnLine {
  id: number;
  sale_line_id: number | null;
  product_id: number | null;
  variant_id: number | null;
  product_name: string;
  size: string;
  qty: number;
  unit_price: number;
  line_total: number;
}

interface ApiPosReturn {
  id: number;
  reference: string;
  shop_id: string;
  sale_id: number;
  customer_id: number | null;
  resolution: string;
  total: number;
  refund_amount: number;
  credit_amount: number;
  credit_note_reference: string | null;
  exchange_sale_id: number | null;
  exchange_reference: string | null;
  reason: string;
  note: string;
  created_at: string;
  lines: ApiPosReturnLine[];
}

export interface PosReturnRecord {
  id: string;
  reference: string;
  shopId: string;
  saleId: string;
  resolution: string;
  total: number;
  refundAmount: number;
  creditAmount: number;
  creditNoteReference?: string | null;
  exchangeReference?: string | null;
  reason: string;
  note: string;
  createdAt: string;
  lines: {
    productName: string;
    size: string;
    qty: number;
    unitPrice: number;
    lineTotal: number;
  }[];
}

function mapPosReturn(record: ApiPosReturn): PosReturnRecord {
  return {
    id: String(record.id),
    reference: record.reference,
    shopId: record.shop_id,
    saleId: String(record.sale_id),
    resolution: record.resolution,
    total: record.total,
    refundAmount: record.refund_amount,
    creditAmount: record.credit_amount,
    creditNoteReference: record.credit_note_reference,
    exchangeReference: record.exchange_reference,
    reason: record.reason,
    note: record.note,
    createdAt: record.created_at,
    lines: (record.lines ?? []).map((line) => ({
      productName: line.product_name,
      size: line.size,
      qty: line.qty,
      unitPrice: line.unit_price,
      lineTotal: line.line_total,
    })),
  };
}

export async function fetchPosSettings(shopId: string): Promise<PosSetting> {
  const setting = await apiRequest<{
    shop_id: string;
    allow_cash_refund: boolean;
    hide_out_of_stock_online: boolean;
    tax_inclusive: boolean;
    return_policy_message?: string;
    exchange_days?: number;
  }>(`/pos-settings?shop_id=${encodeURIComponent(shopId)}`);
  return {
    shopId: setting.shop_id,
    allowCashRefund: setting.allow_cash_refund,
    hideOutOfStockOnline: setting.hide_out_of_stock_online,
    taxInclusive: setting.tax_inclusive,
    returnPolicyMessage: setting.return_policy_message ?? "",
    exchangeDays: setting.exchange_days ?? 0,
  };
}

export async function updatePosSettings(
  shopId: string,
  allowCashRefund: boolean,
  hideOutOfStockOnline: boolean,
  taxInclusive = true,
  returnPolicyMessage = "",
  exchangeDays = 0,
): Promise<PosSetting> {
  const setting = await apiRequest<{
    shop_id: string;
    allow_cash_refund: boolean;
    hide_out_of_stock_online: boolean;
    tax_inclusive: boolean;
    return_policy_message?: string;
    exchange_days?: number;
  }>(`/pos-settings?shop_id=${encodeURIComponent(shopId)}`, {
    method: "PUT",
    body: JSON.stringify({
      allow_cash_refund: allowCashRefund,
      hide_out_of_stock_online: hideOutOfStockOnline,
      tax_inclusive: taxInclusive,
      return_policy_message: returnPolicyMessage,
      exchange_days: exchangeDays,
    }),
  });
  return {
    shopId: setting.shop_id,
    allowCashRefund: setting.allow_cash_refund,
    hideOutOfStockOnline: setting.hide_out_of_stock_online,
    taxInclusive: setting.tax_inclusive,
    returnPolicyMessage: setting.return_policy_message ?? "",
    exchangeDays: setting.exchange_days ?? 0,
  };
}

export async function fetchCategories(shopId: string): Promise<ProductCategory[]> {
  const rows = await apiRequest<{ id: number; shop_id: string; name: string }[]>(
    `/categories?shop_id=${encodeURIComponent(shopId)}`,
  );
  return rows.map((row) => ({ id: row.id, shopId: row.shop_id, name: row.name }));
}

export async function createCategory(
  shopId: string,
  name: string,
): Promise<ProductCategory> {
  const row = await apiRequest<{ id: number; shop_id: string; name: string }>(
    `/categories?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST", body: JSON.stringify({ name }) },
  );
  return { id: row.id, shopId: row.shop_id, name: row.name };
}

export async function fetchTags(shopId: string): Promise<ProductTag[]> {
  const rows = await apiRequest<{ id: number; shop_id: string; name: string }[]>(
    `/tags?shop_id=${encodeURIComponent(shopId)}`,
  );
  return rows.map((row) => ({ id: row.id, shopId: row.shop_id, name: row.name }));
}

export async function createTag(shopId: string, name: string): Promise<ProductTag> {
  const row = await apiRequest<{ id: number; shop_id: string; name: string }>(
    `/tags?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST", body: JSON.stringify({ name }) },
  );
  return { id: row.id, shopId: row.shop_id, name: row.name };
}

export async function createPosReturn(
  saleId: string,
  input: PosReturnInput,
): Promise<PosReturnRecord> {
  const record = await apiRequest<ApiPosReturn>(`/pos-returns/${saleId}`, {
    method: "POST",
    body: JSON.stringify({
      lines: input.lines.map((line) => ({ line_id: line.lineId, qty: line.qty })),
      resolution: input.resolution,
      exchange_items: (input.exchangeItems ?? []).map((item) => ({
        product_id: item.productId ? Number(item.productId) : undefined,
        product_name: item.productName,
        size: item.size,
        qty: item.qty,
        unit_price: item.unitPrice,
        discount_type: item.discountType ?? "fixed",
        discount_value: item.discountValue ?? 0,
        allow_oversell: item.allowOversell ?? false,
      })),
      reason: input.reason ?? "",
      note: input.note ?? "",
    }),
  });
  return mapPosReturn(record);
}

export async function fetchPosReturns(shopId: string): Promise<PosReturnRecord[]> {
  const rows = await apiRequest<ApiPosReturn[]>(
    `/pos-returns?shop_id=${encodeURIComponent(shopId)}`,
  );
  return rows.map(mapPosReturn);
}

/* ---------------------- Seller onboarding (Phase B) ---------------------- */

interface ApiSellerProfile {
  shop_id: string;
  business_name: string;
  business_type: string;
  contact_email: string;
  contact_phone: string;
  legal_entity_id: string | null;
  description: string;
  status: string;
  payout_status: string;
}

interface ApiLocation {
  id: number;
  name: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  timezone: string;
  fulfillment_options: string[];
  allow_negative_stock: boolean;
  adjustment_approval_threshold: number;
  is_active: boolean;
}

interface ApiPayout {
  method: string;
  account_name: string;
  account_number_masked: string;
  ifsc: string;
  upi_id: string;
  gstin: string;
  verification_status: string;
}

interface ApiOnboardingTask {
  key: string;
  label: string;
  status: string;
  blocked_reason: string | null;
  sort_order: number;
}

interface ApiOnboarding {
  tasks: ApiOnboardingTask[];
  completed: number;
  total: number;
  percent: number;
}

interface ApiSellerMe {
  profile: ApiSellerProfile | null;
  locations: ApiLocation[];
  payout: ApiPayout | null;
  onboarding: ApiOnboarding;
}

function mapSellerProfile(p: ApiSellerProfile): SellerProfile {
  return SellerProfileSchema.parse({
    shopId: p.shop_id,
    businessName: p.business_name,
    businessType: p.business_type,
    contactEmail: p.contact_email,
    contactPhone: p.contact_phone,
    legalEntityId: p.legal_entity_id,
    description: p.description,
    status: p.status,
    payoutStatus: p.payout_status,
  });
}

function mapLocation(l: ApiLocation): SellerLocation {
  return SellerLocationSchema.parse({
    id: String(l.id),
    name: l.name,
    addressLine1: l.address_line1,
    addressLine2: l.address_line2,
    city: l.city,
    state: l.state,
    postalCode: l.postal_code,
    country: l.country,
    timezone: l.timezone,
    fulfillmentOptions: l.fulfillment_options,
    allowNegativeStock: l.allow_negative_stock,
    adjustmentApprovalThreshold: l.adjustment_approval_threshold,
    isActive: l.is_active,
  });
}

function mapPayout(p: ApiPayout): PayoutInfo {
  return PayoutInfoSchema.parse({
    method: p.method,
    accountName: p.account_name,
    accountNumberMasked: p.account_number_masked,
    ifsc: p.ifsc,
    upiId: p.upi_id,
    gstin: p.gstin,
    verificationStatus: p.verification_status,
  });
}

export async function fetchSellerMe(): Promise<SellerMe> {
  const me = await apiRequest<ApiSellerMe>("/sellers/me");
  return SellerMeSchema.parse({
    profile: me.profile ? mapSellerProfile(me.profile) : null,
    locations: me.locations.map(mapLocation),
    payout: me.payout ? mapPayout(me.payout) : null,
    onboarding: {
      tasks: me.onboarding.tasks.map((t) => ({
        key: t.key,
        label: t.label,
        status: t.status,
        blockedReason: t.blocked_reason,
        sortOrder: t.sort_order,
      })),
      completed: me.onboarding.completed,
      total: me.onboarding.total,
      percent: me.onboarding.percent,
    },
  });
}

export interface SellerProfileInput {
  businessName: string;
  businessType: BusinessType;
  contactEmail: string;
  contactPhone: string;
  legalEntityId?: string | null;
  description: string;
}

export async function updateSellerProfile(
  input: SellerProfileInput,
): Promise<SellerProfile> {
  const profile = await apiRequest<ApiSellerProfile>("/sellers/me", {
    method: "PUT",
    body: JSON.stringify({
      business_name: input.businessName,
      business_type: input.businessType,
      contact_email: input.contactEmail,
      contact_phone: input.contactPhone,
      legal_entity_id: input.legalEntityId || null,
      description: input.description,
    }),
  });
  return mapSellerProfile(profile);
}

export interface SellerLocationInput {
  name: string;
  city: string;
  postalCode: string;
  state?: string;
  addressLine1?: string;
  timezone?: string;
  fulfillmentOptions?: FulfillmentOption[];
}

export async function createSellerLocation(
  input: SellerLocationInput,
): Promise<SellerLocation> {
  const location = await apiRequest<ApiLocation>("/sellers/me/locations", {
    method: "POST",
    body: JSON.stringify({
      name: input.name,
      city: input.city,
      postal_code: input.postalCode,
      state: input.state ?? "",
      address_line1: input.addressLine1 ?? "",
      timezone: input.timezone ?? "Asia/Kolkata",
      fulfillment_options: input.fulfillmentOptions ?? ["pickup", "ship_from_store"],
    }),
  });
  return mapLocation(location);
}

export async function updateSellerLocation(
  locationId: string,
  input: Partial<SellerLocationInput> & { isActive?: boolean },
): Promise<SellerLocation> {
  const location = await apiRequest<ApiLocation>(
    `/sellers/me/locations/${locationId}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        name: input.name,
        city: input.city,
        postal_code: input.postalCode,
        state: input.state,
        address_line1: input.addressLine1,
        timezone: input.timezone,
        fulfillment_options: input.fulfillmentOptions,
        is_active: input.isActive,
      }),
    },
  );
  return mapLocation(location);
}

export interface PayoutInput {
  method: "bank" | "upi";
  accountName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
  gstin: string;
}

export async function updatePayout(input: PayoutInput): Promise<PayoutInfo> {
  const payout = await apiRequest<ApiPayout>("/sellers/me/payout", {
    method: "PUT",
    body: JSON.stringify({
      method: input.method,
      account_name: input.accountName,
      account_number: input.accountNumber,
      ifsc: input.ifsc,
      upi_id: input.upiId,
      gstin: input.gstin,
    }),
  });
  return mapPayout(payout);
}

/* ---------------------------- Inventory (Phase D) ---------------------------- */

interface ApiStockRow {
  variant_id: number;
  product_id: number;
  product_name: string;
  size: string;
  sku: string | null;
  location_id: number;
  on_hand: number;
  reserved: number;
  available: number;
  damaged: number;
  in_transit: number;
  low_stock: boolean;
}

interface ApiLedgerEntry {
  id: number;
  variant_id: number;
  location_id: number;
  event_type: string;
  qty_delta: number;
  reserved_delta: number;
  on_hand_after: number;
  reserved_after: number;
  available_after: number;
  reason: string;
  created_at: string;
}

interface ApiLowStock {
  variant_id: number;
  location_id: number;
  available: number;
  threshold: number;
  product_name: string;
  size: string;
}

export async function fetchInventoryStock(locationId: number): Promise<StockRow[]> {
  const rows = await apiRequest<ApiStockRow[]>(
    `/inventory/stock?location_id=${locationId}`,
  );
  return rows.map((r) =>
    StockRowSchema.parse({
      variantId: r.variant_id,
      productId: r.product_id,
      productName: r.product_name,
      size: r.size,
      sku: r.sku,
      locationId: r.location_id,
      onHand: r.on_hand,
      reserved: r.reserved,
      available: r.available,
      damaged: r.damaged,
      inTransit: r.in_transit,
      lowStock: r.low_stock,
    }),
  );
}

export async function fetchInventoryLedger(
  locationId: number,
  variantId?: number,
  limit = 100,
): Promise<LedgerEntry[]> {
  const params = new URLSearchParams({
    location_id: String(locationId),
    limit: String(limit),
  });
  if (variantId !== undefined) params.set("variant_id", String(variantId));
  const rows = await apiRequest<ApiLedgerEntry[]>(
    `/inventory/ledger?${params.toString()}`,
  );
  return rows.map((r) =>
    LedgerEntrySchema.parse({
      id: r.id,
      variantId: r.variant_id,
      locationId: r.location_id,
      eventType: r.event_type,
      qtyDelta: r.qty_delta,
      reservedDelta: r.reserved_delta,
      onHandAfter: r.on_hand_after,
      reservedAfter: r.reserved_after,
      availableAfter: r.available_after,
      reason: r.reason,
      createdAt: r.created_at,
    }),
  );
}

export async function fetchLowStock(locationId: number): Promise<LowStock[]> {
  const rows = await apiRequest<ApiLowStock[]>(
    `/inventory/low-stock?location_id=${locationId}`,
  );
  return rows.map((r) =>
    LowStockSchema.parse({
      variantId: r.variant_id,
      locationId: r.location_id,
      available: r.available,
      threshold: r.threshold,
      productName: r.product_name,
      size: r.size,
    }),
  );
}

export interface ReceiveStockInput {
  variantId: number;
  locationId: number;
  qty: number;
  reason?: string;
}

export async function receiveStock(input: ReceiveStockInput): Promise<void> {
  await apiRequest("/inventory/receive", {
    method: "POST",
    body: JSON.stringify({
      variant_id: input.variantId,
      location_id: input.locationId,
      qty: input.qty,
      reason: input.reason ?? "",
    }),
  });
}

export interface AdjustStockInput {
  variantId: number;
  locationId: number;
  newOnHand: number;
  reason: string;
}

export async function adjustStock(input: AdjustStockInput): Promise<void> {
  await apiRequest("/inventory/adjust", {
    method: "POST",
    body: JSON.stringify({
      variant_id: input.variantId,
      location_id: input.locationId,
      new_on_hand: input.newOnHand,
      reason: input.reason,
    }),
  });
}

export async function backfillInventory(locationId: number): Promise<number> {
  const result = await apiRequest<{ created: number }>("/inventory/backfill", {
    method: "POST",
    body: JSON.stringify({ location_id: locationId }),
  });
  return result.created;
}

export interface RegisterSellerInput {
  businessName: string;
  businessType: BusinessType;
  ownerName: string;
  contactEmail: string;
  contactPhone?: string;
  password: string;
  city?: string;
  state?: string;
  postalCode?: string;
}

export async function registerSeller(input: RegisterSellerInput): Promise<Session> {
  const response = await apiRequest<{ token: string; employee: ApiEmployee }>(
    "/sellers/register",
    {
      method: "POST",
      body: JSON.stringify({
        business_name: input.businessName,
        business_type: input.businessType,
        owner_name: input.ownerName,
        contact_email: input.contactEmail,
        contact_phone: input.contactPhone ?? "",
        password: input.password,
        city: input.city ?? "",
        state: input.state ?? "",
        postal_code: input.postalCode ?? "",
      }),
    },
  );
  return SessionSchema.parse({
    token: response.token,
    employee: mapEmployee(response.employee),
  });
}

/* ------------------------ External channels (Phase E5) ---------------------- */

interface ApiChannelConnection {
  channel: string;
  status: string;
  account_ref: string;
  auto_publish: boolean;
  last_sync_at: string | null;
  last_error: string | null;
}

interface ApiChannelOverview {
  channel: string;
  label: string;
  enabled: boolean;
  connection: ApiChannelConnection | null;
}

interface ApiChannelListing {
  product_id: number;
  product_name: string;
  channel: string;
  status: string;
  external_listing_id: string | null;
  published_at: string | null;
  last_synced_at: string | null;
  error: string | null;
}

interface ApiChannelSyncLog {
  id: number;
  channel: string;
  action: string;
  product_id: number | null;
  status: string;
  message: string;
  created_at: string;
}

export interface ChannelConnection {
  channel: string;
  status: string;
  accountRef: string;
  autoPublish: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface ChannelOverview {
  channel: string;
  label: string;
  enabled: boolean;
  connection: ChannelConnection | null;
}

export interface ChannelListing {
  productId: number;
  productName: string;
  channel: string;
  status: string;
  externalListingId: string | null;
  publishedAt: string | null;
  lastSyncedAt: string | null;
  error: string | null;
}

export interface ChannelSyncLog {
  id: number;
  channel: string;
  action: string;
  productId: number | null;
  status: string;
  message: string;
  createdAt: string;
}

function mapChannelConnection(raw: ApiChannelConnection): ChannelConnection {
  return {
    channel: raw.channel,
    status: raw.status,
    accountRef: raw.account_ref,
    autoPublish: raw.auto_publish,
    lastSyncAt: raw.last_sync_at,
    lastError: raw.last_error,
  };
}

function mapChannelListing(raw: ApiChannelListing): ChannelListing {
  return {
    productId: raw.product_id,
    productName: raw.product_name,
    channel: raw.channel,
    status: raw.status,
    externalListingId: raw.external_listing_id,
    publishedAt: raw.published_at,
    lastSyncedAt: raw.last_synced_at,
    error: raw.error,
  };
}

export async function fetchChannels(): Promise<ChannelOverview[]> {
  const rows = await apiRequest<ApiChannelOverview[]>("/channels");
  return rows.map((row) => ({
    channel: row.channel,
    label: row.label,
    enabled: row.enabled,
    connection: row.connection ? mapChannelConnection(row.connection) : null,
  }));
}

export interface ChannelConnectionInput {
  accountRef: string;
  autoPublish: boolean;
}

export async function saveChannelConnection(
  channel: string,
  input: ChannelConnectionInput,
): Promise<ChannelConnection> {
  const row = await apiRequest<ApiChannelConnection>(
    `/channels/${channel}/connection`,
    {
      method: "PUT",
      body: JSON.stringify({
        account_ref: input.accountRef,
        auto_publish: input.autoPublish,
      }),
    },
  );
  return mapChannelConnection(row);
}

export async function disconnectChannel(channel: string): Promise<ChannelConnection> {
  const row = await apiRequest<ApiChannelConnection>(
    `/channels/${channel}/disconnect`,
    { method: "POST" },
  );
  return mapChannelConnection(row);
}

export async function checkChannelHealth(channel: string): Promise<ChannelConnection> {
  const row = await apiRequest<ApiChannelConnection>(`/channels/${channel}/health`, {
    method: "POST",
  });
  return mapChannelConnection(row);
}

export async function fetchChannelListings(params?: {
  channel?: string;
  status?: string;
}): Promise<ChannelListing[]> {
  const search = new URLSearchParams();
  if (params?.channel) search.set("channel", params.channel);
  if (params?.status) search.set("status", params.status);
  const suffix = search.toString() ? `?${search.toString()}` : "";
  const rows = await apiRequest<ApiChannelListing[]>(`/channels/listings${suffix}`);
  return rows.map(mapChannelListing);
}

export async function publishChannelListing(
  productId: number,
  channel: string,
): Promise<ChannelListing> {
  const row = await apiRequest<ApiChannelListing>(
    `/channels/listings/${productId}/${channel}/publish`,
    { method: "POST" },
  );
  return mapChannelListing(row);
}

export async function unpublishChannelListing(
  productId: number,
  channel: string,
): Promise<ChannelListing> {
  const row = await apiRequest<ApiChannelListing>(
    `/channels/listings/${productId}/${channel}/unpublish`,
    { method: "POST" },
  );
  return mapChannelListing(row);
}

export async function fetchChannelSyncLogs(
  channel?: string,
  limit = 50,
): Promise<ChannelSyncLog[]> {
  const search = new URLSearchParams({ limit: String(limit) });
  if (channel) search.set("channel", channel);
  const rows = await apiRequest<ApiChannelSyncLog[]>(
    `/channels/sync-logs?${search.toString()}`,
  );
  return rows.map((row) => ({
    id: row.id,
    channel: row.channel,
    action: row.action,
    productId: row.product_id,
    status: row.status,
    message: row.message,
    createdAt: row.created_at,
  }));
}

export async function resyncChannel(
  channel: string,
): Promise<{ published: number; failed: number }> {
  return apiRequest<{ published: number; failed: number }>(
    `/channels/${channel}/resync`,
    { method: "POST" },
  );
}

/* ---------------------------- Marketing hub ---------------------------- */

interface ApiMarketingConnection {
  id: number;
  shop_id: string;
  channel: string;
  provider: string;
  status: string;
  account_ref: string;
  phone_number: string;
  config: Record<string, unknown>;
  connected: boolean;
  last_tested_at?: string | null;
  last_error?: string | null;
}

function mapMarketingConnection(row: ApiMarketingConnection): MarketingConnection {
  return MarketingConnectionSchema.parse({
    id: row.id,
    shopId: row.shop_id,
    channel: row.channel,
    provider: row.provider ?? "",
    status: row.status ?? "disconnected",
    accountRef: row.account_ref ?? "",
    phoneNumber: row.phone_number ?? "",
    config: row.config ?? {},
    connected: row.connected ?? row.status === "connected",
    lastTestedAt: row.last_tested_at ?? null,
    lastError: row.last_error ?? null,
  });
}

export interface MarketingConnectionInput {
  provider?: string;
  accountRef?: string;
  phoneNumber?: string;
  config: Record<string, string>;
  status?: "connected" | "disconnected";
}

export async function fetchMarketingConnections(
  shopId: string,
): Promise<MarketingConnection[]> {
  const rows = await apiRequest<ApiMarketingConnection[]>(
    `/marketing/connections?shop_id=${encodeURIComponent(shopId)}`,
  );
  return rows.map(mapMarketingConnection);
}

export async function saveMarketingConnection(
  shopId: string,
  channel: string,
  input: MarketingConnectionInput,
): Promise<MarketingConnection> {
  const row = await apiRequest<ApiMarketingConnection>(
    `/marketing/connections/${channel}?shop_id=${encodeURIComponent(shopId)}`,
    {
      method: "PUT",
      body: JSON.stringify({
        provider: input.provider ?? "",
        account_ref: input.accountRef ?? "",
        phone_number: input.phoneNumber ?? "",
        config: input.config,
        status: input.status ?? "connected",
      }),
    },
  );
  return mapMarketingConnection(row);
}

export async function deleteMarketingConnection(
  shopId: string,
  channel: string,
): Promise<void> {
  await apiRequest(
    `/marketing/connections/${channel}?shop_id=${encodeURIComponent(shopId)}`,
    { method: "DELETE" },
  );
}

export async function testMarketingConnection(
  shopId: string,
  channel: string,
  to: string,
  message = "ShopKid test message",
): Promise<{ ok: boolean; providerMessageId?: string | null; error?: string | null }> {
  const row = await apiRequest<{
    ok: boolean;
    provider_message_id?: string | null;
    error?: string | null;
  }>(
    `/marketing/connections/${channel}/test?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST", body: JSON.stringify({ to, message }) },
  );
  return {
    ok: row.ok,
    providerMessageId: row.provider_message_id ?? null,
    error: row.error ?? null,
  };
}

interface ApiMarketingSetting {
  shop_id: string;
  google_review_link: string;
  google_message_template: string;
  google_default_channel: string;
  rebuy_recurrence_days: number;
  rebuy_first_lead_days: number;
  rebuy_second_lead_days: number;
  rebuy_default_channel: string;
  rebuy_message_template: string;
}

function mapMarketingSetting(row: ApiMarketingSetting): MarketingSetting {
  return MarketingSettingSchema.parse({
    shopId: row.shop_id,
    googleReviewLink: row.google_review_link ?? "",
    googleMessageTemplate: row.google_message_template ?? "",
    googleDefaultChannel: row.google_default_channel ?? "whatsapp",
    rebuyRecurrenceDays: row.rebuy_recurrence_days ?? 365,
    rebuyFirstLeadDays: row.rebuy_first_lead_days ?? 25,
    rebuySecondLeadDays: row.rebuy_second_lead_days ?? 14,
    rebuyDefaultChannel: row.rebuy_default_channel ?? "whatsapp",
    rebuyMessageTemplate: row.rebuy_message_template ?? "",
  });
}

export interface MarketingSettingInput {
  googleReviewLink?: string;
  googleMessageTemplate?: string;
  googleDefaultChannel?: "whatsapp" | "sms";
  rebuyRecurrenceDays?: number;
  rebuyFirstLeadDays?: number;
  rebuySecondLeadDays?: number;
  rebuyDefaultChannel?: "whatsapp" | "sms";
  rebuyMessageTemplate?: string;
}

export async function fetchMarketingSettings(
  shopId: string,
): Promise<MarketingSetting> {
  const row = await apiRequest<ApiMarketingSetting>(
    `/marketing/settings?shop_id=${encodeURIComponent(shopId)}`,
  );
  return mapMarketingSetting(row);
}

export async function saveMarketingSettings(
  shopId: string,
  input: MarketingSettingInput,
): Promise<MarketingSetting> {
  const body: Record<string, unknown> = {};
  if (input.googleReviewLink !== undefined) body.google_review_link = input.googleReviewLink;
  if (input.googleMessageTemplate !== undefined) body.google_message_template = input.googleMessageTemplate;
  if (input.googleDefaultChannel !== undefined) body.google_default_channel = input.googleDefaultChannel;
  if (input.rebuyRecurrenceDays !== undefined) body.rebuy_recurrence_days = input.rebuyRecurrenceDays;
  if (input.rebuyFirstLeadDays !== undefined) body.rebuy_first_lead_days = input.rebuyFirstLeadDays;
  if (input.rebuySecondLeadDays !== undefined) body.rebuy_second_lead_days = input.rebuySecondLeadDays;
  if (input.rebuyDefaultChannel !== undefined) body.rebuy_default_channel = input.rebuyDefaultChannel;
  if (input.rebuyMessageTemplate !== undefined) body.rebuy_message_template = input.rebuyMessageTemplate;
  const row = await apiRequest<ApiMarketingSetting>(
    `/marketing/settings?shop_id=${encodeURIComponent(shopId)}`,
    { method: "PUT", body: JSON.stringify(body) },
  );
  return mapMarketingSetting(row);
}

interface ApiGoogleReview {
  sale_id: number;
  reference: string;
  customer_id?: number | null;
  customer_name: string;
  customer_phone: string;
  sale_date?: string | null;
  total: number;
  status: string;
  requested_at?: string | null;
  marked_at?: string | null;
  note: string;
}

function mapGoogleReview(row: ApiGoogleReview): GoogleReview {
  return GoogleReviewSchema.parse({
    saleId: row.sale_id,
    reference: row.reference,
    customerId: row.customer_id ?? null,
    customerName: row.customer_name ?? "",
    customerPhone: row.customer_phone ?? "",
    saleDate: row.sale_date ?? null,
    total: row.total ?? 0,
    status: row.status ?? "pending",
    requestedAt: row.requested_at ?? null,
    markedAt: row.marked_at ?? null,
    note: row.note ?? "",
  });
}

export async function fetchGoogleReviews(
  shopId: string,
  status = "",
  q = "",
): Promise<GoogleReview[]> {
  const params = new URLSearchParams({ shop_id: shopId });
  if (status.trim()) params.set("status", status.trim());
  if (q.trim()) params.set("q", q.trim());
  const rows = await apiRequest<ApiGoogleReview[]>(
    `/google-reviews?${params.toString()}`,
  );
  return rows.map(mapGoogleReview);
}

export async function updateGoogleReview(
  shopId: string,
  saleId: number,
  status: "pending" | "requested" | "done" | "skipped",
  note?: string,
): Promise<GoogleReview> {
  const row = await apiRequest<ApiGoogleReview>(
    `/google-reviews/${saleId}?shop_id=${encodeURIComponent(shopId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ status, note }),
    },
  );
  return mapGoogleReview(row);
}

export interface GoogleReviewSendInput {
  channel?: "whatsapp" | "sms";
  message?: string;
  saleIds?: number[];
}

export async function sendGoogleReviewRequests(
  shopId: string,
  input: GoogleReviewSendInput = {},
): Promise<GoogleReviewSendResult> {
  const data = await apiRequest<{
    sent: number;
    failed: number;
    skipped: number;
    details?: {
      sale_id: number;
      customer_name: string;
      status: string;
      error?: string | null;
    }[];
  }>(`/google-reviews/send?shop_id=${encodeURIComponent(shopId)}`, {
    method: "POST",
    body: JSON.stringify({
      channel: input.channel,
      message: input.message,
      sale_ids: input.saleIds ?? [],
    }),
  });
  return GoogleReviewSendResultSchema.parse({
    sent: data.sent,
    failed: data.failed,
    skipped: data.skipped,
    details: (data.details ?? []).map((detail) => ({
      saleId: detail.sale_id,
      customerName: detail.customer_name ?? "",
      status: detail.status,
      error: detail.error ?? null,
    })),
  });
}

interface ApiRebuyPrediction {
  customer_id: number;
  customer_name: string;
  phone: string;
  product_id?: number | null;
  product_key: string;
  product_name: string;
  last_purchase_date: string;
  predicted_date: string;
  first_due_date: string;
  second_due_date: string;
  first_sent_at?: string | null;
  second_sent_at?: string | null;
  first_scheduled_for?: string | null;
  second_scheduled_for?: string | null;
  status: string;
  days_until: number;
}

export async function fetchRebuyPredictions(
  shopId: string,
  windowDays = 120,
  q = "",
): Promise<RebuyPrediction[]> {
  const params = new URLSearchParams({
    shop_id: shopId,
    window_days: String(windowDays),
  });
  if (q.trim()) params.set("q", q.trim());
  const rows = await apiRequest<ApiRebuyPrediction[]>(
    `/rebuy/predictions?${params.toString()}`,
  );
  return rows.map((row) =>
    RebuyPredictionSchema.parse({
      customerId: row.customer_id,
      customerName: row.customer_name ?? "",
      phone: row.phone ?? "",
      productId: row.product_id ?? null,
      productKey: row.product_key,
      productName: row.product_name ?? "",
      lastPurchaseDate: row.last_purchase_date,
      predictedDate: row.predicted_date,
      firstDueDate: row.first_due_date,
      secondDueDate: row.second_due_date,
      firstSentAt: row.first_sent_at ?? null,
      secondSentAt: row.second_sent_at ?? null,
      firstScheduledFor: row.first_scheduled_for ?? null,
      secondScheduledFor: row.second_scheduled_for ?? null,
      status: row.status ?? "upcoming",
      daysUntil: row.days_until ?? 0,
    }),
  );
}

export interface RebuyReminderInput {
  customerId: number;
  productKey: string;
  predictedDate: string;
  stage: "first" | "second";
  channel?: "whatsapp" | "sms";
  message?: string;
  scheduledFor?: string | null;
}

export async function sendRebuyReminder(
  shopId: string,
  input: RebuyReminderInput,
): Promise<RebuyReminderResult> {
  const row = await apiRequest<{
    id?: number | null;
    ok: boolean;
    status: string;
    provider_message_id?: string | null;
    error?: string | null;
    simulated?: boolean;
  }>(`/rebuy/reminders?shop_id=${encodeURIComponent(shopId)}`, {
    method: "POST",
    body: JSON.stringify({
      customer_id: input.customerId,
      product_key: input.productKey,
      predicted_date: input.predictedDate,
      stage: input.stage,
      channel: input.channel,
      message: input.message,
      scheduled_for: input.scheduledFor ?? null,
    }),
  });
  return RebuyReminderResultSchema.parse({
    id: row.id ?? null,
    ok: row.ok,
    status: row.status,
    providerMessageId: row.provider_message_id ?? null,
    error: row.error ?? null,
    simulated: row.simulated ?? false,
  });
}

export async function runMarketingDue(
  shopId: string,
): Promise<{ campaigns: number; reminders: number }> {
  return apiRequest<{ campaigns: number; reminders: number }>(
    `/marketing/run-due?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST" },
  );
}
