import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Employee, Permission, Product, TagDiscount } from "@shopkid/schemas";

export interface AuthSession {
  token: string;
  employee: Employee;
}

interface AuthState {
  session: AuthSession | null;
  /** True when the POS screen is locked and needs the passcode to unlock. */
  locked: boolean;
  setSession: (session: AuthSession) => void;
  clear: () => void;
  lock: () => void;
  unlock: () => void;
  hasPermission: (permission: Permission) => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      session: null,
      locked: false,
      setSession: (session) => set({ session, locked: false }),
      clear: () => set({ session: null, locked: false }),
      lock: () => set({ locked: true }),
      unlock: () => set({ locked: false }),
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
  /** Product tag names (drive auto-applied tag offer discounts). */
  tags: string[];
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
  setLinePrice: (productId: string, size: string, price: number) => void;
  setLineTaxPercent: (
    productId: string,
    size: string,
    taxPercent: number,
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
  discountType: "percentage",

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
            discountType: "percentage",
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
            tags: product.tags ?? [],
            stock: variantStock,
            shopId: product.shopId,
            discountType: "percentage" as DiscountType,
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
            tags: [],
            qty: Math.max(1, qty),
            stock: Math.max(1, qty),
            shopId: state.shopId ?? "",
            custom: true,
            discountType: "percentage" as DiscountType,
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

  setLinePrice: (productId, size, price) =>
    set((state) => ({
      lines: state.lines.map((l) =>
        l.productId === productId && l.size === size
          ? { ...l, price: Math.max(0, price) }
          : l,
      ),
    })),

  setLineTaxPercent: (productId, size, taxPercent) =>
    set((state) => ({
      lines: state.lines.map((l) =>
        l.productId === productId && l.size === size
          ? { ...l, taxPercent: Math.min(100, Math.max(0, taxPercent)) }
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
      discountType: "percentage",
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

export interface AppliedTagOffer {
  tagName: string;
  ruleType: "bogo" | "tiered";
  qty: number;
  percent?: number;
  minQty?: number;
  freeQty?: number;
  discount: number;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

/**
 * Compute auto-applied tag discounts for a set of cart lines.
 * Mirrors the backend `compute_tag_discounts` implementation.
 */
export function computeTagDiscounts(
  lines: CartLine[],
  rules: TagDiscount[],
): { total: number; offers: AppliedTagOffer[] } {
  let total = 0;
  const offers: AppliedTagOffer[] = [];
  for (const rule of rules) {
    if ((rule.status ?? "active") !== "active") continue;
    const needle = (rule.tagName ?? "").trim().toLowerCase();
    if (!needle) continue;
    const eligible = lines.filter(
      (line) =>
        !line.custom &&
        (line.tags ?? []).some((tag) => tag.trim().toLowerCase() === needle),
    );
    if (!eligible.length) continue;
    const qty = eligible.reduce((n, line) => n + Math.max(line.qty, 0), 0);
    if (qty <= 0) continue;

    let discount = 0;
    const offer: AppliedTagOffer = {
      tagName: rule.tagName,
      ruleType: rule.ruleType,
      qty,
      discount: 0,
    };

    if (rule.ruleType === "bogo") {
      const freeQty = Math.floor(qty / 2);
      if (freeQty <= 0) continue;
      const prices: number[] = [];
      for (const line of eligible) {
        for (let i = 0; i < line.qty; i += 1) prices.push(line.price);
      }
      prices.sort((a, b) => a - b);
      discount = round2(prices.slice(0, freeQty).reduce((n, p) => n + p, 0));
      offer.freeQty = freeQty;
    } else {
      const tiers = (rule.tiers ?? []).filter(
        (tier) => tier.minQty >= 1 && tier.percent > 0,
      );
      const applicable = tiers.filter((tier) => tier.minQty <= qty);
      if (!applicable.length) continue;
      const best = applicable.reduce((a, b) =>
        b.minQty > a.minQty || (b.minQty === a.minQty && b.percent > a.percent)
          ? b
          : a,
      );
      const gross = eligible.reduce((n, line) => n + line.price * line.qty, 0);
      discount = round2((gross * Math.min(best.percent, 100)) / 100);
      offer.percent = best.percent;
      offer.minQty = best.minQty;
    }

    if (discount <= 0) continue;
    offer.discount = discount;
    offers.push(offer);
    total += discount;
  }
  return { total: round2(total), offers };
}

export function cartTotals(
  lines: CartLine[],
  discountValue: number,
  discountType: DiscountType = "percentage",
  taxInclusive = true,
  tagDiscount = 0,
) {
  // Per-line discounts, then auto tag offers, then the order-level discount.
  const gross = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const lineDiscount = lines.reduce((n, l) => n + lineDiscountAmount(l), 0);
  const subtotal = Math.max(0, gross - lineDiscount);
  const appliedTag = round2(Math.min(Math.max(0, tagDiscount), subtotal));
  const afterTag = Math.max(0, subtotal - appliedTag);
  const raw = Math.max(0, discountValue);
  const requested =
    discountType === "percentage" ? (afterTag * Math.min(raw, 100)) / 100 : raw;
  const cappedDiscount = round2(Math.min(requested, afterTag));
  const discountedSubtotal = Math.max(0, afterTag - cappedDiscount);

  // Allocate the discounts proportionally across lines and tax each line at
  // its own product rate. Inclusive pricing embeds tax inside the MRP, so the
  // total is the discounted subtotal (tax is extracted, not added).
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
  tax = round2(tax);
  const total = taxInclusive
    ? round2(discountedSubtotal)
    : round2(discountedSubtotal + tax);
  return {
    gross: round2(gross),
    lineDiscount: round2(lineDiscount),
    subtotal: round2(subtotal),
    tagDiscount: appliedTag,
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
