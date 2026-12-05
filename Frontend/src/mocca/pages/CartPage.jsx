import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import MoccaHeader from '../components/MoccaHeader';
import QtyStepper from '../components/QtyStepper';
import { ADD_ONS, SIZES, formatPKR } from '../data/menu';
import { useCartStore } from '../store/cartStore';

export default function CartPage() {
  const navigate = useNavigate();
  const items = useCartStore((s) => s.items);
  const setQty = useCartStore((s) => s.setQty);
  const removeItem = useCartStore((s) => s.removeItem);
  const totals = useCartStore((s) => s.totals());

  if (!items.length) {
    return (
      <div className="pb-8">
        <MoccaHeader />
        <div className="mx-4 mt-10 mocca-card px-5 py-12 text-center">
          <p className="font-serif text-2xl text-mocca-ink">Your cart is empty</p>
          <p className="mt-2 text-sm text-mocca-muted">
            Explore the menu and add something delicious.
          </p>
          <button
            type="button"
            className="mocca-btn-primary mocca-focus mt-6"
            onClick={() => navigate('/menu')}
          >
            Explore Menu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-28">
      <MoccaHeader />
      <div className="px-4 pt-2">
        <h1 className="font-serif text-2xl text-mocca-ink">Your Cart</h1>

        <div className="mt-4 space-y-3">
          {items.map((line) => {
            const size = SIZES.find((s) => s.id === line.sizeId)?.name || 'Regular';
            const addOns = ADD_ONS.filter((a) => line.addOnIds?.includes(a.id));
            return (
              <div key={line.key} className="mocca-card flex gap-3 p-3">
                <img
                  src={line.image}
                  alt={line.name}
                  className="h-16 w-16 rounded-2xl object-cover"
                  loading="lazy"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-mocca-ink">{line.name}</p>
                      <p className="text-xs text-mocca-muted">{size}</p>
                      {addOns.length > 0 && (
                        <p className="text-xs text-mocca-muted">
                          {addOns.map((a) => a.name).join(', ')}
                        </p>
                      )}
                      {line.instructions ? (
                        <p className="text-xs italic text-mocca-muted">{line.instructions}</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="mocca-focus rounded-full p-2 text-mocca-muted"
                      aria-label={`Remove ${line.name}`}
                      onClick={() => removeItem(line.key)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-sm font-bold text-mocca-primary">
                      {formatPKR(line.unitPrice)}
                    </p>
                    <QtyStepper
                      value={line.quantity}
                      onChange={(q) => setQty(line.key, q)}
                      min={0}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 space-y-2 border-t border-mocca-border pt-4 text-sm">
          <div className="flex justify-between text-mocca-muted">
            <span>Subtotal</span>
            <span>{formatPKR(totals.subtotal)}</span>
          </div>
          <div className="flex justify-between text-mocca-muted">
            <span>Tax (10%)</span>
            <span>{formatPKR(totals.tax)}</span>
          </div>
          <div className="flex justify-between text-base font-bold text-mocca-ink">
            <span>Total</span>
            <span>{formatPKR(totals.total)}</span>
          </div>
        </div>
      </div>

      <div className="mocca-sticky-bottom">
        <button
          type="button"
          className="mocca-btn-primary mocca-focus"
          onClick={() => navigate('/checkout')}
        >
          Proceed to Checkout →
        </button>
      </div>
    </div>
  );
}
