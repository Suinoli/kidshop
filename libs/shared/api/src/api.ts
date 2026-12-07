import {
  AssistedOrderSchema,
  CreateAssistedOrderInputSchema,
  CreateEmployeeInputSchema,
  CustomerSchema,
  EmployeeSchema,
  LoginInputSchema,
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
  type Product,
  type Session,
  type Shop,
} from "@shopkid/schemas";
import { CUSTOMERS_BY_SHOP, DEMO_ACCOUNTS, PRODUCTS, SHOPS, STAFF } from "./mock";

const LATENCY = 220;
const delay = (ms = LATENCY) => new Promise((resolve) => setTimeout(resolve, ms));

/** In-memory assisted orders (demo only). */
const assistedOrders: AssistedOrder[] = [];

export async function fetchShops(): Promise<Shop[]> {
  await delay(120);
  return SHOPS.map((shop) => ShopSchema.parse(shop));
}

export async function fetchProducts(shopId: string): Promise<Product[]> {
  await delay();
  return PRODUCTS.filter((p) => p.shopId === shopId).map((p) => ProductSchema.parse(p));
}

/** Per-shop CRM: only that shop's customer relationships are returned. */
export async function fetchCustomers(shopId: string): Promise<Customer[]> {
  await delay();
  return (CUSTOMERS_BY_SHOP[shopId] ?? []).map((c) => CustomerSchema.parse(c));
}

/**
 * Platform-wide availability for cross-store lookup.
 * Excludes the requesting shop; includes out-of-stock rows so the cashier
 * can see "not available" explicitly.
 */
export async function fetchCrossStoreAvailability(
  query: string,
  excludeShopId: string,
): Promise<Product[]> {
  await delay();
  const q = query.trim().toLowerCase();
  return PRODUCTS.filter(
    (p) =>
      p.shopId !== excludeShopId &&
      (!q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)),
  ).map((p) => ProductSchema.parse(p));
}

/**
 * Assisted order (per approved decisions):
 * - Booking shop (referring) is responsible for pickup & delivery.
 * - Owning shop is the seller of record and pays commission.
 * - Referring shop is an agent earning the referral fee.
 */
export async function createAssistedOrder(
  rawInput: CreateAssistedOrderInput,
): Promise<AssistedOrder> {
  const input = CreateAssistedOrderInputSchema.parse(rawInput);
  await delay(320);

  const product = PRODUCTS.find((p) => p.id === input.productId);
  if (!product) throw new Error("Product not found");
  if (product.stock <= 0) throw new Error("This item is out of stock");

  const owningShop = SHOPS.find((s) => s.id === product.shopId);
  const referringShop = SHOPS.find((s) => s.id === input.referringShopId);
  if (!owningShop || !referringShop) throw new Error("Shop not found");
  if (owningShop.id === referringShop.id) throw new Error("A shop cannot cross-sell to itself");

  const commissionAmount = Math.round(product.price * owningShop.commissionRate);

  const order = AssistedOrderSchema.parse({
    id: `AO-${1001 + assistedOrders.length}`,
    productId: product.id,
    productName: product.name,
    owningShopId: owningShop.id,
    referringShopId: referringShop.id,
    fulfilmentShopId: referringShop.id, // booking shop handles pickup & delivery
    sellerOfRecordShopId: owningShop.id,
    price: product.price,
    commissionRate: owningShop.commissionRate,
    commissionAmount,
    commissionPaidByShopId: owningShop.id,
    customerId: input.customerId,
    status: "booked",
    createdAt: new Date().toISOString(),
  });

  // Reserve one unit for the owning shop (simulated).
  product.stock = Math.max(0, product.stock - 1);
  assistedOrders.push(order);
  return order;
}

export async function fetchAssistedOrders(referringShopId: string): Promise<AssistedOrder[]> {
  await delay(120);
  return assistedOrders
    .filter((o) => o.referringShopId === referringShopId)
    .map((o) => AssistedOrderSchema.parse(o));
}

export async function fetchAssistedOrdersForOwningShop(owningShopId: string): Promise<AssistedOrder[]> {
  await delay(120);
  return assistedOrders
    .filter((o) => o.owningShopId === owningShopId)
    .map((o) => AssistedOrderSchema.parse(o));
}

/* ------------------------------------------------------------------ */
/* Auth & staff (seller app)                                          */
/* ------------------------------------------------------------------ */

let employeeSeq = STAFF.length;

export async function login(rawInput: LoginInput): Promise<Session> {
  const input = LoginInputSchema.parse(rawInput);
  await delay(350);

  const account = DEMO_ACCOUNTS.find(
    (a) => a.email.toLowerCase() === input.email.trim().toLowerCase(),
  );
  if (!account || account.password !== input.password) {
    throw new Error("Invalid email or password");
  }

  const employee = STAFF.find((e) => e.id === account.employeeId);
  if (!employee) throw new Error("Employee record not found");
  if (employee.status !== "active") {
    throw new Error("This account is not active yet. Contact your store admin.");
  }

  return SessionSchema.parse({
    token: `demo-token-${employee.id}`,
    employee: EmployeeSchema.parse(employee),
  });
}

export async function fetchStaff(shopId: string): Promise<Employee[]> {
  await delay();
  return STAFF.filter((e) => e.shopId === shopId).map((e) => EmployeeSchema.parse(e));
}

/**
 * Store admin adds an employee to THEIR store.
 * `shopId` must come from the authenticated session on the server.
 */
export async function createEmployee(
  shopId: string,
  rawInput: CreateEmployeeInput,
): Promise<Employee> {
  const input = CreateEmployeeInputSchema.parse(rawInput);
  await delay(320);

  const shop = SHOPS.find((s) => s.id === shopId);
  if (!shop) throw new Error("Shop not found");

  const duplicate = STAFF.some(
    (e) => e.shopId === shopId && e.email.toLowerCase() === input.email.toLowerCase(),
  );
  if (duplicate) throw new Error("An employee with this email already exists");

  const employee = EmployeeSchema.parse({
    id: `e${++employeeSeq}`,
    shopId,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    role: input.role,
    permissions: input.permissions,
    status: "invited",
    createdAt: new Date().toISOString(),
  });

  STAFF.push(employee);
  return employee;
}

export async function updateEmployeeStatus(
  shopId: string,
  employeeId: string,
  status: EmployeeStatus,
): Promise<Employee> {
  await delay(200);
  const employee = STAFF.find((e) => e.id === employeeId && e.shopId === shopId);
  if (!employee) throw new Error("Employee not found for this shop");
  employee.status = status;
  return EmployeeSchema.parse(employee);
}
