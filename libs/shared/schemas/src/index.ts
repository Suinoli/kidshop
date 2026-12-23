import { z } from "zod";

/**
 * Shared domain schemas.
 *
 * Decisions encoded here:
 * - CRM is a PER-SHOP relationship (`Customer.shopId`).
 * - Cross-sell is an ASSISTED ORDER: the booking (referring) shop is
 *   responsible for pickup & delivery (`fulfilmentShopId`).
 * - The OWNING shop is the seller of record and pays the commission.
 * - The referring shop is an agent earning a referral fee.
 */

export const ShopSchema = z.object({
  id: z.string(),
  name: z.string(),
  area: z.string(),
  distanceKm: z.number().nonnegative(),
  commissionRate: z.number().min(0).max(1),
  address: z.string().default(""),
  gstin: z.string().default(""),
  logoUrl: z.string().nullable().optional(),
});
export type Shop = z.infer<typeof ShopSchema>;

export const ProductVariantSchema = z.object({
  size: z.string(),
  stock: z.number().int().nonnegative(),
  barcode: z.string().nullable().optional(),
  sku: z.string().nullable().optional(),
  mrp: z.number().nonnegative().optional(),
});
export type ProductVariant = z.infer<typeof ProductVariantSchema>;

export const ProductSchema = z.object({
  id: z.string(),
  shopId: z.string(),
  name: z.string(),
  category: z.string(),
  price: z.number().nonnegative(),
  mrp: z.number().nonnegative().optional(),
  taxPercent: z.number().nonnegative().default(0),
  stock: z.number().int().nonnegative(),
  sizes: z.array(z.string()).min(1),
  variants: z.array(ProductVariantSchema).default([]),
  tags: z.array(z.string()).default([]),
  emoji: z.string().default("👕"),
});
export type Product = z.infer<typeof ProductSchema>;

/* ------------------------------------------------------------------ */
/* Auto-applied tag discounts (BOGO / quantity tiers)                  */
/* ------------------------------------------------------------------ */

export const TagDiscountTierSchema = z.object({
  minQty: z.number().int().min(1),
  percent: z.number().min(0).max(100),
});
export type TagDiscountTier = z.infer<typeof TagDiscountTierSchema>;

export const TagDiscountSchema = z.object({
  id: z.number(),
  shopId: z.string(),
  tagId: z.number(),
  tagName: z.string().default(""),
  name: z.string().default(""),
  ruleType: z.enum(["bogo", "tiered"]).default("tiered"),
  tiers: z.array(TagDiscountTierSchema).default([]),
  status: z.enum(["active", "inactive"]).default("active"),
});
export type TagDiscount = z.infer<typeof TagDiscountSchema>;

export const TagOfferSchema = z.object({
  tagName: z.string(),
  ruleType: z.enum(["bogo", "tiered"]),
  qty: z.number().int(),
  percent: z.number().optional(),
  minQty: z.number().optional(),
  freeQty: z.number().optional(),
  discount: z.number(),
});
export type TagOffer = z.infer<typeof TagOfferSchema>;

export const BulkTagResultSchema = z.object({
  tag: z.string(),
  updated: z.number().int(),
  total: z.number().int(),
});
export type BulkTagResult = z.infer<typeof BulkTagResultSchema>;

/* ------------------------------------------------------------------ */
/* Product management (POS → Products tab)                             */
/* ------------------------------------------------------------------ */

export const ManagedVariantSchema = z.object({
  id: z.number().optional(),
  size: z.string(),
  sku: z.string().nullable().optional(),
  barcode: z.string().nullable().optional(),
  stock: z.number().int(),
  unitPrice: z.number(),
  mrp: z.number().default(0),
  purchasePrice: z.number().nullable().optional(),
  taxPercent: z.number().nullable().optional(),
});
export type ManagedVariant = z.infer<typeof ManagedVariantSchema>;

export const ManagedProductImageSchema = z.object({
  url: z.string(),
  alt: z.string().default(""),
  kind: z.enum(["gallery", "size_chart"]).default("gallery"),
});
export type ManagedProductImage = z.infer<typeof ManagedProductImageSchema>;

export const MediaAssetSchema = z.object({
  id: z.number(),
  shopId: z.string(),
  url: z.string(),
  filename: z.string().default(""),
  contentType: z.string().default(""),
  sizeBytes: z.number().default(0),
  alt: z.string().default(""),
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

export const ManagedProductSchema = z.object({
  id: z.number(),
  shopId: z.string(),
  name: z.string(),
  category: z.string().default(""),
  description: z.string().default(""),
  unitPrice: z.number().default(0),
  mrp: z.number().default(0),
  priceWithTax: z.number().default(0),
  taxPercent: z.number().default(0),
  purchasePrice: z.number().default(0),
  isOnline: z.boolean().default(true),
  isNotForSale: z.boolean().default(false),
  status: z.string().default("active"),
  brand: z.string().default(""),
  color: z.string().default(""),
  ageRange: z.string().default(""),
  sizeSystem: z.string().default(""),
  fit: z.string().default(""),
  material: z.string().default(""),
  care: z.string().default(""),
  occasion: z.string().default(""),
  season: z.string().default(""),
  gender: z.string().default("unisex"),
  safetyInfo: z.string().default(""),
  moderationState: z.string().default("approved"),
  tags: z.array(z.string()).default([]),
  images: z.array(ManagedProductImageSchema).default([]),
  variants: z.array(ManagedVariantSchema).default([]),
});
export type ManagedProduct = z.infer<typeof ManagedProductSchema>;

export const VisitSchema = z.object({
  date: z.string(),
  items: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
});
export type Visit = z.infer<typeof VisitSchema>;

export const CustomerSchema = z.object({
  id: z.string(),
  shopId: z.string(),
  name: z.string(),
  mobile: z.string(),
  email: z.string().optional(),
  company: z.string().optional(),
  addressLine1: z.string().optional(),
  addressLine2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  pincode: z.string().optional(),
  country: z.string().optional(),
  tags: z.array(z.string()).default([]),
  visits: z.number().int().nonnegative(),
  lastVisit: z.string(),
  memberSince: z.string(),
  totalSpend: z.number().nonnegative(),
  orders: z.number().int().nonnegative(),
  preferredCategory: z.string(),
  notes: z.string().optional(),
  history: z.array(VisitSchema),
});
export type Customer = z.infer<typeof CustomerSchema>;

export const AssistedOrderStatusSchema = z.enum([
  "booked",
  "picked_up",
  "out_for_delivery",
  "completed",
  "cancelled",
]);
export type AssistedOrderStatus = z.infer<typeof AssistedOrderStatusSchema>;

export const AssistedOrderSchema = z.object({
  id: z.string(),
  productId: z.string(),
  productName: z.string(),
  /** Shop that owns the product & ships/holds it. Seller of record. */
  owningShopId: z.string(),
  /** Shop that booked the assisted order. Agent earning commission. */
  referringShopId: z.string(),
  /** Shop responsible for pickup & delivery (the booking shop — per decision). */
  fulfilmentShopId: z.string(),
  /** Invoicing shop (always the owning shop). */
  sellerOfRecordShopId: z.string(),
  price: z.number().nonnegative(),
  commissionRate: z.number().min(0).max(1),
  commissionAmount: z.number().nonnegative(),
  /** Who pays the commission (owning shop, per decision). */
  commissionPaidByShopId: z.string(),
  customerId: z.string().optional(),
  status: AssistedOrderStatusSchema,
  createdAt: z.string(),
});
export type AssistedOrder = z.infer<typeof AssistedOrderSchema>;

export const CreateAssistedOrderInputSchema = z.object({
  productId: z.string(),
  referringShopId: z.string(),
  customerId: z.string().optional(),
});
export type CreateAssistedOrderInput = z.infer<typeof CreateAssistedOrderInputSchema>;

export const CustomerSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  repeatRate: z.number().min(0).max(100),
  newThisMonth: z.number().int().nonnegative(),
  avgSpend: z.number().nonnegative(),
});
export type CustomerSummary = z.infer<typeof CustomerSummarySchema>;

/* ------------------------------------------------------------------ */
/* Leads (potential customers)                                         */
/* ------------------------------------------------------------------ */

export const LeadStageSchema = z.enum([
  "new",
  "contacted",
  "qualified",
  "converted",
  "lost",
]);
export type LeadStage = z.infer<typeof LeadStageSchema>;

export const LeadSchema = z.object({
  id: z.string(),
  shopId: z.string(),
  name: z.string(),
  phone: z.string().optional(),
  email: z.string().optional(),
  company: z.string().optional(),
  city: z.string().optional(),
  source: z.string().default("manual"),
  stage: LeadStageSchema,
  notes: z.string().optional(),
  tags: z.array(z.string()).default([]),
  assignedEmployeeId: z.string().nullable().optional(),
  customerId: z.string().nullable().optional(),
  leadType: z.enum(["shop", "platform"]).default("shop"),
  platformLeadId: z.number().int().nullable().optional(),
  convertedAt: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type Lead = z.infer<typeof LeadSchema>;

export const LeadSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  new: z.number().int().nonnegative(),
  contacted: z.number().int().nonnegative(),
  qualified: z.number().int().nonnegative(),
  converted: z.number().int().nonnegative(),
  lost: z.number().int().nonnegative(),
  withoutPhone: z.number().int().nonnegative().default(0),
});
export type LeadSummary = z.infer<typeof LeadSummarySchema>;

export const LeadSourceSchema = z.object({
  source: z.string(),
  count: z.number().int().nonnegative(),
});
export type LeadSource = z.infer<typeof LeadSourceSchema>;

/* ------------------------------------------------------------------ */
/* Platform lead marketplace                                           */
/* ------------------------------------------------------------------ */

export const PlatformLeadFacetValueSchema = z.object({
  value: z.string(),
  label: z.string().default(""),
  count: z.number().int().nonnegative().default(0),
});
export type PlatformLeadFacetValue = z.infer<typeof PlatformLeadFacetValueSchema>;

export const PlatformLeadFacetsSchema = z.object({
  totalActive: z.number().int().nonnegative().default(0),
  fields: z.record(z.array(PlatformLeadFacetValueSchema)).default({}),
  facets: z.record(z.array(PlatformLeadFacetValueSchema)).default({}),
});
export type PlatformLeadFacets = z.infer<typeof PlatformLeadFacetsSchema>;

export const PlatformLeadCardSchema = z.object({
  id: z.number().int(),
  externalRef: z.string().default(""),
  displayName: z.string().default(""),
  gender: z.string().default("unknown"),
  ageYears: z.number().int().nullable().optional(),
  ageBand: z.string().default(""),
  incomeGroup: z.string().default(""),
  occupation: z.string().default(""),
  occupationLevel: z.string().default(""),
  educationLevel: z.string().default(""),
  ethnicity: z.string().default(""),
  primaryLanguage: z.string().default(""),
  city: z.string().default(""),
  state: z.string().default(""),
  pincode: z.string().default(""),
  geoTier: z.string().default(""),
  maritalStatus: z.string().default(""),
  hasKids: z.boolean().default(false),
  kidsCount: z.number().int().default(0),
  householdSize: z.number().int().nullable().optional(),
  purchaseTotalSpend: z.number().default(0),
  purchaseOrderCount: z.number().int().default(0),
  purchaseAvgOrderValue: z.number().default(0),
  lastPurchaseAt: z.string().nullable().optional(),
  purchaseFrequency: z.string().default(""),
  preferredChannel: z.string().default(""),
  preferredPayment: z.string().default(""),
  leadScore: z.number().int().default(50),
  qualityScore: z.number().int().default(50),
  sourceKind: z.string().default(""),
  sourceName: z.string().default(""),
  tags: z.array(z.string()).default([]),
  facets: z.record(z.array(z.string())).default({}),
  phoneHint: z.string().default(""),
  emailHint: z.string().default(""),
  phoneVerified: z.boolean().default(false),
  emailVerified: z.boolean().default(false),
  whatsappVerified: z.boolean().default(false),
  consentStatus: z.string().default(""),
  consentChannels: z.record(z.boolean()).default({}),
  purchased: z.boolean().default(false),
});
export type PlatformLeadCard = z.infer<typeof PlatformLeadCardSchema>;

export const PlatformLeadPageSchema = z.object({
  items: z.array(PlatformLeadCardSchema).default([]),
  total: z.number().int().nonnegative().default(0),
  limit: z.number().int().positive().default(50),
  offset: z.number().int().nonnegative().default(0),
  creditsPerLead: z.number().int().nonnegative().default(10),
});
export type PlatformLeadPage = z.infer<typeof PlatformLeadPageSchema>;

export const PlatformLeadQuoteSchema = z.object({
  totalMatching: z.number().int().nonnegative().default(0),
  alreadyOwned: z.number().int().nonnegative().default(0),
  purchasable: z.number().int().nonnegative().default(0),
  creditsPerLead: z.number().int().nonnegative().default(10),
  creditsTotal: z.number().int().nonnegative().default(0),
  walletBalance: z.number().int().default(0),
});
export type PlatformLeadQuote = z.infer<typeof PlatformLeadQuoteSchema>;

export const PlatformLeadPurchaseSchema = z.object({
  orderId: z.number().int(),
  purchased: z.number().int().nonnegative().default(0),
  skippedOwned: z.number().int().nonnegative().default(0),
  skippedIneligible: z.number().int().nonnegative().default(0),
  creditsPerLead: z.number().int().nonnegative().default(10),
  creditsSpent: z.number().int().nonnegative().default(0),
  balanceAfter: z.number().int().default(0),
  platformLeadIds: z.array(z.number().int()).default([]),
  shopLeadIds: z.array(z.number().int()).default([]),
});
export type PlatformLeadPurchase = z.infer<typeof PlatformLeadPurchaseSchema>;

export const PurchasedLeadSchema = z.object({
  purchaseId: z.number().int(),
  platformLeadId: z.number().int(),
  shopLeadId: z.number().int().nullable().optional(),
  name: z.string().default(""),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  whatsapp: z.string().nullable().optional(),
  gender: z.string().default(""),
  ageYears: z.number().int().nullable().optional(),
  ageBand: z.string().default(""),
  incomeGroup: z.string().default(""),
  occupation: z.string().default(""),
  educationLevel: z.string().default(""),
  primaryLanguage: z.string().default(""),
  city: z.string().default(""),
  state: z.string().default(""),
  pincode: z.string().default(""),
  purchaseTotalSpend: z.number().default(0),
  purchaseOrderCount: z.number().int().default(0),
  leadScore: z.number().int().default(0),
  sourceKind: z.string().default(""),
  sourceName: z.string().default(""),
  consentChannels: z.record(z.boolean()).default({}),
  creditsSpent: z.number().int().default(0),
  status: z.string().default("active"),
  purchasedAt: z.string().nullable().optional(),
});
export type PurchasedLead = z.infer<typeof PurchasedLeadSchema>;

export const PurchasedLeadPageSchema = z.object({
  items: z.array(PurchasedLeadSchema).default([]),
  total: z.number().int().nonnegative().default(0),
  limit: z.number().int().positive().default(50),
  offset: z.number().int().nonnegative().default(0),
});
export type PurchasedLeadPage = z.infer<typeof PurchasedLeadPageSchema>;

export const LeadWalletSchema = z.object({
  shopId: z.string(),
  balance: z.number().int().default(0),
  updatedAt: z.string().nullable().optional(),
});
export type LeadWallet = z.infer<typeof LeadWalletSchema>;

export const LeadCreditLedgerSchema = z.object({
  id: z.number().int(),
  delta: z.number().int(),
  reason: z.string().default(""),
  balanceAfter: z.number().int().default(0),
  refType: z.string().default(""),
  refId: z.string().default(""),
  note: z.string().default(""),
  createdAt: z.string().nullable().optional(),
});
export type LeadCreditLedger = z.infer<typeof LeadCreditLedgerSchema>;

/* ------------------------------------------------------------------ */
/* Segments & marketing campaigns                                      */
/* ------------------------------------------------------------------ */

export const AudienceTypeSchema = z.enum(["customers", "leads"]);
export type AudienceType = z.infer<typeof AudienceTypeSchema>;

export const SegmentFiltersSchema = z.object({
  tags: z.array(z.string()).default([]),
  tagMatch: z.enum(["any", "all"]).default("any"),
  city: z.string().nullable().optional(),
  createdWithinDays: z.number().int().positive().nullable().optional(),
  minTotalSpend: z.number().nonnegative().nullable().optional(),
  maxTotalSpend: z.number().nonnegative().nullable().optional(),
  minOrders: z.number().int().nonnegative().nullable().optional(),
  maxOrders: z.number().int().nonnegative().nullable().optional(),
  minVisits: z.number().int().nonnegative().nullable().optional(),
  dormantDays: z.number().int().positive().nullable().optional(),
  stages: z.array(z.string()).default([]),
  sources: z.array(z.string()).default([]),
});
export type SegmentFilters = z.infer<typeof SegmentFiltersSchema>;

export const SegmentSchema = z.object({
  id: z.string(),
  shopId: z.string(),
  name: z.string(),
  description: z.string().default(""),
  audience: AudienceTypeSchema,
  filters: SegmentFiltersSchema,
  memberCount: z.number().int().nonnegative().default(0),
  createdAt: z.string().optional(),
});
export type Segment = z.infer<typeof SegmentSchema>;

export const SegmentMemberSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  tags: z.array(z.string()).default([]),
  detail: z.string().default(""),
  customerId: z.string().nullable().optional(),
});
export type SegmentMember = z.infer<typeof SegmentMemberSchema>;

export const SegmentPreviewSchema = z.object({
  total: z.number().int().nonnegative(),
  items: z.array(SegmentMemberSchema).default([]),
});
export type SegmentPreview = z.infer<typeof SegmentPreviewSchema>;

export const CampaignStatusSchema = z.enum([
  "draft",
  "scheduled",
  "running",
  "completed",
  "cancelled",
]);
export type CampaignStatus = z.infer<typeof CampaignStatusSchema>;

export const CampaignChannelSchema = z.enum([
  "whatsapp",
  "sms",
  "email",
  "in-store",
]);
export type CampaignChannel = z.infer<typeof CampaignChannelSchema>;

export const CampaignSchema = z.object({
  id: z.string(),
  shopId: z.string(),
  name: z.string(),
  channel: CampaignChannelSchema,
  segmentId: z.string().nullable().optional(),
  segmentName: z.string().nullable().optional(),
  audience: AudienceTypeSchema,
  filters: SegmentFiltersSchema,
  message: z.string().default(""),
  offerCode: z.string().default(""),
  status: CampaignStatusSchema,
  scheduledAt: z.string().nullable().optional(),
  notes: z.string().default(""),
  audienceCount: z.number().int().nonnegative().default(0),
  sentCount: z.number().int().nonnegative().default(0),
  pendingCount: z.number().int().nonnegative().default(0),
  createdAt: z.string().optional(),
});
export type Campaign = z.infer<typeof CampaignSchema>;

export const CampaignRecipientSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  name: z.string().default(""),
  phone: z.string().default(""),
  email: z.string().default(""),
  status: z.string(),
  sentAt: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
});
export type CampaignRecipient = z.infer<typeof CampaignRecipientSchema>;

/* ------------------------------------------------------------------ */
/* Staff, auth & permissions (seller app)                              */
/* ------------------------------------------------------------------ */

export const StaffRoleSchema = z.enum(["store_admin", "manager", "cashier", "inventory"]);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const PermissionSchema = z.enum([
  "pos.billing",
  "orders.manage",
  "inventory.manage",
  "products.manage",
  "reports.view",
  "staff.manage",
  "settings.manage",
]);
export type Permission = z.infer<typeof PermissionSchema>;

export const ROLE_PERMISSIONS: Record<StaffRole, Permission[]> = {
  store_admin: [
    "pos.billing",
    "orders.manage",
    "inventory.manage",
    "products.manage",
    "reports.view",
    "staff.manage",
    "settings.manage",
  ],
  manager: [
    "pos.billing",
    "orders.manage",
    "inventory.manage",
    "products.manage",
    "reports.view",
  ],
  cashier: ["pos.billing"],
  inventory: ["inventory.manage", "products.manage"],
};

export const EmployeeStatusSchema = z.enum(["active", "invited", "disabled"]);
export type EmployeeStatus = z.infer<typeof EmployeeStatusSchema>;

export const EmployeeSchema = z.object({
  id: z.string(),
  shopId: z.string(),
  name: z.string(),
  email: z.string().email(),
  phone: z.string(),
  role: StaffRoleSchema,
  permissions: z.array(PermissionSchema),
  status: EmployeeStatusSchema,
  hasPasscode: z.boolean().default(false),
  createdAt: z.string(),
});
export type Employee = z.infer<typeof EmployeeSchema>;

const PasscodeSchema = z
  .string()
  .regex(/^\d{4,8}$/, "Passcode must be 4-8 digits");

export const CreateEmployeeInputSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email"),
  phone: z.string().optional().default(""),
  role: StaffRoleSchema,
  permissions: z.array(PermissionSchema).min(1, "Select at least one permission"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .optional(),
  passcode: PasscodeSchema.optional(),
});
export type CreateEmployeeInput = z.infer<typeof CreateEmployeeInputSchema>;

export const UpdateEmployeeInputSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").optional(),
  email: z.string().email("Enter a valid email").optional(),
  phone: z.string().optional(),
  role: StaffRoleSchema.optional(),
  permissions: z.array(PermissionSchema).min(1).optional(),
  status: EmployeeStatusSchema.optional(),
  passcode: PasscodeSchema.optional(),
});
export type UpdateEmployeeInput = z.infer<typeof UpdateEmployeeInputSchema>;

export const LoginInputSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const SessionSchema = z.object({
  token: z.string(),
  employee: EmployeeSchema,
});
export type Session = z.infer<typeof SessionSchema>;

export const PosSaleLineSchema = z.object({
  id: z.string(),
  productId: z.string().nullable().optional(),
  productName: z.string(),
  size: z.string(),
  qty: z.number().int().nonnegative(),
  unitPrice: z.number().nonnegative(),
  taxPercent: z.number().nonnegative().default(0),
  discountType: z.enum(["fixed", "percentage"]).default("fixed"),
  discountValue: z.number().nonnegative().default(0),
  discount: z.number().nonnegative().default(0),
  lineTotal: z.number().nonnegative(),
  returnedQty: z.number().int().nonnegative().default(0),
});
export type PosSaleLine = z.infer<typeof PosSaleLineSchema>;

export const PosSalePaymentSchema = z.object({
  method: z.string(),
  amount: z.number(),
});
export type PosSalePayment = z.infer<typeof PosSalePaymentSchema>;

export const PosSaleSchema = z.object({
  id: z.string(),
  reference: z.string(),
  shopId: z.string(),
  customerId: z.string().nullable().optional(),
  customerName: z.string().nullable().optional(),
  customerPhone: z.string().nullable().optional(),
  itemsCount: z.number().int().nonnegative(),
  subtotal: z.number(),
  discount: z.number(),
  discountType: z.enum(["fixed", "percentage"]).default("fixed"),
  discountValue: z.number().default(0),
  tagDiscount: z.number().default(0),
  tagDiscounts: z.array(TagOfferSchema).default([]),
  payments: z.array(PosSalePaymentSchema).default([]),
  tax: z.number(),
  total: z.number(),
  paymentMethod: z.string(),
  status: z.string().default("completed"),
  saleDate: z.string().nullable().optional(),
  note: z.string().default(""),
  googleReviewStatus: z.string().default("none"),
  googleReviewRequestedAt: z.string().nullable().optional(),
  googleReviewMarkedAt: z.string().nullable().optional(),
  googleReviewNote: z.string().default(""),
  soldByName: z.string().nullable().optional(),
  salesEmployeeId: z.string().nullable().optional(),
  salesPersonName: z.string().nullable().optional(),
  createdAt: z.string(),
  lines: z.array(PosSaleLineSchema).default([]),
});
export type PosSale = z.infer<typeof PosSaleSchema>;

/* ------------------------------------------------------------------ */
/* Marketing hub (SMS/WhatsApp, Google reviews, Rebuy Radar)           */
/* ------------------------------------------------------------------ */

export const MarketingConnectionSchema = z.object({
  id: z.number(),
  shopId: z.string(),
  channel: z.string(),
  provider: z.string().default(""),
  status: z.string().default("disconnected"),
  accountRef: z.string().default(""),
  phoneNumber: z.string().default(""),
  config: z.record(z.unknown()).default({}),
  connected: z.boolean().default(false),
  lastTestedAt: z.string().nullable().optional(),
  lastError: z.string().nullable().optional(),
});
export type MarketingConnection = z.infer<typeof MarketingConnectionSchema>;

export const MarketingSettingSchema = z.object({
  shopId: z.string(),
  googleReviewLink: z.string().default(""),
  googleMessageTemplate: z.string().default(""),
  googleDefaultChannel: z.string().default("whatsapp"),
  rebuyRecurrenceDays: z.number().int().default(365),
  rebuyFirstLeadDays: z.number().int().default(25),
  rebuySecondLeadDays: z.number().int().default(14),
  rebuyDefaultChannel: z.string().default("whatsapp"),
  rebuyMessageTemplate: z.string().default(""),
});
export type MarketingSetting = z.infer<typeof MarketingSettingSchema>;

export const GoogleReviewSchema = z.object({
  saleId: z.number(),
  reference: z.string(),
  customerId: z.number().nullable().optional(),
  customerName: z.string().default(""),
  customerPhone: z.string().default(""),
  saleDate: z.string().nullable().optional(),
  total: z.number().default(0),
  status: z.string().default("pending"),
  requestedAt: z.string().nullable().optional(),
  markedAt: z.string().nullable().optional(),
  note: z.string().default(""),
});
export type GoogleReview = z.infer<typeof GoogleReviewSchema>;

export const GoogleReviewSendResultSchema = z.object({
  sent: z.number(),
  failed: z.number(),
  skipped: z.number(),
  details: z
    .array(
      z.object({
        saleId: z.number(),
        customerName: z.string().default(""),
        status: z.string(),
        error: z.string().nullable().optional(),
      }),
    )
    .default([]),
});
export type GoogleReviewSendResult = z.infer<
  typeof GoogleReviewSendResultSchema
>;

export const RebuyPredictionSchema = z.object({
  customerId: z.number(),
  customerName: z.string().default(""),
  phone: z.string().default(""),
  productId: z.number().nullable().optional(),
  productKey: z.string(),
  productName: z.string().default(""),
  lastPurchaseDate: z.string(),
  predictedDate: z.string(),
  firstDueDate: z.string(),
  secondDueDate: z.string(),
  firstSentAt: z.string().nullable().optional(),
  secondSentAt: z.string().nullable().optional(),
  firstScheduledFor: z.string().nullable().optional(),
  secondScheduledFor: z.string().nullable().optional(),
  status: z.string().default("upcoming"),
  daysUntil: z.number().int().default(0),
});
export type RebuyPrediction = z.infer<typeof RebuyPredictionSchema>;

export const RebuyReminderResultSchema = z.object({
  id: z.number().nullable().optional(),
  ok: z.boolean().default(true),
  status: z.string().default("sent"),
  providerMessageId: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
  simulated: z.boolean().default(false),
});
export type RebuyReminderResult = z.infer<typeof RebuyReminderResultSchema>;

/* ------------------------------------------------------------------ */
/* Seller onboarding & workspace (Phase B)                             */
/* ------------------------------------------------------------------ */

export const BusinessTypeSchema = z.enum([
  "store",
  "multi_location",
  "brand",
  "combination",
]);
export type BusinessType = z.infer<typeof BusinessTypeSchema>;

export const FulfillmentOptionSchema = z.enum(["pickup", "ship_from_store"]);
export type FulfillmentOption = z.infer<typeof FulfillmentOptionSchema>;

export const SellerProfileSchema = z.object({
  shopId: z.string(),
  businessName: z.string(),
  businessType: BusinessTypeSchema,
  contactEmail: z.string(),
  contactPhone: z.string(),
  legalEntityId: z.string().nullable().optional(),
  description: z.string(),
  status: z.string(),
  payoutStatus: z.string(),
});
export type SellerProfile = z.infer<typeof SellerProfileSchema>;

export const SellerLocationSchema = z.object({
  id: z.string(),
  name: z.string(),
  addressLine1: z.string(),
  addressLine2: z.string(),
  city: z.string(),
  state: z.string(),
  postalCode: z.string(),
  country: z.string(),
  timezone: z.string(),
  fulfillmentOptions: z.array(FulfillmentOptionSchema),
  allowNegativeStock: z.boolean(),
  adjustmentApprovalThreshold: z.number(),
  isActive: z.boolean(),
});
export type SellerLocation = z.infer<typeof SellerLocationSchema>;

export const PayoutInfoSchema = z.object({
  method: z.enum(["bank", "upi"]),
  accountName: z.string(),
  accountNumberMasked: z.string(),
  ifsc: z.string(),
  upiId: z.string(),
  gstin: z.string(),
  verificationStatus: z.string(),
});
export type PayoutInfo = z.infer<typeof PayoutInfoSchema>;

export const OnboardingTaskSchema = z.object({
  key: z.string(),
  label: z.string(),
  status: z.enum(["pending", "done", "blocked"]),
  blockedReason: z.string().nullable().optional(),
  sortOrder: z.number(),
});
export type OnboardingTask = z.infer<typeof OnboardingTaskSchema>;

export const OnboardingSchema = z.object({
  tasks: z.array(OnboardingTaskSchema),
  completed: z.number(),
  total: z.number(),
  percent: z.number(),
});
export type Onboarding = z.infer<typeof OnboardingSchema>;

export const SellerMeSchema = z.object({
  profile: SellerProfileSchema.nullable(),
  locations: z.array(SellerLocationSchema),
  payout: PayoutInfoSchema.nullable(),
  onboarding: OnboardingSchema,
});
export type SellerMe = z.infer<typeof SellerMeSchema>;

/* ------------------------------------------------------------------ */
/* Inventory (Phase D)                                                 */
/* ------------------------------------------------------------------ */

export const StockRowSchema = z.object({
  variantId: z.number(),
  productId: z.number(),
  productName: z.string(),
  size: z.string(),
  sku: z.string().nullable().optional(),
  locationId: z.number(),
  onHand: z.number(),
  reserved: z.number(),
  available: z.number(),
  damaged: z.number(),
  inTransit: z.number(),
  lowStock: z.boolean(),
});
export type StockRow = z.infer<typeof StockRowSchema>;

export const LedgerEntrySchema = z.object({
  id: z.number(),
  variantId: z.number(),
  locationId: z.number(),
  eventType: z.string(),
  qtyDelta: z.number(),
  reservedDelta: z.number(),
  onHandAfter: z.number(),
  reservedAfter: z.number(),
  availableAfter: z.number(),
  reason: z.string(),
  createdAt: z.string(),
});
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;

export const LowStockSchema = z.object({
  variantId: z.number(),
  locationId: z.number(),
  available: z.number(),
  threshold: z.number(),
  productName: z.string().default(""),
  size: z.string().default(""),
});
export type LowStock = z.infer<typeof LowStockSchema>;

/* ------------------------------------------------------------------ */
/* Purchases                                                          */
/* ------------------------------------------------------------------ */

export const PurchaseStatusSchema = z.enum([
  "paid",
  "pending",
  "cancelled",
  "draft",
]);
export type PurchaseStatus = z.infer<typeof PurchaseStatusSchema>;

export const PurchaseCategorySchema = z.enum([
  "store",
  "assets",
  "miscellaneous",
]);
export type PurchaseCategory = z.infer<typeof PurchaseCategorySchema>;

export const PurchaseSchema = z.object({
  id: z.string(),
  reference: z.string(),
  shopId: z.string(),
  vendorName: z.string(),
  vendorPhone: z.string().nullable().optional(),
  category: PurchaseCategorySchema,
  description: z.string().default(""),
  billNumber: z.string().default(""),
  amount: z.number(),
  status: PurchaseStatusSchema,
  purchaseDate: z.string().nullable().optional(),
  paymentMethod: z.string().default(""),
  notes: z.string().default(""),
  createdByEmployeeId: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});
export type Purchase = z.infer<typeof PurchaseSchema>;

export const PurchasePageSchema = z.object({
  items: z.array(PurchaseSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
  totalValue: z.number().default(0),
});
export type PurchasePage = z.infer<typeof PurchasePageSchema>;

export const PurchaseSummarySchema = z.object({
  total: z.number(),
  totalValue: z.number(),
  paidValue: z.number(),
  pendingValue: z.number(),
  draftsValue: z.number(),
  paidCount: z.number(),
  pendingCount: z.number(),
  draftCount: z.number(),
  cancelledCount: z.number(),
});
export type PurchaseSummary = z.infer<typeof PurchaseSummarySchema>;

export const PurchaseInputSchema = z.object({
  vendorName: z.string().trim().min(1, "Vendor name is required"),
  vendorPhone: z.string().optional(),
  category: PurchaseCategorySchema,
  description: z.string().optional(),
  billNumber: z.string().optional(),
  amount: z.number().nonnegative(),
  status: PurchaseStatusSchema,
  purchaseDate: z.string().optional(),
  paymentMethod: z.string().optional(),
  notes: z.string().optional(),
});
export type PurchaseInput = z.infer<typeof PurchaseInputSchema>;

