import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  addStoreCartItem,
  clearStoreCart,
  createStoreCart,
  fetchStoreCart,
  removeStoreCartItem,
  updateStoreCartItem,
  type StoreCart,
  type StoreCartLine,
} from "@shopkid/api";

export type { StoreCartLine };

interface StoreCartState {
  cartId: string | null;
  lines: StoreCartLine[];
  subtotal: number;
  busy: boolean;
  hydrate: () => Promise<void>;
  add: (input: { productId: number; size: string; qty?: number }) => Promise<void>;
  setQty: (itemId: number, qty: number) => Promise<void>;
  remove: (itemId: number) => Promise<void>;
  clearCart: () => Promise<void>;
}

function flatten(cart: StoreCart): StoreCartLine[] {
  return cart.groups.flatMap((group) => group.lines);
}

async function ensureCartId(
  get: () => StoreCartState,
  set: (partial: Partial<StoreCartState>) => void,
): Promise<string> {
  const current = get().cartId;
  if (current) return current;
  const cart = await createStoreCart();
  set({ cartId: cart.id, lines: flatten(cart), subtotal: cart.subtotal });
  return cart.id;
}

export const useStoreCart = create<StoreCartState>()(
  persist(
    (set, get) => ({
      cartId: null,
      lines: [],
      subtotal: 0,
      busy: false,

      hydrate: async () => {
        const cartId = get().cartId;
        if (!cartId) return;
        try {
          const cart = await fetchStoreCart(cartId);
          set({ lines: flatten(cart), subtotal: cart.subtotal });
        } catch {
          set({ cartId: null, lines: [], subtotal: 0 });
        }
      },

      add: async (input) => {
        set({ busy: true });
        try {
          const cartId = await ensureCartId(get, set);
          const cart = await addStoreCartItem(cartId, input);
          set({ lines: flatten(cart), subtotal: cart.subtotal });
        } finally {
          set({ busy: false });
        }
      },

      setQty: async (itemId, qty) => {
        const cartId = get().cartId;
        if (!cartId) return;
        set({ busy: true });
        try {
          const cart = await updateStoreCartItem(cartId, itemId, Math.max(0, qty));
          set({ lines: flatten(cart), subtotal: cart.subtotal });
        } finally {
          set({ busy: false });
        }
      },

      remove: async (itemId) => {
        const cartId = get().cartId;
        if (!cartId) return;
        set({ busy: true });
        try {
          const cart = await removeStoreCartItem(cartId, itemId);
          set({ lines: flatten(cart), subtotal: cart.subtotal });
        } finally {
          set({ busy: false });
        }
      },

      clearCart: async () => {
        const cartId = get().cartId;
        if (!cartId) {
          set({ lines: [], subtotal: 0 });
          return;
        }
        const cart = await clearStoreCart(cartId);
        set({ lines: flatten(cart), subtotal: cart.subtotal });
      },
    }),
    {
      name: "shopkid_storefront_cart_v2",
      partialize: (state) => ({ cartId: state.cartId }),
    },
  ),
);

export function cartCount(lines: StoreCartLine[]) {
  return lines.reduce((sum, line) => sum + line.qty, 0);
}

export function groupByShop(lines: StoreCartLine[]) {
  const groups = new Map<
    string,
    { shopId: string; shopName: string; lines: StoreCartLine[] }
  >();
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
