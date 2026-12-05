import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { motion } from 'framer-motion';
import {
  Banknote,
  Check,
  CreditCard,
  Crown,
  Gift,
  Phone,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  Star,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import { formatMenuPKR, useDigitalMenu } from './DigitalMenuContext';
import { displayCartName, useDigitalCartStore } from './cartStore';
import { DecorLeaves, DigitalHeader, QtyStepper, useDigitalToast } from './components';

const HERO =
  'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80';

function lineUnitPrice(item, size, addOns) {
  const base = size ? Number(size.price) : Number(item.display_price ?? item.price);
  const extras = (addOns || []).reduce((s, a) => s + Number(a.price || 0), 0);
  return Math.round(base + extras);
}

export function DigitalHomePage() {
  const navigate = useNavigate();
  const toast = useDigitalToast();
  const { basePath, featured, table, apiBase, tableId } = useDigitalMenu();

  async function notify(type, message) {
    try {
      await axios.post(`${apiBase}/digital-menu/service-requests`, {
        type,
        table_number: table?.table_number ?? (Number(tableId) || null),
      });
      toast.success(message);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Request failed');
    }
  }

  const special = featured;

  return (
    <div className="pb-6">
      <DigitalHeader />
      <section className="relative mx-3 mt-1 overflow-hidden rounded-[22px] shadow-mocca-lg">
        <div className="relative min-h-[420px]">
          <img src={HERO} alt="Latte art coffee" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#f7ead8]/95 via-[#f7ead8]/72 to-transparent" />
          <DecorLeaves />
          <div className="relative z-10 flex min-h-[420px] flex-col justify-center px-5 py-8">
            <h1 className="font-serif text-[2.35rem] leading-[1.05] text-mocca-ink">
              A Moment.
              <br />
              A Mocca.
            </h1>
            <p className="mt-3 max-w-[14rem] text-sm text-mocca-muted">Coffee, thoughtfully crafted.</p>
            <div className="mt-6 flex flex-col gap-3 sm:max-w-xs">
              <button type="button" className="mocca-btn-primary mocca-focus" onClick={() => navigate(`${basePath}/menu`)}>
                Explore Menu →
              </button>
              <button
                type="button"
                className="mocca-btn-outline mocca-focus w-full bg-white/50"
                onClick={() => navigate(`${basePath}/menu?focus=search`)}
              >
                <Search size={16} /> Search Items
              </button>
            </div>
            <div className="mt-6 flex gap-2">
              <span className="h-2 w-2 rounded-full bg-mocca-primary" />
              <span className="h-2 w-2 rounded-full bg-[#d9c4ad]" />
              <span className="h-2 w-2 rounded-full bg-[#d9c4ad]" />
            </div>
          </div>
        </div>
      </section>

      <div className="relative z-10 -mt-8 px-3">
        <div className="flex items-stretch gap-2">
          {special ? (
            <button
              type="button"
              className="mocca-card mocca-focus flex min-w-0 flex-1 items-center gap-3 p-2.5 text-left"
              onClick={() => navigate(`${basePath}/product/${special.id}`)}
            >
              <img
                src={special.image_url || HERO}
                alt={special.name}
                className="h-14 w-14 rounded-2xl object-cover"
                loading="lazy"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-mocca-muted">Our Special</p>
                <p className="truncate font-semibold text-mocca-ink">{special.name}</p>
                <p className="truncate text-xs text-mocca-muted">
                  {special.description || 'Rich coffee with caramel bliss'}
                </p>
                <p className="mt-0.5 text-sm font-bold text-mocca-primary">
                  {formatMenuPKR(special.display_price ?? special.price)}
                </p>
              </div>
            </button>
          ) : (
            <div className="mocca-card flex-1 p-4 text-sm text-mocca-muted">Menu coming soon</div>
          )}
          <div className="flex w-[118px] flex-col gap-2">
            <button
              type="button"
              className="mocca-btn-outline mocca-focus flex-1 px-2 text-[11px] leading-tight"
              onClick={() => notify('call_waiter', 'Waiter has been notified')}
            >
              <Phone size={13} /> Call Waiter
            </button>
            <button
              type="button"
              className="mocca-btn-outline mocca-focus flex-1 px-2 text-[11px] leading-tight"
              onClick={() => notify('request_bill', 'Bill requested')}
            >
              <Receipt size={13} /> Request Bill
            </button>
          </div>
        </div>
      </div>
      <p className="mocca-script mt-5 text-center text-2xl">Good Coffee Good Mood</p>
      <p className="mt-1 text-center text-xs text-mocca-muted">
        {table?.name || `Table ${tableId}`} · Coffee. Thoughtfully Crafted.
      </p>
    </div>
  );
}

export function DigitalMenuPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toast = useDigitalToast();
  const { basePath, categories, items } = useDigitalMenu();
  const addItem = useDigitalCartStore((s) => s.addItem);
  const searchRef = useRef(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  useEffect(() => {
    if (params.get('focus') === 'search') searchRef.current?.focus();
  }, [params]);

  const chips = useMemo(() => ['All', ...categories.map((c) => c.name)], [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const cat = categories.find((c) => c.id === item.category_id);
      const catOk = category === 'All' || cat?.name === category;
      const searchOk = !q || item.name.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [items, categories, query, category]);

  function quickAdd(item, e) {
    e.stopPropagation();
    const sizes = item.sizes || [];
    if (sizes.length >= 2) {
      navigate(`${basePath}/product/${item.id}`);
      return;
    }
    const size = sizes[0] || null;
    addItem({
      item,
      size,
      addOns: [],
      quantity: 1,
      unitPrice: lineUnitPrice(item, size, []),
    });
    toast.success(`${item.name} added`);
  }

  return (
    <div className="pb-8">
      <DigitalHeader showSearch={false} />
      <div className="px-4 pt-1">
        <label className="mocca-card flex items-center gap-2 px-4 py-3">
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for items..."
            className="mocca-focus w-full border-0 bg-transparent text-sm outline-none placeholder:text-mocca-muted"
            aria-label="Search for items"
          />
          <Search size={18} className="text-mocca-muted" />
        </label>

        <div className="mocca-hide-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              className={`mocca-chip mocca-focus ${category === c ? 'active' : ''}`}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 min-[340px]:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              className="mocca-card mocca-focus overflow-hidden p-0 text-left"
              onClick={() => navigate(`${basePath}/product/${item.id}`)}
            >
              <div className="relative aspect-square overflow-hidden">
                <img
                  src={item.image_url || HERO}
                  alt={item.name}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={`Add ${item.name}`}
                  className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-mocca-primary text-white shadow-mocca"
                  onClick={(e) => quickAdd(item, e)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') quickAdd(item, e);
                  }}
                >
                  <Plus size={18} />
                </span>
              </div>
              <div className="px-2.5 pb-3 pt-2">
                <p className="line-clamp-2 text-[13px] font-semibold leading-tight">{item.name}</p>
                <p className="mt-1 text-xs font-bold text-mocca-primary">
                  {formatMenuPKR(item.display_price ?? item.price)}
                </p>
              </div>
            </button>
          ))}
        </div>
        {!filtered.length && (
          <div className="mocca-card mt-6 px-4 py-10 text-center text-mocca-muted">No items found</div>
        )}
      </div>
    </div>
  );
}

export function DigitalProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useDigitalToast();
  const { basePath, items, addOns: catalogAddOns } = useDigitalMenu();
  const addItem = useDigitalCartStore((s) => s.addItem);
  const item = items.find((i) => i.id === id);

  const sizes = item?.sizes || [];
  const multi = sizes.length >= 2;
  const [sizeId, setSizeId] = useState(sizes[0]?.id || '');
  const [addOnIds, setAddOnIds] = useState([]);
  const [instructions, setInstructions] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setSizeId(sizes[0]?.id || '');
    setAddOnIds([]);
    setInstructions('');
    setQty(1);
  }, [id]);

  if (!item) {
    return (
      <div>
        <DigitalHeader variant="close" onClose={() => navigate(`${basePath}/menu`)} />
        <p className="p-8 text-center text-mocca-muted">Product not found.</p>
      </div>
    );
  }

  const selectedSize = sizes.find((s) => s.id === sizeId) || sizes[0] || null;
  const selectedAddOns = catalogAddOns.filter((a) => addOnIds.includes(a.id));
  const unit = lineUnitPrice(item, selectedSize, selectedAddOns);
  const total = unit * qty;

  function confirm() {
    if (multi && !selectedSize) {
      toast.error('Please select a size');
      return;
    }
    addItem({
      item,
      size: selectedSize,
      addOns: selectedAddOns,
      instructions,
      quantity: qty,
      unitPrice: unit,
    });
    toast.success(`${item.name} added to cart`);
    navigate(`${basePath}/menu`);
  }

  return (
    <div className="pb-28">
      <DigitalHeader variant="close" onClose={() => navigate(-1)} />
      <div className="px-4 md:grid md:grid-cols-2 md:gap-5">
        <div className="overflow-hidden rounded-[22px] shadow-mocca">
          <img
            src={item.image_url || HERO}
            alt={item.name}
            className="aspect-[4/5] w-full object-cover md:min-h-[420px]"
          />
        </div>
        <div className="mt-4 md:mt-0">
          <h1 className="font-serif text-3xl text-mocca-ink">{item.name}</h1>
          <p className="mt-1 text-lg font-bold text-mocca-primary">
            {formatMenuPKR(item.display_price ?? item.price)}
          </p>

          {sizes.length > 0 && (
            <>
              <p className="mt-5 text-sm font-semibold">Select Size</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {sizes.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`mocca-chip mocca-focus ${sizeId === s.id ? 'active' : ''}`}
                    onClick={() => setSizeId(s.id)}
                  >
                    {s.size_name} · {formatMenuPKR(s.price)}
                  </button>
                ))}
              </div>
            </>
          )}

          <p className="mt-5 text-sm font-semibold">Add-Ons</p>
          <div className="mt-2 space-y-2">
            {catalogAddOns.map((a) => {
              const checked = addOnIds.includes(a.id);
              return (
                <label key={a.id} className="mocca-card flex cursor-pointer items-center justify-between px-3 py-3">
                  <span className="flex items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={checked}
                      onChange={() =>
                        setAddOnIds((prev) =>
                          checked ? prev.filter((x) => x !== a.id) : [...prev, a.id]
                        )
                      }
                    />
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-[5px] border-2 ${
                        checked ? 'border-mocca-primary bg-mocca-primary text-white' : 'border-[#cbb49a] bg-white'
                      }`}
                    >
                      {checked ? '✓' : ''}
                    </span>
                    {a.name}
                  </span>
                  <span className="text-sm font-semibold text-mocca-muted">+{formatMenuPKR(a.price)}</span>
                </label>
              );
            })}
          </div>

          <p className="mt-5 text-sm font-semibold">Special Instructions</p>
          <input
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Any special request..."
            className="mocca-card mocca-focus mt-2 w-full px-4 py-3 text-sm outline-none"
          />

          <div className="mt-5 flex items-center justify-between">
            <QtyStepper value={qty} onChange={setQty} min={1} />
            <p className="text-sm font-bold">{formatMenuPKR(total)}</p>
          </div>
        </div>
      </div>
      <div className="mocca-sticky-bottom">
        <button type="button" className="mocca-btn-primary mocca-focus" onClick={confirm}>
          <ShoppingBag size={18} /> Add to Cart · {formatMenuPKR(total)}
        </button>
      </div>
    </div>
  );
}

export function DigitalCartPage() {
  const navigate = useNavigate();
  const { basePath, taxRate } = useDigitalMenu();
  const items = useDigitalCartStore((s) => s.items);
  const setQty = useDigitalCartStore((s) => s.setQty);
  const removeItem = useDigitalCartStore((s) => s.removeItem);
  const totals = useDigitalCartStore((s) => s.totals(taxRate));
  const taxPct = Math.round(Number(taxRate) * 100);

  if (!items.length) {
    return (
      <div className="pb-8">
        <DigitalHeader />
        <div className="mx-4 mt-10 mocca-card px-5 py-12 text-center">
          <p className="font-serif text-2xl">Your cart is empty</p>
          <p className="mt-2 text-sm text-mocca-muted">Explore the menu and add something delicious.</p>
          <button type="button" className="mocca-btn-primary mocca-focus mt-6" onClick={() => navigate(`${basePath}/menu`)}>
            Explore Menu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-28">
      <DigitalHeader />
      <div className="px-4 pt-2">
        <h1 className="font-serif text-2xl">Your Cart</h1>
        <div className="mt-4 space-y-3">
          {items.map((line) => (
            <div key={line.key} className="mocca-card flex gap-3 p-3">
              <img src={line.image || HERO} alt={line.name} className="h-16 w-16 rounded-2xl object-cover" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{displayCartName(line)}</p>
                    {line.size_choice && line.size_name ? (
                      <p className="text-xs text-mocca-muted">{line.size_name}</p>
                    ) : null}
                    {line.add_ons?.length ? (
                      <p className="text-xs text-mocca-muted">{line.add_ons.map((a) => a.name).join(', ')}</p>
                    ) : null}
                    {line.instructions ? <p className="text-xs italic text-mocca-muted">{line.instructions}</p> : null}
                  </div>
                  <button type="button" className="mocca-focus p-2 text-mocca-muted" aria-label="Remove" onClick={() => removeItem(line.key)}>
                    ✕
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <p className="text-sm font-bold text-mocca-primary">{formatMenuPKR(line.unit_price)}</p>
                  <QtyStepper value={line.quantity} onChange={(q) => setQty(line.key, q)} min={0} />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 space-y-2 border-t border-mocca-border pt-4 text-sm">
          <div className="flex justify-between text-mocca-muted">
            <span>Subtotal</span>
            <span>{formatMenuPKR(totals.subtotal)}</span>
          </div>
          <div className="flex justify-between text-mocca-muted">
            <span>Tax ({taxPct}%)</span>
            <span>{formatMenuPKR(totals.tax)}</span>
          </div>
          <div className="flex justify-between text-base font-bold">
            <span>Total</span>
            <span>{formatMenuPKR(totals.total)}</span>
          </div>
        </div>
      </div>
      <div className="mocca-sticky-bottom">
        <button type="button" className="mocca-btn-primary mocca-focus" onClick={() => navigate(`${basePath}/checkout`)}>
          Proceed to Checkout →
        </button>
      </div>
    </div>
  );
}

export function DigitalCheckoutPage() {
  const navigate = useNavigate();
  const toast = useDigitalToast();
  const { basePath, table, tables, tableId, taxRate, apiBase } = useDigitalMenu();
  const items = useDigitalCartStore((s) => s.items);
  const totals = useDigitalCartStore((s) => s.totals(taxRate));
  const clearCart = useDigitalCartStore((s) => s.clearCart);

  const urlTable = String(table?.table_number ?? tableId);
  const tableChips = (tables?.length ? tables : [{ table_number: 1 }, { table_number: 2 }, { table_number: 3 }, { table_number: 4 }]).map(
    (t) => String(t.table_number)
  );

  const [diningType, setDiningType] = useState('dine-in');
  const [selectedTable, setSelectedTable] = useState(urlTable);
  const [paymentMethod, setPaymentMethod] = useState('counter');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setSelectedTable(urlTable);
  }, [urlTable]);

  async function submit() {
    const next = {};
    if (diningType === 'dine-in' && !selectedTable) next.table = 'Please select a table';
    if (!paymentMethod) next.payment = 'Please select a payment method';
    if (!items.length) next.cart = 'Cart is empty';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      const payload = {
        table_number: diningType === 'dine-in' ? Number(selectedTable) : null,
        dining_type: diningType,
        payment_method: paymentMethod,
        items: items.map((l) => ({
          menu_item_id: l.menu_item_id,
          size_id: l.size_id,
          size_name: l.size_name,
          quantity: l.quantity,
          notes: l.instructions || null,
          add_ons: l.add_ons || [],
        })),
      };
      const { data } = await axios.post(`${apiBase}/digital-menu/orders`, payload, { timeout: 30000 });
      clearCart();
      navigate(`${basePath}/order-confirmed`, { state: { order: data.data }, replace: true });
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not place order');
    } finally {
      setSubmitting(false);
    }
  }

  if (!items.length) {
    return (
      <div>
        <DigitalHeader variant="checkout" />
        <div className="mx-4 mt-10 mocca-card p-8 text-center">
          <p className="text-mocca-muted">Your cart is empty.</p>
          <button type="button" className="mocca-btn-primary mocca-focus mt-5" onClick={() => navigate(`${basePath}/menu`)}>
            Explore Menu
          </button>
        </div>
      </div>
    );
  }

  const payments = [
    { id: 'counter', label: 'Pay at Counter', icon: Store },
    { id: 'cash', label: 'Cash', icon: Banknote },
    { id: 'card', label: 'Card', icon: CreditCard },
    { id: 'digital', label: 'Digital Payment', icon: Smartphone },
  ];

  return (
    <div className="pb-28">
      <DigitalHeader variant="checkout" />
      <div className="px-4 pt-2">
        <h1 className="font-serif text-2xl">Checkout</h1>
        <div className="mocca-card mt-3 px-4 py-3 text-sm">
          <div className="flex justify-between font-bold">
            <span>Total</span>
            <span>{formatMenuPKR(totals.total)}</span>
          </div>
        </div>

        <p className="mt-5 text-sm font-semibold">Dining Choice</p>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <button
            type="button"
            className={`mocca-focus flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-card border px-3 py-4 text-sm font-semibold ${
              diningType === 'dine-in' ? 'border-mocca-primary bg-mocca-primary text-white' : 'border-mocca-border bg-mocca-tan'
            }`}
            onClick={() => setDiningType('dine-in')}
          >
            <UtensilsCrossed size={22} /> Dine-in
          </button>
          <button
            type="button"
            className={`mocca-focus flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-card border px-3 py-4 text-sm font-semibold ${
              diningType === 'takeaway' ? 'border-mocca-primary bg-mocca-primary text-white' : 'border-mocca-border bg-mocca-tan'
            }`}
            onClick={() => setDiningType('takeaway')}
          >
            <ShoppingBag size={22} /> Takeaway
          </button>
        </div>

        {diningType === 'dine-in' && (
          <>
            <p className="mt-5 text-sm font-semibold">Select Table (Dine-in)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {tableChips.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`mocca-chip mocca-focus ${selectedTable === t ? 'active' : ''}`}
                  onClick={() => setSelectedTable(t)}
                >
                  Table {t}
                </button>
              ))}
            </div>
            {errors.table && <p className="mt-2 text-sm text-[#9b2c2c]">{errors.table}</p>}
          </>
        )}

        <p className="mt-5 text-sm font-semibold">Payment Method</p>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {payments.map((p) => {
            const Icon = p.icon;
            const active = paymentMethod === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`mocca-focus flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-card border px-3 py-4 text-xs font-semibold ${
                  active ? 'border-mocca-primary bg-mocca-primary text-white' : 'border-mocca-border bg-mocca-surface'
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
        <button type="button" className="mocca-btn-primary mocca-focus" disabled={submitting} onClick={submit}>
          {submitting ? 'Placing Order…' : 'Place Order →'}
        </button>
      </div>
    </div>
  );
}

export function DigitalOrderConfirmedPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { basePath } = useDigitalMenu();
  const clearCart = useDigitalCartStore((s) => s.clearCart);
  const order = location.state?.order;
  const orderId = order?.order_number ? `#${order.order_number}` : '#MOCCA1025';
  const tableLabel =
    order?.dining_type === 'takeaway' ? 'Takeaway' : order?.table_number != null ? String(order.table_number) : '1';

  function goHome() {
    clearCart();
    navigate(basePath);
  }

  return (
    <div className="relative min-h-[100dvh] overflow-hidden px-4 pb-10 pt-8">
      <DecorLeaves />
      <div className="relative z-10 mx-auto flex max-w-sm flex-col items-center pt-10 text-center">
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="flex h-28 w-28 items-center justify-center rounded-full bg-mocca-primary shadow-mocca-lg"
        >
          <Check size={54} strokeWidth={3} className="text-white" />
        </motion.div>
        <h1 className="mt-6 font-serif text-3xl">Order Confirmed!</h1>
        <p className="mt-2 text-sm text-mocca-muted">Your order has been placed successfully.</p>
        <div className="mocca-card mt-6 w-full space-y-2 px-5 py-4 text-left text-sm">
          <div className="flex justify-between"><span className="text-mocca-muted">Order ID</span><span className="font-bold">{orderId}</span></div>
          <div className="flex justify-between"><span className="text-mocca-muted">Table No</span><span className="font-bold">{tableLabel}</span></div>
          <div className="flex justify-between"><span className="text-mocca-muted">Est. Time</span><span className="font-bold">15 – 20 min</span></div>
        </div>
        <button type="button" className="mocca-btn-primary mocca-focus mt-8" onClick={() => navigate(`${basePath}/rewards`)}>
          <Gift size={18} /> Create Account & Earn Points
        </button>
        <button type="button" className="mocca-btn-outline mocca-focus mt-3 w-full bg-white/40" onClick={goHome}>
          Back to Home →
        </button>
      </div>
    </div>
  );
}

export function DigitalRewardsPage() {
  const navigate = useNavigate();
  const toast = useDigitalToast();
  const { basePath, apiBase } = useDigitalMenu();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const digits = String(phone || '').replace(/\D/g, '');
    if (!/^3\d{9}$/.test(digits) && !/^03\d{9}$/.test(digits)) {
      setError('Enter a valid Pakistani mobile (3XXXXXXXXX)');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const normalized = digits.length === 11 ? digits.slice(1) : digits;
      await axios.post(`${apiBase}/digital-menu/rewards`, { phone: `+92${normalized}` });
      toast.success('Welcome to MOCCA Rewards!');
      navigate(basePath);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not join');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative min-h-[100dvh] overflow-hidden pb-10">
      <DecorLeaves />
      <div className="relative z-10">
        <DigitalHeader variant="close" onClose={() => navigate(-1)} />
        <div className="px-5 pt-4 text-center">
          <div className="mx-auto mb-4 h-36 w-36 overflow-hidden rounded-[28px] bg-mocca-tan shadow-mocca">
            <img
              src="https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=400&q=80"
              alt="Gift box with coffee"
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="font-serif text-3xl">MOCCA Rewards</h1>
          <p className="mt-2 text-sm text-mocca-muted">Join our rewards program and get exclusive benefits!</p>
          <form onSubmit={submit} className="mx-auto mt-6 max-w-sm text-left">
            <label className="mocca-card flex items-center gap-2 px-3 py-2.5">
              <span className="rounded-pill bg-mocca-tan px-2.5 py-2 text-sm font-semibold">🇵🇰 +92 ⌄</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter Contact Number"
                inputMode="numeric"
                className="mocca-focus w-full border-0 bg-transparent text-sm outline-none"
                aria-label="Contact number"
              />
            </label>
            {error && <p className="mt-2 text-sm text-[#9b2c2c]">{error}</p>}
            <button type="submit" className="mocca-btn-primary mocca-focus mt-4" disabled={saving}>
              {saving ? 'Joining…' : 'Join Now →'}
            </button>
          </form>
          <div className="mocca-card mx-auto mt-8 flex max-w-sm items-stretch justify-between px-2 py-4">
            <div className="flex flex-1 flex-col items-center gap-1 px-2"><Star size={20} className="text-mocca-primary" /><span className="text-[11px] font-semibold">Earn Points</span></div>
            <div className="w-px bg-mocca-border" />
            <div className="flex flex-1 flex-col items-center gap-1 px-2"><Gift size={20} className="text-mocca-primary" /><span className="text-[11px] font-semibold">Get Rewards</span></div>
            <div className="w-px bg-mocca-border" />
            <div className="flex flex-1 flex-col items-center gap-1 px-2"><Crown size={20} className="text-mocca-primary" /><span className="text-[11px] font-semibold">Exclusive Offers</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
