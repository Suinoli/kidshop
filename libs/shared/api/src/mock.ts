import type { Customer, Employee, Product, Shop } from "@shopkid/schemas";

export const SHOPS: Shop[] = [
  { id: "s1", name: "Little Bloom Boutique", area: "Bandra West", distanceKm: 2.1, commissionRate: 0.08 },
  { id: "s2", name: "Tinkle Tots Kids Wear", area: "Andheri East", distanceKm: 4.5, commissionRate: 0.08 },
  { id: "s3", name: "Chhota Trends", area: "Powai", distanceKm: 6.2, commissionRate: 0.08 },
  { id: "s4", name: "Mini Munchkin Store", area: "Juhu", distanceKm: 3.4, commissionRate: 0.08 },
  { id: "s5", name: "Angelic Kids Couture", area: "Dadar West", distanceKm: 5.1, commissionRate: 0.08 },
];

export const PRODUCTS: Product[] = [
  // s1
  { id: "p1", shopId: "s1", name: "Party Princess Tulle Frock", category: "birthday", price: 1299, stock: 8, sizes: ["2Y", "3Y", "4Y", "5Y"], emoji: "👗" },
  { id: "p2", shopId: "s1", name: "Rainbow Ruffle Dress", category: "girls", price: 999, stock: 4, sizes: ["3Y", "4Y", "5Y", "6Y"], emoji: "🌈" },
  { id: "p3", shopId: "s1", name: "Boys Denim Dungaree Set", category: "casual", price: 1199, stock: 3, sizes: ["2Y", "3Y", "4Y"], emoji: "👖" },
  { id: "p4", shopId: "s1", name: "Floral Cotton Frock", category: "casual", price: 799, stock: 12, sizes: ["2Y", "3Y"], emoji: "🌸" },
  { id: "p5", shopId: "s1", name: "Ethnic Lehenga Choli", category: "ethnic", price: 2499, stock: 5, sizes: ["4Y", "5Y", "6Y", "8Y"], emoji: "🪔" },
  { id: "p6", shopId: "s1", name: "Baby Onesie Bundle (3-pack)", category: "baby", price: 599, stock: 0, sizes: ["0-3M", "6-12M"], emoji: "🧸" },

  // s2
  { id: "p7", shopId: "s2", name: "Superhero Print Tee", category: "casual", price: 499, stock: 10, sizes: ["3Y", "4Y", "5Y", "6Y"], emoji: "🦸" },
  { id: "p8", shopId: "s2", name: "Dinosaur Jogger Set", category: "casual", price: 899, stock: 6, sizes: ["2Y", "3Y", "4Y"], emoji: "🦕" },
  { id: "p9", shopId: "s2", name: "Glitter Party Gown", category: "birthday", price: 2199, stock: 2, sizes: ["4Y", "5Y", "6Y", "8Y"], emoji: "✨" },
  { id: "p10", shopId: "s2", name: "Festive Kurta Pyjama", category: "festive", price: 1299, stock: 0, sizes: ["4Y", "6Y", "8Y"], emoji: "🪔" },
  { id: "p11", shopId: "s2", name: "Cloud Baby Romper", category: "baby", price: 449, stock: 9, sizes: ["0-3M", "6-12M"], emoji: "☁️" },

  // s3
  { id: "p12", shopId: "s3", name: "Striped Casual Shirt", category: "casual", price: 699, stock: 7, sizes: ["6Y", "8Y", "10Y"], emoji: "👔" },
  { id: "p13", shopId: "s3", name: "Twirl Skater Dress", category: "girls", price: 1099, stock: 5, sizes: ["3Y", "4Y", "5Y", "6Y"], emoji: "💃" },
  { id: "p14", shopId: "s3", name: "Embroidered Ethnic Gown", category: "ethnic", price: 1899, stock: 3, sizes: ["6Y", "8Y", "10Y"], emoji: "🪔" },
  { id: "p15", shopId: "s3", name: "TuTu Party Frock", category: "birthday", price: 1499, stock: 0, sizes: ["2Y", "3Y", "4Y"], emoji: "🎀" },

  // s4
  { id: "p16", shopId: "s4", name: "Birthday Prince Suit Set", category: "birthday", price: 1799, stock: 4, sizes: ["2Y", "3Y", "4Y", "5Y"], emoji: "🤵" },
  { id: "p17", shopId: "s4", name: "Ruffle Swim Dress", category: "girls", price: 899, stock: 6, sizes: ["3Y", "4Y", "5Y", "6Y"], emoji: "🏊" },
  { id: "p18", shopId: "s4", name: "Kids Denim Jacket", category: "casual", price: 1099, stock: 8, sizes: ["6Y", "8Y", "10Y"], emoji: "🧥" },

  // s5
  { id: "p19", shopId: "s5", name: "Velvet Festive Lehenga", category: "festive", price: 3499, stock: 3, sizes: ["6Y", "8Y", "10Y", "12Y"], emoji: "👑" },
  { id: "p20", shopId: "s5", name: "Silk Sherwani Set", category: "festive", price: 3999, stock: 2, sizes: ["6Y", "8Y", "10Y"], emoji: "🧥" },
  { id: "p21", shopId: "s5", name: "Designer Birthday Gown", category: "birthday", price: 2999, stock: 0, sizes: ["6Y", "8Y", "10Y"], emoji: "💎" },
];

/** Demo customers, keyed by shop — proves per-shop relationship/isolation. */
export const CUSTOMERS_BY_SHOP: Record<string, Customer[]> = {
  s1: [
    { id: "c1", shopId: "s1", name: "Ananya Kapoor", mobile: "+91 98200 11223", visits: 9, lastVisit: "2025-12-05", memberSince: "2024-06-12", totalSpend: 18450, orders: 9, preferredCategory: "Party frocks", notes: "Birthday in March · prefers pastel shades", history: [ { date: "2025-12-05", items: 2, amount: 2298 }, { date: "2025-11-21", items: 1, amount: 1299 }, { date: "2025-10-02", items: 3, amount: 3199 } ] },
    { id: "c2", shopId: "s1", name: "Vikram Shah", mobile: "+91 98330 44556", visits: 4, lastVisit: "2025-12-05", memberSince: "2025-02-18", totalSpend: 4996, orders: 4, preferredCategory: "Boys casual", notes: "Buys for two sons aged 4 and 7", history: [ { date: "2025-12-05", items: 1, amount: 1299 }, { date: "2025-09-12", items: 2, amount: 1499 }, { date: "2025-07-30", items: 1, amount: 999 } ] },
    { id: "c3", shopId: "s1", name: "Meera Joshi", mobile: "+91 99201 77889", visits: 12, lastVisit: "2025-12-04", memberSince: "2023-11-04", totalSpend: 32180, orders: 14, preferredCategory: "Ethnic wear", notes: "VIP · festive bulk buyer", history: [ { date: "2025-12-04", items: 3, amount: 3199 }, { date: "2025-10-18", items: 2, amount: 5499 }, { date: "2025-09-01", items: 1, amount: 2199 } ] },
    { id: "c4", shopId: "s1", name: "Karan Patel", mobile: "+91 98111 22334", visits: 2, lastVisit: "2025-12-04", memberSince: "2025-08-15", totalSpend: 1798, orders: 2, preferredCategory: "Baby clothing", notes: "New parent · interested in gift packs", history: [ { date: "2025-12-04", items: 1, amount: 999 }, { date: "2025-08-15", items: 1, amount: 799 } ] },
    { id: "c5", shopId: "s1", name: "Sana Rizvi", mobile: "+91 97690 55667", visits: 6, lastVisit: "2025-12-03", memberSince: "2024-03-22", totalSpend: 11250, orders: 7, preferredCategory: "Festive wear", notes: "Prefers home delivery", history: [ { date: "2025-12-03", items: 2, amount: 1798 }, { date: "2025-11-11", items: 1, amount: 2599 }, { date: "2025-08-20", items: 1, amount: 1299 } ] },
    { id: "c6", shopId: "s1", name: "Deepak Lal", mobile: "+91 99870 99112", visits: 1, lastVisit: "2025-12-02", memberSince: "2025-12-02", totalSpend: 2499, orders: 1, preferredCategory: "Birthday", notes: "First purchase · came from Instagram ad", history: [ { date: "2025-12-02", items: 1, amount: 2499 } ] },
    { id: "c7", shopId: "s1", name: "Farah Khan", mobile: "+91 98209 33445", visits: 5, lastVisit: "2025-11-28", memberSince: "2025-01-09", totalSpend: 8795, orders: 5, preferredCategory: "Girls casual", notes: "Sensitive to synthetic fabrics", history: [ { date: "2025-11-28", items: 2, amount: 1899 }, { date: "2025-11-09", items: 1, amount: 999 }, { date: "2025-06-22", items: 2, amount: 1597 } ] },
    { id: "c8", shopId: "s1", name: "Neha Sethi", mobile: "+91 98670 66778", visits: 3, lastVisit: "2025-11-22", memberSince: "2025-04-19", totalSpend: 5297, orders: 3, preferredCategory: "Accessories", notes: "Loyalty tier: Silver", history: [ { date: "2025-11-22", items: 2, amount: 1999 }, { date: "2025-10-05", items: 1, amount: 1299 }, { date: "2025-05-19", items: 3, amount: 1999 } ] },
  ],
  s2: [
    { id: "c20", shopId: "s2", name: "Rohit Menon", mobile: "+91 90000 22110", visits: 5, lastVisit: "2025-12-01", memberSince: "2024-08-01", totalSpend: 6450, orders: 5, preferredCategory: "Boys casual", notes: "Weekend shopper", history: [ { date: "2025-12-01", items: 2, amount: 1398 }, { date: "2025-09-14", items: 1, amount: 899 } ] },
    { id: "c21", shopId: "s2", name: "Ayesha Khan", mobile: "+91 90000 22111", visits: 3, lastVisit: "2025-11-25", memberSince: "2025-05-10", totalSpend: 3497, orders: 3, preferredCategory: "Baby clothing", notes: "Twins · prefers gift wrap", history: [ { date: "2025-11-25", items: 2, amount: 1998 }, { date: "2025-07-02", items: 1, amount: 499 } ] },
  ],
};

/** Store employees. Each employee belongs to exactly one shop. */
export const STAFF: Employee[] = [
  { id: "e1", shopId: "s1", name: "Priya Sharma", email: "admin@s1.shopkid.test", phone: "+91 90000 11111", role: "store_admin", permissions: ["pos.billing", "orders.manage", "inventory.manage", "products.manage", "reports.view", "staff.manage", "settings.manage"], status: "active", createdAt: "2024-01-10T09:00:00.000Z" },
  { id: "e2", shopId: "s1", name: "Rohit Verma", email: "cashier@s1.shopkid.test", phone: "+91 90000 11112", role: "cashier", permissions: ["pos.billing"], status: "active", createdAt: "2024-03-02T11:30:00.000Z" },
  { id: "e3", shopId: "s1", name: "Neha Iyer", email: "manager@s1.shopkid.test", phone: "+91 90000 11113", role: "manager", permissions: ["pos.billing", "orders.manage", "inventory.manage", "products.manage", "reports.view"], status: "active", createdAt: "2024-05-19T08:15:00.000Z" },
  { id: "e4", shopId: "s1", name: "Sahil Khan", email: "stock@s1.shopkid.test", phone: "+91 90000 11114", role: "inventory", permissions: ["inventory.manage", "products.manage"], status: "invited", createdAt: "2025-11-28T10:00:00.000Z" },
  { id: "e5", shopId: "s2", name: "Amit Verma", email: "admin@s2.shopkid.test", phone: "+91 90000 22221", role: "store_admin", permissions: ["pos.billing", "orders.manage", "inventory.manage", "products.manage", "reports.view", "staff.manage", "settings.manage"], status: "active", createdAt: "2024-02-01T09:00:00.000Z" },
  { id: "e6", shopId: "s2", name: "Pooja Nair", email: "cashier@s2.shopkid.test", phone: "+91 90000 22222", role: "cashier", permissions: ["pos.billing"], status: "active", createdAt: "2024-06-11T12:00:00.000Z" },
];

/** Demo credentials (plain text — demo only; never do this in production). */
export const DEMO_ACCOUNTS: { email: string; password: string; employeeId: string }[] = [
  { email: "admin@s1.shopkid.test", password: "demo1234", employeeId: "e1" },
  { email: "cashier@s1.shopkid.test", password: "demo1234", employeeId: "e2" },
  { email: "manager@s1.shopkid.test", password: "demo1234", employeeId: "e3" },
  { email: "admin@s2.shopkid.test", password: "demo1234", employeeId: "e5" },
];
