import {
  AssistedOrderSchema,
  CreateAssistedOrderInputSchema,
  CreateEmployeeInputSchema,
  CustomerSchema,
  EmployeeSchema,
  LoginInputSchema,
  PosSaleSchema,
  ProductSchema,
  SessionSchema,
  ShopSchema,
  type AssistedOrder,
  type CreateAssistedOrderInput,
  type CreateEmployeeInput,
  type Customer,
  type Employee,
  type EmployeeStatus,
  type LoginInput,
  type Permission,
  type PosSale,
  type Product,
  type Session,
  type Shop,
} from "@shopkid/schemas";
import { apiRequest } from "./http";

/* Backend DTOs (snake_case) */
interface ApiShop {
  id: string;
  name: string;
  area: string;
  distance_km: number;
  commission_rate: number;
}

interface ApiVariant {
  id: number;
  size: string;
  barcode: string | null;
  sku: string | null;
  stock: number;
  raw_qty: number;
  unit_price: number;
}

interface ApiProduct {
  id: number;
  shop_id: string;
  name: string;
  category: string;
  description: string;
  unit_price: number;
  price_with_tax: number;
  tax_percent: number;
  discount_percent: number;
  purchase_price: number;
  is_online: boolean;
  is_not_for_sale: boolean;
  status: string;
  variants: ApiVariant[];
}

interface ApiCustomer {
  id: number;
  shop_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  city: string | null;
  state: string | null;
  tags: string | null;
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

export interface CreatePosSaleInput {
  customerId?: string;
  paymentMethod: string;
  discountType: "fixed" | "percentage";
  discountValue: number;
  taxPercent?: number;
  payments: { method: string; amount: number }[];
  items: { productId: string; size: string; qty: number }[];
}

interface ApiPosSaleLine {
  id: number;
  product_id: number;
  variant_id: number | null;
  product_name: string;
  size: string;
  qty: number;
  unit_price: number;
  line_total: number;
}

interface ApiPosSale {
  id: number;
  reference: string;
  shop_id: string;
  customer_id: number | null;
  customer_name: string | null;
  subtotal: number;
  discount: number;
  discount_type: string;
  discount_value: number;
  payments: { method: string; amount: number }[];
  tax: number;
  total: number;
  payment_method: string;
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

interface ApiEmployee {
  id: number;
  shop_id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  permissions: string[];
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
  });
}

function mapProduct(product: ApiProduct): Product {
  const variants = product.variants ?? [];
  const sizes = variants.map((v) => v.size).filter(Boolean);
  const stock = variants.reduce((total, v) => total + Math.max(v.stock, 0), 0);
  const category = product.category || "misc";
  return ProductSchema.parse({
    id: String(product.id),
    shopId: product.shop_id,
    name: product.name,
    category,
    price: product.unit_price,
    stock,
    sizes: sizes.length ? sizes : ["One Size"],
    variants: variants.map((v) => ({
      size: v.size,
      stock: Math.max(v.stock, 0),
      barcode: v.barcode,
    })),
    emoji: EMOJI_BY_CATEGORY[category] ?? "👕",
  });
}

function mapCustomer(customer: ApiCustomer): Customer {
  return CustomerSchema.parse({
    id: String(customer.id),
    shopId: customer.shop_id,
    name: customer.name,
    mobile: customer.phone ?? "",
    visits: customer.visits,
    lastVisit: customer.last_visit ?? "",
    memberSince: "",
    totalSpend: customer.total_spend,
    orders: customer.orders,
    preferredCategory: customer.tags ?? "",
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

export async function fetchCustomers(
  shopId: string,
  q = "",
  page = 1,
  pageSize = 50,
): Promise<Page<Customer>> {
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
  });
  if (q.trim()) params.set("q", q.trim());
  const response = await apiRequest<ApiPage<ApiCustomer>>(
    `/customers?${params.toString()}`,
  );
  return { ...response, items: response.items.map(mapCustomer) };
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

/* ------------------------- POS sales & barcode ------------------------- */

function mapPosSale(sale: ApiPosSale): PosSale {
  return PosSaleSchema.parse({
    id: String(sale.id),
    reference: sale.reference,
    shopId: sale.shop_id,
    customerName: sale.customer_name,
    itemsCount: sale.items_count,
    subtotal: sale.subtotal,
    discount: sale.discount,
    discountType: sale.discount_type === "percentage" ? "percentage" : "fixed",
    discountValue: sale.discount_value,
    payments: sale.payments ?? [],
    tax: sale.tax,
    total: sale.total,
    paymentMethod: sale.payment_method,
    createdAt: sale.created_at,
    lines: (sale.lines ?? []).map((line) => ({
      id: String(line.id),
      productName: line.product_name,
      size: line.size,
      qty: line.qty,
      unitPrice: line.unit_price,
      lineTotal: line.line_total,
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

export async function createCustomer(
  shopId: string,
  input: { name: string; phone?: string; email?: string },
): Promise<Customer> {
  const customer = await apiRequest<ApiCustomer>(
    `/customers?shop_id=${encodeURIComponent(shopId)}`,
    { method: "POST", body: JSON.stringify(input) },
  );
  return mapCustomer(customer);
}

export async function fetchPosSales(
  shopId: string,
  dateFrom?: string,
  dateTo?: string,
  page = 1,
  pageSize = 25,
): Promise<Page<PosSale>> {
  const params = new URLSearchParams({
    shop_id: shopId,
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
  });
  if (dateFrom) params.set("from", dateFrom);
  if (dateTo) params.set("to", dateTo);
  const response = await apiRequest<ApiPage<ApiPosSale>>(
    `/pos-sales?${params.toString()}`,
  );
  return { ...response, items: response.items.map(mapPosSale) };
}

export async function createPosSale(input: CreatePosSaleInput): Promise<PosSale> {
  const sale = await apiRequest<ApiPosSale>("/pos-sales", {
    method: "POST",
    body: JSON.stringify({
      customer_id: input.customerId ? Number(input.customerId) : undefined,
      payment_method: input.paymentMethod,
      discount_type: input.discountType,
      discount_value: input.discountValue,
      payments: input.payments.map((payment) => ({
        method: payment.method,
        amount: payment.amount,
      })),
      tax_percent: input.taxPercent ?? 5,
      items: input.items.map((item) => ({
        product_id: Number(item.productId),
        size: item.size,
        qty: item.qty,
      })),
    }),
  });
  return mapPosSale(sale);
}
