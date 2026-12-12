import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface StoreCartLine {
  key: string;
  productId: number;
  name: string;
  price: number;
  image?: string | null;
  size: string;
  shopId: string;
  shopName: string;
  qty: number;
}

interface StoreCartState {
  lines: StoreCartLine[];
  add: (line: Omit<StoreCartLine, "key" | "qty">, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}

const keyFor = (productId: number, size: string) => `${productId}::${size}`;

export const useStoreCart = create<StoreCartState>()(
  persist(
    (set) => ({
      lines: [],
      add: (line, qty = 1) =>
        set((state) => {
          const key = keyFor(line.productId, line.size);
          const existing = state.lines.find((item) => item.key === key);
          if (existing) {
            return {
              lines: state.lines.map((item) =>
                item.key === key ? { ...item, qty: item.qty + qty } : item,
              ),
            };
          }
          return {
            lines: [{ ...line, key, qty: Math.max(1, qty) }, ...state.lines],
          };
        }),
      setQty: (key, qty) =>
        set((state) => ({
          lines: state.lines
            .map((item) => (item.key === key ? { ...item, qty: Math.max(0, qty) } : item))
            .filter((item) => item.qty > 0),
        })),
      remove: (key) =>
        set((state) => ({ lines: state.lines.filter((item) => item.key !== key) })),
      clear: () => set({ lines: [] }),
    }),
    { name: "shopkid_storefront_cart" },
  ),
);

export function cartCount(lines: StoreCartLine[]) {
  return lines.reduce((sum, line) => sum + line.qty, 0);
}

export function groupByShop(lines: StoreCartLine[]) {
  const groups = new Map<string, { shopId: string; shopName: string; lines: StoreCartLine[] }>();
  for (const line of lines) {
    const group = groups.get(line.shopId) ?? {
      shopId: line.shopId,
      shopName: line.shopName,
      lines: [],
    };
    group.lines.push(line);
    groups.set(line.shopId, group);
  }
  return [...groups.values()];
}
