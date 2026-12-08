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

interface CartState {
  shopId: string | null;
  lines: CartLine[];
  customerId: string | null;
  customerName: string | null;
  discount: number;
  setShop: (shopId: string) => void;
  addItem: (product: Product, size?: string) => void;
  setQty: (productId: string, size: string, qty: number) => void;
  removeLine: (productId: string, size: string) => void;
  setCustomer: (customerId: string | null, customerName?: string | null) => void;
  setDiscount: (discount: number) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>((set) => ({
  shopId: null,
  lines: [],
  customerId: null,
  customerName: null,
  discount: 0,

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
  clear: () => set({ lines: [], customerId: null, customerName: null, discount: 0 }),
}));

export function cartTotals(lines: CartLine[], discount: number) {
  const subtotal = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const cappedDiscount = Math.min(discount, subtotal);
  const tax = Math.round((subtotal - cappedDiscount) * 0.05);
  const total = subtotal - cappedDiscount + tax;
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
