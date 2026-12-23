import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import type {
  AssistedOrder,
  CreateAssistedOrderInput,
  CreateEmployeeInput,
  UpdateEmployeeInput,
  Customer,
  Employee,
  EmployeeStatus,
  Lead,
  LeadSummary,
  LeadSource,
  PlatformLeadFacets,
  PlatformLeadPage,
  PlatformLeadQuote,
  PlatformLeadPurchase,
  PurchasedLeadPage,
  LeadWallet,
  LeadCreditLedger,
  LoginInput,
  ManagedProduct,
  MediaAsset,
  PayoutInfo,
  PosSale,
  Purchase,
  PurchaseCategory,
  PurchaseInput,
  PurchaseStatus,
  PurchaseSummary,
  TagDiscount,
  MarketingConnection,
  MarketingSetting,
  GoogleReview,
  GoogleReviewSendResult,
  RebuyPrediction,
  RebuyReminderResult,
  SellerLocation,
  SellerMe,
  SellerProfile,
  Session,
  Shop,
} from "@shopkid/schemas";
import {
  createAssistedOrder,
  createCustomer,
  createEmployee,
  createPosSale,
  createSellerLocation,
  fetchAssistedOrders,
  fetchCrossStoreAvailability,
  fetchCustomerSummary,
  fetchCustomers,
  fetchCustomerTags,
  fetchLeads,
  fetchLeadSummary,
  fetchLeadSources,
  createLead,
  updateLead,
  convertLead,
  deleteLead,
  deleteLeadsWithoutPhone,
  fetchPlatformLeadFacets,
  fetchPlatformLeads,
  quotePlatformLeads,
  purchasePlatformLeads,
  fetchPurchasedLeads,
  importPlatformLeadsFile,
  importLeadsFile,
  importSalesFiles,
  fetchLeadWallet,
  fetchLeadWalletLedger,
  topupLeadWallet,
  fetchSegments,
  createSegment,
  updateSegment,
  deleteSegment,
  fetchCampaigns,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  dispatchCampaign,
  fetchCampaignRecipients,
  fetchCategories,
  fetchManagedProducts,
  fetchTags,
  createCategory,
  createTag,
  fetchPosReturns,
  fetchPosSales,
  fetchPurchases,
  fetchPurchaseSummary,
  createPurchase,
  updatePurchase,
  fetchPosSettings,
  createPosReturn,
  updatePosSettings,
  fetchTeamSalesSummary,
  setSalesTarget,
  fetchInventoryLedger,
  importProductsFile,
  fetchMediaLibrary,
  uploadMediaFile,
  deleteMediaAsset,
  updateManagedProduct,
  patchManagedProduct,
  bulkTagProducts,
  deleteManagedProduct,
  bulkDeleteManagedProducts,
  fetchTagDiscounts,
  saveTagDiscount,
  deleteTagDiscount,
  fetchMarketingConnections,
  saveMarketingConnection,
  deleteMarketingConnection,
  testMarketingConnection,
  fetchMarketingSettings,
  saveMarketingSettings,
  fetchGoogleReviews,
  updateGoogleReview,
  sendGoogleReviewRequests,
  fetchRebuyPredictions,
  sendRebuyReminder,
  runMarketingDue,
  type PatchManagedProductInput,
  type BulkTagInput,
  type SaveTagDiscountInput,
  type MarketingConnectionInput,
  type MarketingSettingInput,
  type GoogleReviewSendInput,
  type RebuyReminderInput,
  fetchInventoryStock,
  fetchLowStock,
  fetchProductSummary,
  fetchProducts,
  fetchSellerMe,
  fetchShops,
  updateShop,
  fetchStaff,
  login,
  updateEmployeeStatus,
  updateEmployee,
  resetEmployeePassword,
  deleteEmployee,
  unlockPos,
  updatePosSale,
  deletePosSale,
  updateCustomer,
  updatePayout,
  updateSellerLocation,
  updateSellerProfile,
  receiveStock,
  adjustStock,
  backfillInventory,
  registerSeller,
  fetchChannels,
  saveChannelConnection,
  disconnectChannel,
  checkChannelHealth,
  fetchChannelListings,
  publishChannelListing,
  unpublishChannelListing,
  fetchChannelSyncLogs,
  resyncChannel,
  type ChannelConnectionInput,
  type ChannelConnection,
  type ChannelListing,
  type CreatePosSaleInput,
  type CustomerInput,
  type CustomerUpdateInput,
  type LeadInput,
  type PlatformLeadFilters,
  type PlatformLeadPurchaseRequest,
  type SegmentInput,
  type CampaignInput,
  type ImportReport,
  type ProductCategory,
  type ProductTag,
  type PosReturnInput,
  type PosReturnRecord,
  type PosSetting,
  type ShopUpdateInput,
  type UpdateManagedProductInput,
  type PayoutInput,
  type SellerLocationInput,
  type SellerProfileInput,
  type ReceiveStockInput,
  type AdjustStockInput,
  type RegisterSellerInput,
} from "./client";

export const queryKeys = {
  shops: ["shops"] as const,
  products: (shopId: string, q = "", page = 1, pageSize = 30) =>
    ["products", shopId, q, page, pageSize] as const,
  managedProducts: (shopId: string, q = "", page = 1, pageSize = 25) =>
    ["managed-products", shopId, q, page, pageSize] as const,
  mediaLibrary: (shopId: string) => ["media-library", shopId] as const,
  customers: (shopId: string, q = "", page = 1, pageSize = 50, tag = "") =>
    ["customers", shopId, q, page, pageSize, tag] as const,
  customerTags: (shopId: string) => ["customer-tags", shopId] as const,
  customerSummary: (shopId: string) => ["customers-summary", shopId] as const,
  leads: (
    shopId: string,
    q = "",
    page = 1,
    pageSize = 25,
    stage = "",
    source = "",
  ) => ["leads", shopId, q, page, pageSize, stage, source] as const,
  leadSummary: (shopId: string) => ["leads-summary", shopId] as const,
  leadSources: (shopId: string) => ["leads-sources", shopId] as const,
  platformLeadFacets: (shopId: string) => ["platform-lead-facets", shopId] as const,
  platformLeads: (shopId: string, filters: unknown, offset = 0) =>
    ["platform-leads", shopId, filters, offset] as const,
  purchasedLeads: (shopId: string, page = 1, pageSize = 25) =>
    ["purchased-leads", shopId, page, pageSize] as const,
  leadWallet: (shopId: string) => ["lead-wallet", shopId] as const,
  leadWalletLedger: (shopId: string) => ["lead-wallet-ledger", shopId] as const,
  segments: (shopId: string) => ["segments", shopId] as const,
  campaigns: (shopId: string, status = "") => ["campaigns", shopId, status] as const,
  campaignRecipients: (campaignId: string) =>
    ["campaign-recipients", campaignId] as const,
  productSummary: (shopId: string) => ["products-summary", shopId] as const,
  crossStore: (query: string, shopId: string) => ["cross-store", shopId, query] as const,
  assistedOrders: (shopId: string) => ["assisted-orders", shopId] as const,
  staff: (shopId: string) => ["staff", shopId] as const,
  sellerMe: ["seller-me"] as const,
  inventoryStock: (locationId: number | null) =>
    ["inventory-stock", locationId] as const,
  inventoryLedger: (locationId: number | null, variantId?: number) =>
    ["inventory-ledger", locationId, variantId ?? null] as const,
  marketingConnections: (shopId: string) =>
    ["marketing-connections", shopId] as const,
  marketingSettings: (shopId: string) => ["marketing-settings", shopId] as const,
  googleReviews: (shopId: string, status = "", q = "") =>
    ["google-reviews", shopId, status, q] as const,
  rebuyPredictions: (shopId: string, windowDays = 120, q = "") =>
    ["rebuy-predictions", shopId, windowDays, q] as const,
  lowStock: (locationId: number | null) => ["low-stock", locationId] as const,
  posSales: (
    shopId: string,
    from = "",
    to = "",
    page = 1,
    pageSize = 25,
    status = "completed",
  ) => ["pos-sales", shopId, from, to, page, pageSize, status] as const,
  purchases: (
    shopId: string,
    q = "",
    status = "",
    category = "",
    page = 1,
    pageSize = 25,
  ) => ["purchases", shopId, q, status, category, page, pageSize] as const,
  purchaseSummary: (shopId: string) => ["purchases-summary", shopId] as const,
  teamSummary: (shopId: string, period: string) =>
    ["team-summary", shopId, period] as const,
  posSettings: (shopId: string) => ["pos-settings", shopId] as const,
  posReturns: (shopId: string) => ["pos-returns", shopId] as const,
  categories: (shopId: string) => ["categories", shopId] as const,
  tags: (shopId: string) => ["tags", shopId] as const,
  tagDiscounts: (shopId: string) => ["tag-discounts", shopId] as const,
  channels: ["channels"] as const,
  channelListings: (channel = "", status = "") =>
    ["channel-listings", channel, status] as const,
  channelSyncLogs: (channel = "") => ["channel-sync-logs", channel] as const,
};

export function useShops() {
  return useQuery({ queryKey: queryKeys.shops, queryFn: fetchShops, staleTime: Infinity });
}

export function useUpdateShop(): UseMutationResult<
  Shop,
  Error,
  { shopId: string; input: ShopUpdateInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, input }) => updateShop(shopId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.shops });
    },
  });
}

export function useProducts(
  shopId: string,
  q = "",
  page = 1,
  pageSize = 30,
) {
  return useQuery({
    queryKey: queryKeys.products(shopId, q, page, pageSize),
    queryFn: () => fetchProducts(shopId, q, page, pageSize),
    enabled: Boolean(shopId),
  });
}

export function useManagedProducts(
  shopId: string,
  q = "",
  page = 1,
  pageSize = 25,
) {
  return useQuery({
    queryKey: queryKeys.managedProducts(shopId, q, page, pageSize),
    queryFn: () => fetchManagedProducts(shopId, q, page, pageSize),
    enabled: Boolean(shopId),
  });
}

export function useUpdateManagedProduct(): UseMutationResult<
  ManagedProduct,
  Error,
  { productId: number; input: UpdateManagedProductInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, input }) => updateManagedProduct(productId, input),
    onSuccess: (product) => {
      queryClient.invalidateQueries({ queryKey: ["managed-products", product.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products", product.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products-summary", product.shopId] });
    },
  });
}

export function useMediaLibrary(shopId: string) {
  return useQuery({
    queryKey: queryKeys.mediaLibrary(shopId),
    queryFn: () => fetchMediaLibrary(shopId),
    enabled: Boolean(shopId),
  });
}

export function useUploadMedia(): UseMutationResult<
  MediaAsset,
  Error,
  { shopId: string; file: File; alt?: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, file, alt }) => uploadMediaFile(shopId, file, alt),
    onSuccess: (_asset, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.mediaLibrary(variables.shopId),
      });
    },
  });
}

export function useDeleteMediaAsset(): UseMutationResult<
  void,
  Error,
  { shopId: string; assetId: number }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, assetId }) => deleteMediaAsset(shopId, assetId),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.mediaLibrary(variables.shopId),
      });
    },
  });
}

export function useImportProducts(): UseMutationResult<
  ImportReport,
  Error,
  { shopId: string; file: File; dryRun?: boolean }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, file, dryRun }) =>
      importProductsFile(shopId, file, dryRun),
    onSuccess: (report) => {
      queryClient.invalidateQueries({ queryKey: ["managed-products", report.shop_id] });
      queryClient.invalidateQueries({ queryKey: ["products", report.shop_id] });
      queryClient.invalidateQueries({ queryKey: ["products-summary", report.shop_id] });
    },
  });
}

export function usePatchManagedProduct(): UseMutationResult<
  ManagedProduct,
  Error,
  { productId: number; shopId: string; patch: PatchManagedProductInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, patch }) => patchManagedProduct(productId, patch),
    onSuccess: (_product, variables) => {
      queryClient.invalidateQueries({ queryKey: ["managed-products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products-summary", variables.shopId] });
    },
  });
}

export function useBulkTagProducts(): UseMutationResult<
  { tag: string; updated: number; total: number },
  Error,
  { shopId: string } & BulkTagInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, ...input }) => bulkTagProducts(shopId, input),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ["managed-products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.tags(variables.shopId) });
    },
  });
}

export function useDeleteManagedProduct(): UseMutationResult<
  void,
  Error,
  { productId: number; shopId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productId }) => deleteManagedProduct(productId),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ["managed-products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products-summary", variables.shopId] });
    },
  });
}

export function useBulkDeleteManagedProducts(): UseMutationResult<
  { deleted: number; total: number },
  Error,
  { productIds: number[]; shopId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productIds }) => bulkDeleteManagedProducts(productIds),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ["managed-products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products-summary", variables.shopId] });
    },
  });
}

export function useTagDiscounts(shopId: string) {
  return useQuery({
    queryKey: queryKeys.tagDiscounts(shopId),
    queryFn: () => fetchTagDiscounts(shopId),
    enabled: Boolean(shopId),
  });
}

export function useSaveTagDiscount(): UseMutationResult<
  TagDiscount,
  Error,
  { shopId: string; input: SaveTagDiscountInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, input }) => saveTagDiscount(shopId, input),
    onSuccess: (rule) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tagDiscounts(rule.shopId) });
    },
  });
}

export function useDeleteTagDiscount(): UseMutationResult<
  void,
  Error,
  { ruleId: number; shopId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ruleId }) => deleteTagDiscount(ruleId),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.tagDiscounts(variables.shopId),
      });
    },
  });
}

export function useCustomers(
  shopId: string,
  q = "",
  page = 1,
  pageSize = 50,
  tag = "",
) {
  return useQuery({
    queryKey: queryKeys.customers(shopId, q, page, pageSize, tag),
    queryFn: () => fetchCustomers(shopId, q, page, pageSize, tag),
    enabled: Boolean(shopId),
  });
}

export function useCustomerTags(shopId: string) {
  return useQuery({
    queryKey: queryKeys.customerTags(shopId),
    queryFn: () => fetchCustomerTags(shopId),
    enabled: Boolean(shopId),
  });
}

export function useLeads(
  shopId: string,
  q = "",
  page = 1,
  pageSize = 25,
  stage = "",
  source = "",
) {
  return useQuery({
    queryKey: queryKeys.leads(shopId, q, page, pageSize, stage, source),
    queryFn: () => fetchLeads(shopId, { q, page, pageSize, stage, source }),
    enabled: Boolean(shopId),
  });
}

export function useLeadSummary(shopId: string) {
  return useQuery({
    queryKey: queryKeys.leadSummary(shopId),
    queryFn: () => fetchLeadSummary(shopId),
    enabled: Boolean(shopId),
  });
}

export function useLeadSources(shopId: string) {
  return useQuery({
    queryKey: queryKeys.leadSources(shopId),
    queryFn: () => fetchLeadSources(shopId),
    enabled: Boolean(shopId),
  });
}

export function usePlatformLeadFacets(shopId: string) {
  return useQuery({
    queryKey: queryKeys.platformLeadFacets(shopId),
    queryFn: () => fetchPlatformLeadFacets(shopId),
    enabled: Boolean(shopId),
  });
}

export function usePlatformLeads(
  shopId: string,
  filters: PlatformLeadFilters = {},
  limit = 25,
  offset = 0,
) {
  return useQuery({
    queryKey: queryKeys.platformLeads(shopId, filters, offset),
    queryFn: () => fetchPlatformLeads(shopId, filters, { limit, offset }),
    enabled: Boolean(shopId),
  });
}

export function usePurchasedLeads(shopId: string, page = 1, pageSize = 25) {
  return useQuery({
    queryKey: queryKeys.purchasedLeads(shopId, page, pageSize),
    queryFn: () =>
      fetchPurchasedLeads(shopId, {
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    enabled: Boolean(shopId),
  });
}

export function useLeadWallet(shopId: string) {
  return useQuery({
    queryKey: queryKeys.leadWallet(shopId),
    queryFn: () => fetchLeadWallet(shopId),
    enabled: Boolean(shopId),
  });
}

export function useLeadWalletLedger(shopId: string) {
  return useQuery({
    queryKey: queryKeys.leadWalletLedger(shopId),
    queryFn: () => fetchLeadWalletLedger(shopId),
    enabled: Boolean(shopId),
  });
}

export function useCustomerSummary(shopId: string) {
  return useQuery({
    queryKey: queryKeys.customerSummary(shopId),
    queryFn: () => fetchCustomerSummary(shopId),
    enabled: Boolean(shopId),
  });
}

export function useProductSummary(shopId: string) {
  return useQuery({
    queryKey: queryKeys.productSummary(shopId),
    queryFn: () => fetchProductSummary(shopId),
    enabled: Boolean(shopId),
  });
}

export function useCrossStore(query: string, shopId: string) {
  return useQuery({
    queryKey: queryKeys.crossStore(query, shopId),
    queryFn: () => fetchCrossStoreAvailability(query, shopId),
    enabled: Boolean(shopId),
    staleTime: 10_000,
  });
}

export function useAssistedOrders(shopId: string) {
  return useQuery({
    queryKey: queryKeys.assistedOrders(shopId),
    queryFn: () => fetchAssistedOrders(shopId),
    enabled: Boolean(shopId),
  });
}

export function useCreateAssistedOrder(): UseMutationResult<
  AssistedOrder,
  Error,
  CreateAssistedOrderInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createAssistedOrder,
    onSuccess: (order) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.assistedOrders(order.referringShopId) });
      queryClient.invalidateQueries({ queryKey: ["cross-store"] });
      queryClient.invalidateQueries({ queryKey: ["products", order.owningShopId] });
      queryClient.invalidateQueries({ queryKey: ["products", order.referringShopId] });
      queryClient.invalidateQueries({ queryKey: ["products-summary"] });
    },
  });
}

/* ------------------------- Auth & staff hooks ------------------------- */

export function useLogin(): UseMutationResult<Session, Error, LoginInput> {
  return useMutation({ mutationFn: login });
}

export function useStaff(shopId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.staff(shopId),
    queryFn: () => fetchStaff(shopId),
    enabled: Boolean(shopId) && enabled,
  });
}

export function useCreateEmployee(): UseMutationResult<
  Employee,
  Error,
  { shopId: string; input: CreateEmployeeInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, input }) => createEmployee(shopId, input),
    onSuccess: (employee) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.staff(employee.shopId) });
    },
  });
}

export function useUpdateEmployeeStatus(): UseMutationResult<
  Employee,
  Error,
  { shopId: string; employeeId: string; status: EmployeeStatus }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, employeeId, status }) =>
      updateEmployeeStatus(shopId, employeeId, status),
    onSuccess: (employee) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.staff(employee.shopId) });
    },
  });
}

export function useUpdateEmployee(): UseMutationResult<
  Employee,
  Error,
  { employeeId: string; input: UpdateEmployeeInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ employeeId, input }) => updateEmployee(employeeId, input),
    onSuccess: (employee) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.staff(employee.shopId) });
    },
  });
}

export function useResetEmployeePassword(): UseMutationResult<
  Employee,
  Error,
  { employeeId: string; password: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ employeeId, password }) =>
      resetEmployeePassword(employeeId, password),
    onSuccess: (employee) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.staff(employee.shopId) });
    },
  });
}

export function useDeleteEmployee(): UseMutationResult<
  void,
  Error,
  { shopId: string; employeeId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ employeeId }) => deleteEmployee(employeeId),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.staff(variables.shopId) });
    },
  });
}

export function useUnlockPos(): UseMutationResult<boolean, Error, string> {
  return useMutation({ mutationFn: (passcode: string) => unlockPos(passcode) });
}

/* ----------------------------- POS sales ----------------------------- */

export function usePosSales(
  shopId: string,
  from: string,
  to: string,
  page = 1,
  pageSize = 25,
  status: "draft" | "completed" = "completed",
) {
  return useQuery({
    queryKey: queryKeys.posSales(shopId, from, to, page, pageSize, status),
    queryFn: () => fetchPosSales(shopId, from, to, page, pageSize, status),
    enabled: Boolean(shopId),
  });
}

export function usePurchases(
  shopId: string,
  q = "",
  status: PurchaseStatus | "" = "",
  category: PurchaseCategory | "" = "",
  page = 1,
  pageSize = 25,
) {
  return useQuery({
    queryKey: queryKeys.purchases(shopId, q, status, category, page, pageSize),
    queryFn: () =>
      fetchPurchases(shopId, q, status, category, page, pageSize),
    enabled: Boolean(shopId),
  });
}

export function usePurchaseSummary(shopId: string) {
  return useQuery({
    queryKey: queryKeys.purchaseSummary(shopId),
    queryFn: () => fetchPurchaseSummary(shopId),
    enabled: Boolean(shopId),
  });
}

export function useCreatePurchase(): UseMutationResult<
  Purchase,
  Error,
  { shopId: string; input: PurchaseInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, input }) => createPurchase(shopId, input),
    onSuccess: (_purchase, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["purchases", variables.shopId],
      });
      queryClient.invalidateQueries({
        queryKey: ["purchases-summary", variables.shopId],
      });
    },
  });
}

export function useUpdatePurchase(): UseMutationResult<
  Purchase,
  Error,
  { shopId: string; purchaseId: string; input: PurchaseInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, purchaseId, input }) =>
      updatePurchase(shopId, purchaseId, input),
    onSuccess: (_purchase, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["purchases", variables.shopId],
      });
      queryClient.invalidateQueries({
        queryKey: ["purchases-summary", variables.shopId],
      });
    },
  });
}

export function usePosSettings(shopId: string) {
  return useQuery({
    queryKey: queryKeys.posSettings(shopId),
    queryFn: () => fetchPosSettings(shopId),
    enabled: Boolean(shopId),
  });
}

export function useUpdatePosSettings(): UseMutationResult<
  PosSetting,
  Error,
  {
    shopId: string;
    allowCashRefund: boolean;
    hideOutOfStockOnline: boolean;
    taxInclusive: boolean;
    returnPolicyMessage: string;
    exchangeDays: number;
  }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      shopId,
      allowCashRefund,
      hideOutOfStockOnline,
      taxInclusive,
      returnPolicyMessage,
      exchangeDays,
    }) =>
      updatePosSettings(
        shopId,
        allowCashRefund,
        hideOutOfStockOnline,
        taxInclusive,
        returnPolicyMessage,
        exchangeDays,
      ),
    onSuccess: (setting) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.posSettings(setting.shopId) }),
  });
}

export function useCategories(shopId: string) {
  return useQuery({
    queryKey: queryKeys.categories(shopId),
    queryFn: () => fetchCategories(shopId),
    enabled: Boolean(shopId),
  });
}

export function useCreateCategory(): UseMutationResult<
  ProductCategory,
  Error,
  { shopId: string; name: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, name }) => createCategory(shopId, name),
    onSuccess: (category) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.categories(category.shopId) }),
  });
}

export function useTags(shopId: string) {
  return useQuery({
    queryKey: queryKeys.tags(shopId),
    queryFn: () => fetchTags(shopId),
    enabled: Boolean(shopId),
  });
}

export function useCreateTag(): UseMutationResult<
  ProductTag,
  Error,
  { shopId: string; name: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, name }) => createTag(shopId, name),
    onSuccess: (tag) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.tags(tag.shopId) }),
  });
}

/* --------------------------- Marketing hub hooks --------------------------- */

export function useMarketingConnections(shopId: string) {
  return useQuery({
    queryKey: queryKeys.marketingConnections(shopId),
    queryFn: () => fetchMarketingConnections(shopId),
    enabled: Boolean(shopId),
  });
}

export function useSaveMarketingConnection(): UseMutationResult<
  MarketingConnection,
  Error,
  { shopId: string; channel: string; input: MarketingConnectionInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, channel, input }) =>
      saveMarketingConnection(shopId, channel, input),
    onSuccess: (_conn, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.marketingConnections(variables.shopId),
      });
    },
  });
}

export function useDeleteMarketingConnection(): UseMutationResult<
  void,
  Error,
  { shopId: string; channel: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, channel }) => deleteMarketingConnection(shopId, channel),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.marketingConnections(variables.shopId),
      });
    },
  });
}

export function useTestMarketingConnection(): UseMutationResult<
  { ok: boolean; providerMessageId?: string | null; error?: string | null },
  Error,
  { shopId: string; channel: string; to: string; message?: string }
> {
  return useMutation({
    mutationFn: ({ shopId, channel, to, message }) =>
      testMarketingConnection(shopId, channel, to, message),
  });
}

export function useMarketingSettings(shopId: string) {
  return useQuery({
    queryKey: queryKeys.marketingSettings(shopId),
    queryFn: () => fetchMarketingSettings(shopId),
    enabled: Boolean(shopId),
  });
}

export function useSaveMarketingSettings(): UseMutationResult<
  MarketingSetting,
  Error,
  { shopId: string; input: MarketingSettingInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, input }) => saveMarketingSettings(shopId, input),
    onSuccess: (setting) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.marketingSettings(setting.shopId),
      });
    },
  });
}

export function useGoogleReviews(shopId: string, status = "", q = "") {
  return useQuery({
    queryKey: queryKeys.googleReviews(shopId, status, q),
    queryFn: () => fetchGoogleReviews(shopId, status, q),
    enabled: Boolean(shopId),
  });
}

export function useUpdateGoogleReview(): UseMutationResult<
  GoogleReview,
  Error,
  {
    shopId: string;
    saleId: number;
    status: "pending" | "requested" | "done" | "skipped";
    note?: string;
  }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, saleId, status, note }) =>
      updateGoogleReview(shopId, saleId, status, note),
    onSuccess: (_review, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["google-reviews", variables.shopId],
      });
      queryClient.invalidateQueries({ queryKey: ["pos-sales", variables.shopId] });
    },
  });
}

export function useSendGoogleReviews(): UseMutationResult<
  GoogleReviewSendResult,
  Error,
  { shopId: string; input?: GoogleReviewSendInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, input }) => sendGoogleReviewRequests(shopId, input),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["google-reviews", variables.shopId],
      });
      queryClient.invalidateQueries({ queryKey: ["pos-sales", variables.shopId] });
    },
  });
}

export function useRebuyPredictions(shopId: string, windowDays = 120, q = "") {
  return useQuery({
    queryKey: queryKeys.rebuyPredictions(shopId, windowDays, q),
    queryFn: () => fetchRebuyPredictions(shopId, windowDays, q),
    enabled: Boolean(shopId),
  });
}

export function useSendRebuyReminder(): UseMutationResult<
  RebuyReminderResult,
  Error,
  { shopId: string; input: RebuyReminderInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, input }) => sendRebuyReminder(shopId, input),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["rebuy-predictions", variables.shopId],
      });
    },
  });
}

export function useRunMarketingDue(): UseMutationResult<
  { campaigns: number; reminders: number },
  Error,
  { shopId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId }) => runMarketingDue(shopId),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["rebuy-predictions", variables.shopId],
      });
      queryClient.invalidateQueries({ queryKey: ["google-reviews", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["campaigns", variables.shopId] });
    },
  });
}

export function usePosReturns(shopId: string) {
  return useQuery({
    queryKey: queryKeys.posReturns(shopId),
    queryFn: () => fetchPosReturns(shopId),
    enabled: Boolean(shopId),
  });
}

export function useCreatePosReturn(): UseMutationResult<
  PosReturnRecord,
  Error,
  { saleId: string; shopId: string; input: PosReturnInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ saleId, input }) => createPosReturn(saleId, input),
    onSuccess: (_record, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.posReturns(variables.shopId) });
      queryClient.invalidateQueries({ queryKey: ["pos-sales", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products-summary", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["managed-products", variables.shopId] });
      queryClient.invalidateQueries({ queryKey: ["customers", variables.shopId] });
    },
  });
}

export function useTeamSalesSummary(shopId: string, period: string) {
  return useQuery({
    queryKey: queryKeys.teamSummary(shopId, period),
    queryFn: () => fetchTeamSalesSummary(shopId, period),
    enabled: Boolean(shopId && period),
  });
}

export function useSetSalesTarget(): UseMutationResult<
  void,
  Error,
  { employeeId: string; period: string; targetAmount: number; shopId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ employeeId, period, targetAmount }) =>
      setSalesTarget({ employeeId, period, targetAmount }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamSummary(variables.shopId, variables.period),
      });
    },
  });
}

export function useCreatePosSale(): UseMutationResult<PosSale, Error, CreatePosSaleInput> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createPosSale,
    onSuccess: (sale) => {
      queryClient.invalidateQueries({ queryKey: ["pos-sales", sale.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products", sale.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products-summary", sale.shopId] });
      queryClient.invalidateQueries({ queryKey: ["customers", sale.shopId] });
      queryClient.invalidateQueries({ queryKey: ["customers-summary", sale.shopId] });
    },
  });
}

export function useCreateCustomer(): UseMutationResult<
  Customer,
  Error,
  { shopId: string } & CustomerInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, ...input }) => createCustomer(shopId, input),
    onSuccess: (customer) => {
      queryClient.invalidateQueries({ queryKey: ["customers", customer.shopId] });
      queryClient.invalidateQueries({ queryKey: ["customers-summary", customer.shopId] });
      queryClient.invalidateQueries({ queryKey: ["customer-tags", customer.shopId] });
    },
  });
}

export function useUpdateCustomer(): UseMutationResult<
  Customer,
  Error,
  { shopId: string; customerId: string } & CustomerUpdateInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, customerId, ...input }) =>
      updateCustomer(shopId, customerId, input),
    onSuccess: (customer) => {
      queryClient.invalidateQueries({ queryKey: ["customers", customer.shopId] });
      queryClient.invalidateQueries({ queryKey: ["customers-summary", customer.shopId] });
      queryClient.invalidateQueries({ queryKey: ["customer-tags", customer.shopId] });
    },
  });
}

function invalidateLeadQueries(queryClient: ReturnType<typeof useQueryClient>, shopId: string) {
  queryClient.invalidateQueries({ queryKey: ["leads", shopId] });
  queryClient.invalidateQueries({ queryKey: ["leads-summary", shopId] });
  queryClient.invalidateQueries({ queryKey: ["leads-sources", shopId] });
}

export function useCreateLead(): UseMutationResult<
  Lead,
  Error,
  { shopId: string } & LeadInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, ...input }) => createLead(shopId, input),
    onSuccess: (lead) => invalidateLeadQueries(queryClient, lead.shopId),
  });
}

export function useUpdateLead(): UseMutationResult<
  Lead,
  Error,
  { shopId: string; leadId: string } & Partial<LeadInput>
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, leadId, ...input }) => updateLead(shopId, leadId, input),
    onSuccess: (lead) => invalidateLeadQueries(queryClient, lead.shopId),
  });
}

export function useConvertLead(): UseMutationResult<
  Awaited<ReturnType<typeof convertLead>>,
  Error,
  { shopId: string; leadId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, leadId }) => convertLead(shopId, leadId),
    onSuccess: (result) => {
      invalidateLeadQueries(queryClient, result.lead.shopId);
      // A conversion may create or enrich a customer.
      queryClient.invalidateQueries({ queryKey: ["customers", result.customer.shopId] });
      queryClient.invalidateQueries({
        queryKey: ["customers-summary", result.customer.shopId],
      });
      queryClient.invalidateQueries({ queryKey: ["customer-tags", result.customer.shopId] });
    },
  });
}

export function useDeleteLead(): UseMutationResult<
  void,
  Error,
  { shopId: string; leadId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ leadId }) => deleteLead(leadId),
    onSuccess: (_result, variables) =>
      invalidateLeadQueries(queryClient, variables.shopId),
  });
}

export function useDeleteLeadsWithoutPhone(): UseMutationResult<
  number,
  Error,
  { shopId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId }) => deleteLeadsWithoutPhone(shopId),
    onSuccess: (_result, variables) =>
      invalidateLeadQueries(queryClient, variables.shopId),
  });
}

function invalidatePlatformLeadQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  shopId: string,
) {
  queryClient.invalidateQueries({ queryKey: ["platform-leads", shopId] });
  queryClient.invalidateQueries({ queryKey: ["platform-lead-facets", shopId] });
  queryClient.invalidateQueries({ queryKey: ["purchased-leads", shopId] });
  queryClient.invalidateQueries({ queryKey: ["lead-wallet", shopId] });
  queryClient.invalidateQueries({ queryKey: ["lead-wallet-ledger", shopId] });
  invalidateLeadQueries(queryClient, shopId);
}

export function useQuotePlatformLeads(): UseMutationResult<
  PlatformLeadQuote,
  Error,
  { shopId: string } & PlatformLeadPurchaseRequest
> {
  return useMutation({
    mutationFn: ({ shopId, ...request }) => quotePlatformLeads(shopId, request),
  });
}

export function usePurchasePlatformLeads(): UseMutationResult<
  PlatformLeadPurchase,
  Error,
  { shopId: string } & PlatformLeadPurchaseRequest
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, ...request }) => purchasePlatformLeads(shopId, request),
    onSuccess: (_result, variables) =>
      invalidatePlatformLeadQueries(queryClient, variables.shopId),
  });
}

export function useImportPlatformLeads(): UseMutationResult<
  ImportReport,
  Error,
  { file: File; dryRun?: boolean }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ file, dryRun }) => importPlatformLeadsFile(file, dryRun),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-leads"] });
      queryClient.invalidateQueries({ queryKey: ["platform-lead-facets"] });
      queryClient.invalidateQueries({ queryKey: ["purchased-leads"] });
    },
  });
}

export function useTopupLeadWallet(): UseMutationResult<
  LeadWallet,
  Error,
  { shopId: string; credits: number; note?: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, credits, note }) =>
      topupLeadWallet(shopId, credits, note),
    onSuccess: (wallet) => {
      queryClient.invalidateQueries({ queryKey: ["lead-wallet", wallet.shopId] });
      queryClient.invalidateQueries({ queryKey: ["lead-wallet-ledger", wallet.shopId] });
      queryClient.invalidateQueries({ queryKey: ["lead-wallet"] });
    },
  });
}

export function useImportLeads(): UseMutationResult<
  ImportReport,
  Error,
  { shopId: string; file: File; dryRun?: boolean }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, file, dryRun }) => importLeadsFile(shopId, file, dryRun),
    onSuccess: (_report, variables) =>
      invalidateLeadQueries(queryClient, variables.shopId),
  });
}

export function useImportSales(): UseMutationResult<
  ImportReport,
  Error,
  { shopId: string; salesFile: File; itemsFile: File; dryRun?: boolean }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, salesFile, itemsFile, dryRun }) =>
      importSalesFiles(shopId, salesFile, itemsFile, dryRun),
    onSuccess: (report) => {
      queryClient.invalidateQueries({ queryKey: ["pos-sales", report.shop_id] });
      queryClient.invalidateQueries({ queryKey: ["customers", report.shop_id] });
      queryClient.invalidateQueries({
        queryKey: ["customers-summary", report.shop_id],
      });
      queryClient.invalidateQueries({
        queryKey: ["rebuy-predictions", report.shop_id],
      });
    },
  });
}

/* ------------------------- Segments & campaigns ------------------------- */

export function useSegments(shopId: string) {
  return useQuery({
    queryKey: queryKeys.segments(shopId),
    queryFn: () => fetchSegments(shopId),
    enabled: Boolean(shopId),
  });
}

export function useCreateSegment(): UseMutationResult<
  Awaited<ReturnType<typeof createSegment>>,
  Error,
  { shopId: string } & SegmentInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, ...input }) => createSegment(shopId, input),
    onSuccess: (segment) => {
      queryClient.invalidateQueries({ queryKey: ["segments", segment.shopId] });
    },
  });
}

export function useUpdateSegment(): UseMutationResult<
  Awaited<ReturnType<typeof updateSegment>>,
  Error,
  { shopId: string; segmentId: string } & Partial<SegmentInput>
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, segmentId, ...input }) =>
      updateSegment(shopId, segmentId, input),
    onSuccess: (segment) => {
      queryClient.invalidateQueries({ queryKey: ["segments", segment.shopId] });
      queryClient.invalidateQueries({ queryKey: ["campaigns", segment.shopId] });
    },
  });
}

export function useDeleteSegment(): UseMutationResult<
  void,
  Error,
  { shopId: string; segmentId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, segmentId }) => deleteSegment(shopId, segmentId),
    onSuccess: (_void, { shopId }) => {
      queryClient.invalidateQueries({ queryKey: ["segments", shopId] });
      queryClient.invalidateQueries({ queryKey: ["campaigns", shopId] });
    },
  });
}

export function useCampaigns(shopId: string, status = "") {
  return useQuery({
    queryKey: queryKeys.campaigns(shopId, status),
    queryFn: () => fetchCampaigns(shopId, status),
    enabled: Boolean(shopId),
  });
}

export function useCreateCampaign(): UseMutationResult<
  Awaited<ReturnType<typeof createCampaign>>,
  Error,
  { shopId: string } & CampaignInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, ...input }) => createCampaign(shopId, input),
    onSuccess: (campaign) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns", campaign.shopId] });
    },
  });
}

export function useUpdateCampaign(): UseMutationResult<
  Awaited<ReturnType<typeof updateCampaign>>,
  Error,
  { shopId: string; campaignId: string } & Partial<CampaignInput>
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, campaignId, ...input }) =>
      updateCampaign(shopId, campaignId, input),
    onSuccess: (campaign) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns", campaign.shopId] });
      queryClient.invalidateQueries({
        queryKey: ["campaign-recipients", campaign.id],
      });
    },
  });
}

export function useDeleteCampaign(): UseMutationResult<
  void,
  Error,
  { shopId: string; campaignId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, campaignId }) => deleteCampaign(shopId, campaignId),
    onSuccess: (_void, { shopId, campaignId }) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns", shopId] });
      queryClient.invalidateQueries({
        queryKey: ["campaign-recipients", campaignId],
      });
    },
  });
}

export function useDispatchCampaign(): UseMutationResult<
  Awaited<ReturnType<typeof dispatchCampaign>>,
  Error,
  { shopId: string; campaignId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, campaignId }) => dispatchCampaign(shopId, campaignId),
    onSuccess: (_result, { shopId, campaignId }) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns", shopId] });
      queryClient.invalidateQueries({
        queryKey: ["campaign-recipients", campaignId],
      });
    },
  });
}

export function useCampaignRecipients(campaignId: string) {
  return useQuery({
    queryKey: queryKeys.campaignRecipients(campaignId),
    queryFn: () => fetchCampaignRecipients("", campaignId),
    enabled: Boolean(campaignId),
  });
}

export function useUpdatePosSale(): UseMutationResult<
  PosSale,
  Error,
  { saleId: string } & CreatePosSaleInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ saleId, ...input }) => updatePosSale(saleId, input),
    onSuccess: (sale) => {
      queryClient.invalidateQueries({ queryKey: ["pos-sales", sale.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products", sale.shopId] });
      queryClient.invalidateQueries({ queryKey: ["products-summary", sale.shopId] });
      queryClient.invalidateQueries({ queryKey: ["customers", sale.shopId] });
      queryClient.invalidateQueries({ queryKey: ["customers-summary", sale.shopId] });
    },
  });
}

export function useDeletePosSale(): UseMutationResult<
  void,
  Error,
  { saleId: string; shopId: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ saleId }) => deletePosSale(saleId),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ["pos-sales", variables.shopId] });
    },
  });
}

/* ---------------------- Seller onboarding (Phase B) ---------------------- */

export function useSellerMe() {
  return useQuery({
    queryKey: queryKeys.sellerMe,
    queryFn: fetchSellerMe,
    staleTime: 10_000,
  });
}

export function useUpdateSellerProfile(): UseMutationResult<
  SellerProfile,
  Error,
  SellerProfileInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateSellerProfile,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.sellerMe }),
  });
}

export function useCreateSellerLocation(): UseMutationResult<
  SellerLocation,
  Error,
  SellerLocationInput
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createSellerLocation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.sellerMe }),
  });
}

export function useUpdateSellerLocation(): UseMutationResult<
  SellerLocation,
  Error,
  { id: string; input: Partial<SellerLocationInput> & { isActive?: boolean } }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }) => updateSellerLocation(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.sellerMe }),
  });
}

export function useUpdatePayout(): UseMutationResult<PayoutInfo, Error, PayoutInput> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updatePayout,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.sellerMe }),
  });
}

/* ---------------------------- Inventory (Phase D) ---------------------------- */

function invalidateInventory(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["inventory-stock"] });
  queryClient.invalidateQueries({ queryKey: ["inventory-ledger"] });
  queryClient.invalidateQueries({ queryKey: ["low-stock"] });
  queryClient.invalidateQueries({ queryKey: ["products"] });
  queryClient.invalidateQueries({ queryKey: ["products-summary"] });
}

export function useInventoryStock(locationId: number | null) {
  return useQuery({
    queryKey: queryKeys.inventoryStock(locationId),
    queryFn: () => fetchInventoryStock(locationId as number),
    enabled: locationId != null,
  });
}

export function useInventoryLedger(locationId: number | null, variantId?: number) {
  return useQuery({
    queryKey: queryKeys.inventoryLedger(locationId, variantId),
    queryFn: () => fetchInventoryLedger(locationId as number, variantId),
    enabled: locationId != null,
  });
}

export function useLowStock(locationId: number | null) {
  return useQuery({
    queryKey: queryKeys.lowStock(locationId),
    queryFn: () => fetchLowStock(locationId as number),
    enabled: locationId != null,
  });
}

export function useReceiveStock(): UseMutationResult<void, Error, ReceiveStockInput> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: receiveStock,
    onSuccess: () => invalidateInventory(queryClient),
  });
}

export function useAdjustStock(): UseMutationResult<void, Error, AdjustStockInput> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adjustStock,
    onSuccess: () => invalidateInventory(queryClient),
  });
}

export function useBackfillInventory(): UseMutationResult<number, Error, number> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: backfillInventory,
    onSuccess: () => invalidateInventory(queryClient),
  });
}

export function useRegisterSeller(): UseMutationResult<
  Session,
  Error,
  RegisterSellerInput
> {
  return useMutation({ mutationFn: registerSeller });
}

/* -------------------------- External channels (E5) ------------------------- */

function invalidateChannel(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["channels"] });
  queryClient.invalidateQueries({ queryKey: ["channel-listings"] });
  queryClient.invalidateQueries({ queryKey: ["channel-sync-logs"] });
}

export function useChannels() {
  return useQuery({ queryKey: queryKeys.channels, queryFn: fetchChannels });
}

export function useSaveChannelConnection(): UseMutationResult<
  ChannelConnection,
  Error,
  { channel: string; input: ChannelConnectionInput }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ channel, input }) => saveChannelConnection(channel, input),
    onSuccess: () => invalidateChannel(queryClient),
  });
}

export function useDisconnectChannel(): UseMutationResult<
  ChannelConnection,
  Error,
  string
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: disconnectChannel,
    onSuccess: () => invalidateChannel(queryClient),
  });
}

export function useChannelHealth(): UseMutationResult<
  ChannelConnection,
  Error,
  string
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: checkChannelHealth,
    onSuccess: () => invalidateChannel(queryClient),
  });
}

export function useChannelListings(channel = "", status = "") {
  return useQuery({
    queryKey: queryKeys.channelListings(channel, status),
    queryFn: () =>
      fetchChannelListings({
        channel: channel || undefined,
        status: status || undefined,
      }),
  });
}

export function usePublishChannelListing(): UseMutationResult<
  ChannelListing,
  Error,
  { productId: number; channel: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, channel }) =>
      publishChannelListing(productId, channel),
    onSuccess: () => invalidateChannel(queryClient),
  });
}

export function useUnpublishChannelListing(): UseMutationResult<
  ChannelListing,
  Error,
  { productId: number; channel: string }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, channel }) =>
      unpublishChannelListing(productId, channel),
    onSuccess: () => invalidateChannel(queryClient),
  });
}

export function useResyncChannel(): UseMutationResult<
  { published: number; failed: number },
  Error,
  string
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resyncChannel,
    onSuccess: () => invalidateChannel(queryClient),
  });
}

export function useChannelSyncLogs(channel = "") {
  return useQuery({
    queryKey: queryKeys.channelSyncLogs(channel),
    queryFn: () => fetchChannelSyncLogs(channel || undefined),
  });
}
