import { create } from 'zustand';
import { persist } from 'zustand/middleware';

function lineKey({ itemId, sizeId, addOnIds, instructions }) {
  const addons = [...(addOnIds || [])].sort().join(',');
  return `${itemId}::${sizeId || 'base'}::${addons}::${(instructions || '').trim()}`;
}

export const useDigitalCartStore = create(
  persist(
    (set, get) => ({
      items: [],
      bump: 0,
      tableScope: null,

      ensureScope: (tableId) => {
        const scope = String(tableId || '1');
        if (get().tableScope !== scope) {
          set({ tableScope: scope, items: [], bump: 0 });
        }
      },

      addItem: ({ item, size = null, addOns = [], instructions = '', quantity = 1, unitPrice }) => {
        const key = lineKey({
          itemId: item.id,
          sizeId: size?.id,
          addOnIds: addOns.map((a) => a.id),
          instructions,
        });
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
                menu_item_id: item.id,
                name: item.name,
                image: item.image_url || item.image,
                size_id: size?.id || null,
                size_name: size?.size_name || size?.name || null,
                add_ons: addOns,
                instructions: (instructions || '').trim(),
                unit_price: Number(unitPrice),
                quantity,
                size_choice: Array.isArray(item.sizes) && item.sizes.length >= 2,
              },
            ];
          }
          return { items, bump: state.bump + 1 };
        });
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

      removeItem: (key) => set((state) => ({ items: state.items.filter((l) => l.key !== key) })),

      clearCart: () => set({ items: [] }),

      totals: (taxRate = 0.1, discountAmount = 0) => {
        const items = get().items;
        const subtotal = items.reduce((sum, l) => sum + Number(l.unit_price) * l.quantity, 0);
        const discount = Math.min(Math.max(0, Number(discountAmount) || 0), subtotal);
        const taxable = Math.max(0, subtotal - discount);
        const tax = Math.round(taxable * Number(taxRate || 0));
        const total = taxable + tax;
        const count = items.reduce((sum, l) => sum + l.quantity, 0);
        return { subtotal, discount, tax, total, count };
      },
    }),
    {
      name: 'mocca-table-digital-cart-v1',
      partialize: (state) => ({ items: state.items, tableScope: state.tableScope }),
    }
  )
);

export function displayCartName(line) {
  if (line.size_choice && line.size_name) return `${line.name} (${line.size_name})`;
  return line.name;
}
