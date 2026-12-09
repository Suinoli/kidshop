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
  size: string;
  qty: number;
  stock: number;
  shopId: string;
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
  setQty: (productId: string, size: string, qty: number) => void;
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
      const variantStock =
        product.variants.find((v) => v.size === chosenSize)?.stock ?? product.stock;
      if (variantStock <= 0) return state;

      const totalForVariant = state.lines
        .filter((l) => l.productId === product.id && l.size === chosenSize)
        .reduce((n, l) => n + l.qty, 0);
      if (totalForVariant >= variantStock) return state;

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
            price: product.price,
            size: chosenSize,
            qty: 1,
            stock: variantStock,
            shopId: product.shopId,
          },
        ],
      };
    }),

  setQty: (productId, size, qty) =>
    set((state) => ({
      lines: state.lines
        .map((l) =>
          l.productId === productId && l.size === size
            ? { ...l, qty: Math.max(0, Math.min(qty, l.stock)) }
            : l,
        )
        .filter((l) => l.qty > 0),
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

export function cartTotals(
  lines: CartLine[],
  discountValue: number,
  discountType: DiscountType = "fixed",
) {
  const subtotal = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const raw = Math.max(0, discountValue);
  const requested =
    discountType === "percentage" ? (subtotal * Math.min(raw, 100)) / 100 : raw;
  const cappedDiscount = Math.round(Math.min(requested, subtotal) * 100) / 100;
  const tax = Math.round((subtotal - cappedDiscount) * 0.05 * 100) / 100;
  const total = Math.round((subtotal - cappedDiscount + tax) * 100) / 100;
  return {
    subtotal,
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
