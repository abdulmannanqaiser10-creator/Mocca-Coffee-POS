import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Banknote,
  CreditCard,
  Smartphone,
  Store,
  UtensilsCrossed,
  ShoppingBag,
} from 'lucide-react';
import MoccaHeader from '../components/MoccaHeader';
import { formatPKR } from '../data/menu';
import { useCartStore } from '../store/cartStore';
import { placeOrder } from '../services/dataService';
import { useMoccaToast } from '../components/MoccaToast';

const TABLES = ['1', '2', '3', '4'];
const PAYMENTS = [
  { id: 'counter', label: 'Pay at Counter', icon: Store },
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'digital', label: 'Digital Payment', icon: Smartphone },
];

export default function CheckoutPage() {
  const navigate = useNavigate();
  const toast = useMoccaToast();
  const items = useCartStore((s) => s.items);
  const totals = useCartStore((s) => s.totals());
  const clearCart = useCartStore((s) => s.clearCart);

  const [diningType, setDiningType] = useState('dine-in');
  const [table, setTable] = useState('1');
  const [paymentMethod, setPaymentMethod] = useState('counter');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(true);

  const canCheckout = items.length > 0;

  const summaryLabel = useMemo(
    () => `${items.length} item${items.length === 1 ? '' : 's'} · ${formatPKR(totals.total)}`,
    [items.length, totals.total]
  );

  async function submit() {
    const nextErrors = {};
    if (diningType === 'dine-in' && !table) nextErrors.table = 'Please select a table';
    if (!paymentMethod) nextErrors.payment = 'Please select a payment method';
    if (!items.length) nextErrors.cart = 'Cart is empty';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSubmitting(true);
    try {
      const order = await placeOrder({
        items,
        subtotal: totals.subtotal,
        tax: totals.tax,
        total: totals.total,
        diningType,
        table: diningType === 'dine-in' ? table : null,
        paymentMethod,
      });
      // Keep cart until confirmed screen decides; clear after confirm navigation via state
      navigate('/order-confirmed', { state: { order }, replace: true });
      clearCart();
    } catch (err) {
      toast.error(err.message || 'Could not place order');
    } finally {
      setSubmitting(false);
    }
  }

  if (!canCheckout) {
    return (
      <div>
        <MoccaHeader variant="checkout" />
        <div className="mx-4 mt-10 mocca-card p-8 text-center">
          <p className="text-mocca-muted">Your cart is empty.</p>
          <button
            type="button"
            className="mocca-btn-primary mocca-focus mt-5"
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
      <MoccaHeader variant="checkout" />

      <div className="px-4 pt-2">
        <h1 className="font-serif text-2xl text-mocca-ink">Checkout</h1>

        <button
          type="button"
          className="mocca-card mocca-focus mt-3 flex w-full items-center justify-between px-4 py-3 text-left text-sm"
          onClick={() => setSummaryOpen((v) => !v)}
        >
          <span className="font-semibold text-mocca-ink">Order summary</span>
          <span className="text-mocca-muted">{summaryLabel}</span>
        </button>
        {summaryOpen && (
          <div className="mocca-card mt-2 space-y-2 px-4 py-3 text-sm text-mocca-muted">
            {items.map((l) => (
              <div key={l.key} className="flex justify-between gap-3">
                <span>
                  {l.quantity}× {l.name}
                </span>
                <span>{formatPKR(l.unitPrice * l.quantity)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-mocca-border pt-2 font-bold text-mocca-ink">
              <span>Total</span>
              <span>{formatPKR(totals.total)}</span>
            </div>
          </div>
        )}

        <p className="mt-5 text-sm font-semibold text-mocca-ink">Dining Choice</p>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <button
            type="button"
            className={`mocca-focus flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-card border px-3 py-4 text-sm font-semibold ${
              diningType === 'dine-in'
                ? 'border-mocca-primary bg-mocca-primary text-white shadow-mocca'
                : 'border-mocca-border bg-mocca-tan text-mocca-ink'
            }`}
            onClick={() => setDiningType('dine-in')}
          >
            <UtensilsCrossed size={22} />
            Dine-in
          </button>
          <button
            type="button"
            className={`mocca-focus flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-card border px-3 py-4 text-sm font-semibold ${
              diningType === 'takeaway'
                ? 'border-mocca-primary bg-mocca-primary text-white shadow-mocca'
                : 'border-mocca-border bg-mocca-tan text-mocca-ink'
            }`}
            onClick={() => setDiningType('takeaway')}
          >
            <ShoppingBag size={22} />
            Takeaway
          </button>
        </div>

        {diningType === 'dine-in' && (
          <>
            <p className="mt-5 text-sm font-semibold text-mocca-ink">Select Table (Dine-in)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {TABLES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`mocca-chip mocca-focus ${table === t ? 'active' : ''}`}
                  onClick={() => setTable(t)}
                >
                  Table {t}
                </button>
              ))}
            </div>
            {errors.table && <p className="mt-2 text-sm text-[#9b2c2c]">{errors.table}</p>}
          </>
        )}

        <p className="mt-5 text-sm font-semibold text-mocca-ink">Payment Method</p>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {PAYMENTS.map((p) => {
            const Icon = p.icon;
            const active = paymentMethod === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`mocca-focus flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-card border px-3 py-4 text-center text-xs font-semibold ${
                  active
                    ? 'border-mocca-primary bg-mocca-primary text-white shadow-mocca'
                    : 'border-mocca-border bg-mocca-surface text-mocca-ink'
                }`}
                onClick={() => setPaymentMethod(p.id)}
              >
                <Icon size={22} />
                {p.label}
              </button>
            );
          })}
        </div>
        {errors.payment && <p className="mt-2 text-sm text-[#9b2c2c]">{errors.payment}</p>}
      </div>

      <div className="mocca-sticky-bottom">
        <button
          type="button"
          className="mocca-btn-primary mocca-focus"
          disabled={submitting}
          onClick={submit}
        >
          {submitting ? 'Placing Order…' : 'Place Order →'}
        </button>
      </div>
    </div>
  );
}
