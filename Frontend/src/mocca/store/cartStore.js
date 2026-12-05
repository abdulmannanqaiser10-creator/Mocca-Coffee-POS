import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { lineUnitPrice, TAX_RATE } from '../data/menu';

function lineKey({ itemId, sizeId, addOnIds, instructions }) {
  const addons = [...(addOnIds || [])].sort().join(',');
  return `${itemId}::${sizeId || 'regular'}::${addons}::${(instructions || '').trim()}`;
}

export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],
      bump: 0,

      addItem: ({ item, sizeId = 'regular', addOnIds = [], instructions = '', quantity = 1 }) => {
        const key = lineKey({ itemId: item.id, sizeId, addOnIds, instructions });
        const unitPrice = lineUnitPrice({ item, sizeId, addOnIds });
        set((state) => {
          const existing = state.items.find((l) => l.key === key);
          let items;
          if (existing) {
            items = state.items.map((l) =>
              l.key === key ? { ...l, quantity: l.quantity + quantity } : l
            );
          } else {
            items = [
              ...state.items,
              {
                key,
                itemId: item.id,
                name: item.name,
                image: item.image,
                sizeId,
                addOnIds: [...addOnIds],
                instructions: (instructions || '').trim(),
                unitPrice,
                quantity,
              },
            ];
          }
          return { items, bump: state.bump + 1 };
        });
      },

      updateQty: (key, delta) => {
        set((state) => ({
          items: state.items
            .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
            .filter((l) => l.quantity > 0),
        }));
      },

      setQty: (key, quantity) => {
        const q = Math.max(0, Number(quantity) || 0);
        set((state) => ({
          items:
            q <= 0
              ? state.items.filter((l) => l.key !== key)
              : state.items.map((l) => (l.key === key ? { ...l, quantity: q } : l)),
        }));
      },

      removeItem: (key) => {
        set((state) => ({ items: state.items.filter((l) => l.key !== key) }));
      },

      clearCart: () => set({ items: [] }),

      totals: () => {
        const items = get().items;
        const subtotal = items.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
        const tax = Math.round(subtotal * TAX_RATE);
        const total = subtotal + tax;
        const count = items.reduce((sum, l) => sum + l.quantity, 0);
        return { subtotal, tax, total, count };
      },
    }),
    {
      name: 'mocca-digital-cart-v1',
      partialize: (state) => ({ items: state.items }),
    }
  )
);
