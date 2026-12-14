import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Employee, Permission, Product } from "@shopkid/schemas";

export interface AuthSession {
  token: string;
  employee: Employee;
}

interface AuthState {
  session: AuthSession | null;
  setSession: (session: AuthSession) => void;
  clear: () => void;
  hasPermission: (permission: Permission) => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      session: null,
      setSession: (session) => set({ session }),
      clear: () => set({ session: null }),
      hasPermission: (permission) => get().session?.employee.permissions.includes(permission) ?? false,
    }),
    { name: "shopkid-seller-auth" },
  ),
);

export interface CartLine {
  productId: string;
  name: string;
  price: number;
  /** Per-product tax rate (%) applied to this line. */
  taxPercent: number;
  size: string;
  qty: number;
  stock: number;
  shopId: string;
  /** Free-text item typed at the counter (no catalogue product). */
  custom?: boolean;
  discountType: DiscountType;
  discountValue: number;
}

export type DiscountType = "fixed" | "percentage";

interface CartState {
  shopId: string | null;
  lines: CartLine[];
  customerId: string | null;
  customerName: string | null;
  discount: number;
  discountType: DiscountType;
  setShop: (shopId: string) => void;
  addItem: (product: Product, size?: string) => void;
  addCustomItem: (name: string, price: number, qty?: number) => void;
  setQty: (productId: string, size: string, qty: number) => void;
  setLineDiscount: (
    productId: string,
    size: string,
    discountType: DiscountType,
    discountValue: number,
  ) => void;
  removeLine: (productId: string, size: string) => void;
  setCustomer: (customerId: string | null, customerName?: string | null) => void;
  setDiscount: (discount: number) => void;
  setDiscountType: (discountType: DiscountType) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>((set) => ({
  shopId: null,
  lines: [],
  customerId: null,
  customerName: null,
  discount: 0,
  discountType: "fixed",

  setShop: (shopId) =>
    set((state) =>
      state.shopId === shopId
        ? state
        : {
            shopId,
            lines: [],
            customerId: null,
            customerName: null,
            discount: 0,
            discountType: "fixed",
          },
    ),

  addItem: (product, size) =>
    set((state) => {
      const chosenSize = size ?? product.sizes[0];
      const variant = product.variants.find((v) => v.size === chosenSize);
      // Out-of-stock items are still allowed on the bill; the API records the
      // line with allowOversell and leaves stock at zero.
      const variantStock = variant?.stock ?? product.stock;
      // Sell at the variant MRP, falling back to the product MRP, then price.
      const price = variant?.mrp ?? product.mrp ?? product.price;

      const existing = state.lines.find(
        (l) => l.productId === product.id && l.size === chosenSize,
      );
      if (existing) {
        return {
          lines: state.lines.map((l) =>
            l.productId === product.id && l.size === chosenSize
              ? { ...l, qty: l.qty + 1 }
              : l,
          ),
        };
      }
      return {
        lines: [
          ...state.lines,
          {
            productId: product.id,
            name: product.name,
            price,
            taxPercent: product.taxPercent ?? 0,
            size: chosenSize,
            qty: 1,
            stock: variantStock,
            shopId: product.shopId,
            discountType: "fixed" as DiscountType,
            discountValue: 0,
          },
        ],
      };
    }),

  addCustomItem: (name, price, qty = 1) =>
    set((state) => {
      const trimmed = name.trim();
      if (!trimmed || price < 0) return state;
      const productId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      return {
        lines: [
          ...state.lines,
          {
            productId,
            name: trimmed,
            price,
            taxPercent: 0,
            size: "Custom",
            qty: Math.max(1, qty),
            stock: Math.max(1, qty),
            shopId: state.shopId ?? "",
            custom: true,
            discountType: "fixed" as DiscountType,
            discountValue: 0,
          },
        ],
      };
    }),

  setQty: (productId, size, qty) =>
    set((state) => ({
      lines: state.lines
        .map((l) =>
          l.productId === productId && l.size === size
            ? { ...l, qty: Math.max(0, qty) }
            : l,
        )
        .filter((l) => l.qty > 0),
    })),

  setLineDiscount: (productId, size, discountType, discountValue) =>
    set((state) => ({
      lines: state.lines.map((l) =>
        l.productId === productId && l.size === size
          ? { ...l, discountType, discountValue: Math.max(0, discountValue) }
          : l,
      ),
    })),

  removeLine: (productId, size) =>
    set((state) => ({
      lines: state.lines.filter((l) => !(l.productId === productId && l.size === size)),
    })),

  setCustomer: (customerId, customerName = null) =>
    set({ customerId, customerName }),
  setDiscount: (discount) => set({ discount: Math.max(0, discount) }),
  setDiscountType: (discountType) => set({ discountType }),
  clear: () =>
    set({
      lines: [],
      customerId: null,
      customerName: null,
      discount: 0,
      discountType: "fixed",
    }),
}));

export function lineDiscountAmount(line: CartLine) {
  const gross = line.price * line.qty;
  const requested =
    line.discountType === "percentage"
      ? (gross * Math.min(Math.max(0, line.discountValue), 100)) / 100
      : Math.max(0, line.discountValue);
  return Math.round(Math.min(requested, gross) * 100) / 100;
}

export function lineNetTotal(line: CartLine) {
  return Math.round((line.price * line.qty - lineDiscountAmount(line)) * 100) / 100;
}

export function cartTotals(
  lines: CartLine[],
  discountValue: number,
  discountType: DiscountType = "fixed",
  taxInclusive = true,
) {
  // Per-line discounts first, then the order-level discount on the net total.
  const gross = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const lineDiscount = lines.reduce((n, l) => n + lineDiscountAmount(l), 0);
  const subtotal = Math.max(0, gross - lineDiscount);
  const raw = Math.max(0, discountValue);
  const requested =
    discountType === "percentage" ? (subtotal * Math.min(raw, 100)) / 100 : raw;
  const cappedDiscount = Math.round(Math.min(requested, subtotal) * 100) / 100;
  const discountedSubtotal = Math.max(0, subtotal - cappedDiscount);

  // Allocate the order-level discount proportionally across lines and tax each
  // line at its own product rate. Inclusive pricing embeds tax inside the MRP,
  // so the total is the discounted subtotal (tax is extracted, not added).
  let tax = 0;
  if (subtotal > 0 && discountedSubtotal > 0) {
    const ratio = discountedSubtotal / subtotal;
    for (const line of lines) {
      const rate = Math.max(0, line.taxPercent || 0);
      if (rate <= 0) continue;
      const base = lineNetTotal(line) * ratio;
      tax += taxInclusive ? (base * rate) / (100 + rate) : (base * rate) / 100;
    }
  }
  tax = Math.round(tax * 100) / 100;
  const total = taxInclusive
    ? Math.round(discountedSubtotal * 100) / 100
    : Math.round((discountedSubtotal + tax) * 100) / 100;
  return {
    gross: Math.round(gross * 100) / 100,
    lineDiscount: Math.round(lineDiscount * 100) / 100,
    subtotal: Math.round(subtotal * 100) / 100,
    discount: cappedDiscount,
    tax,
    total,
    count: lines.reduce((n, l) => n + l.qty, 0),
  };
}

export function formatINR(n: number) {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}

export function formatINRExact(n: number) {
  const rounded = Math.round(n * 100) / 100;
  const hasPaise = Math.abs(rounded - Math.round(rounded)) > 0.004;
  return (
    "₹" +
    rounded.toLocaleString("en-IN", {
      minimumFractionDigits: hasPaise ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}
