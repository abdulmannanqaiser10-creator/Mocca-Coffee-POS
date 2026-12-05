import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  Bell,
  Check,
  Coins,
  CreditCard,
  Gift,
  Heart,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  Store,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  REWARD_OFFERS,
  formatRs,
  formatTableLabel,
  useDigitalMenu,
} from './DigitalMenuContext';
import { displayCartName, useDigitalCartStore } from './cartStore';
import {
  BackLink,
  DigitalHeader,
  FloatingCartBar,
  QtyStepper,
  useDigitalToast,
} from './components';

const HERO =
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=80';

function lineUnitPrice(item, size, addOns) {
  const base = size ? Number(size.price) : Number(item.display_price ?? item.price);
  const extras = (addOns || []).reduce((s, a) => s + Number(a.price || 0), 0);
  return Math.round(base + extras);
}

function categoryNameFor(item, categories) {
  const cat = categories.find((c) => c.id === item.category_id);
  return cat?.name || 'Menu';
}

function normalizePkPhone(input) {
  const digits = String(input || '').replace(/\D/g, '');
  if (/^03\d{9}$/.test(digits)) return digits.slice(1);
  if (/^3\d{9}$/.test(digits)) return digits;
  if (/^923\d{9}$/.test(digits)) return digits.slice(2);
  return null;
}

function formatDisplayPhone(phone) {
  const n = normalizePkPhone(phone) || String(phone || '').replace(/\D/g, '').slice(-10);
  if (n.length === 10) return `+92 ${n.slice(0, 3)} ${n.slice(3)}`;
  return phone || '';
}

/* ===================== HOME ===================== */
export function DigitalHomePage() {
  const navigate = useNavigate();
  const toast = useDigitalToast();
  const { basePath, featured, table, apiBase, tableId, taxRate, rewardOffers } = useDigitalMenu();
  const [busy, setBusy] = useState('');

  async function notify(type, message) {
    if (busy) return;
    setBusy(type);
    try {
      await axios.post(`${apiBase}/digital-menu/service-requests`, {
        type,
        table_number: table?.table_number ?? (Number(tableId) || null),
      });
      toast.success(message);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Request failed');
    } finally {
      setTimeout(() => setBusy(''), 2500);
    }
  }

  const special = featured;
  const tableLabel = formatTableLabel(table?.table_number ?? tableId);

  return (
    <div>
      <DigitalHeader />
      <div className="mocca-page">
        <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
          <section className="relative overflow-hidden rounded-hero shadow-mocca-lg min-h-[320px] lg:min-h-[520px]">
            <img src={HERO} alt="MOCCA cafe atmosphere" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/10" />
            <div className="relative z-10 flex h-full min-h-[320px] flex-col justify-end p-5 lg:min-h-[520px] lg:p-8">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/75">Welcome to</p>
              <h1 className="mt-1 font-serif text-5xl text-white lg:text-6xl">MOCCA</h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85 lg:text-base">
                Modern cafe & restaurant — barista-crafted coffee, fresh brews, and house favorites.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  className="mocca-btn-primary mocca-focus w-full sm:w-auto"
                  onClick={() => navigate(`${basePath}/menu`)}
                >
                  Explore menu →
                </button>
                <button
                  type="button"
                  className="mocca-btn-glass mocca-focus w-full sm:w-auto"
                  onClick={() => navigate(`${basePath}/menu?focus=search`)}
                >
                  <Search size={16} /> Search items
                </button>
              </div>
            </div>
          </section>

          <div className="flex flex-col gap-4">
            {special ? (
              <button
                type="button"
                className="mocca-card mocca-focus overflow-hidden text-left"
                onClick={() => navigate(`${basePath}/product/${special.id}`)}
              >
                <img
                  src={special.image_url || HERO}
                  alt={special.name}
                  className="h-40 w-full object-cover"
                  loading="lazy"
                />
                <div className="p-4">
                  <p className="mocca-eyebrow">Our Signature</p>
                  <h2 className="mt-1 font-serif text-2xl text-mocca-ink">{special.name}</h2>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="mocca-price-pill">{formatRs(special.display_price ?? special.price)}</span>
                    <span className="text-sm font-semibold text-mocca-eyebrow">View dish →</span>
                  </div>
                </div>
              </button>
            ) : null}

            <div className="mocca-card p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="mocca-eyebrow">At Your Table</p>
                <span className="rounded-pill bg-mocca-accent px-3 py-1 text-xs font-bold text-mocca-ink">
                  {tableLabel.replace('TABLE ', 'Table ')}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  disabled={!!busy}
                  className="mocca-focus flex w-full items-center gap-3 rounded-[18px] border border-mocca-border bg-mocca-surface px-3 py-3 text-left"
                  onClick={() => notify('call_waiter', 'Waiter has been notified')}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-mocca-accent text-mocca-primary">
                    <Bell size={18} />
                  </span>
                  <span className="font-semibold">Call waiter</span>
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  className="mocca-focus flex w-full items-center gap-3 rounded-[18px] border border-mocca-border bg-mocca-surface px-3 py-3 text-left"
                  onClick={() => notify('request_bill', 'Bill has been requested')}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-mocca-accent text-mocca-primary">
                    <Receipt size={18} />
                  </span>
                  <span className="font-semibold">Request bill</span>
                </button>
              </div>
            </div>

            <div className="mocca-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Gift size={18} className="text-mocca-primary" />
                  <h3 className="font-serif text-xl">Rewards</h3>
                </div>
                <Link to={`${basePath}/rewards`} className="text-sm font-semibold text-mocca-eyebrow no-underline">
                  View all
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {(rewardOffers || REWARD_OFFERS).slice(0, 4).map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-[16px] border border-mocca-border px-3 py-2.5"
                  >
                    <span className="text-sm font-medium">{o.name || o.label}</span>
                    <span className="mocca-price-pill">
                      {o.points_required || o.points} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <FloatingCartBar taxRate={taxRate} />
    </div>
  );
}

/* ===================== MENU ===================== */
export function DigitalMenuPage() {
  const navigate = useNavigate();
  const toast = useDigitalToast();
  const [params] = useSearchParams();
  const { basePath, categories, items, taxRate } = useDigitalMenu();
  const addItem = useDigitalCartStore((s) => s.addItem);
  const searchRef = useRef(null);
  const [q, setQ] = useState('');
  const [catId, setCatId] = useState('all');
  const [justAdded, setJustAdded] = useState(null);

  useEffect(() => {
    if (params.get('focus') === 'search') {
      setTimeout(() => searchRef.current?.focus(), 80);
    }
  }, [params]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return items.filter((it) => {
      if (catId !== 'all' && it.category_id !== catId) return false;
      if (!query) return true;
      return (
        it.name.toLowerCase().includes(query) ||
        String(it.description || '')
          .toLowerCase()
          .includes(query)
      );
    });
  }, [items, q, catId]);

  const filterActive = catId !== 'all' || q.trim().length > 0;

  function quickAdd(item, e) {
    e.stopPropagation();
    const sizes = item.sizes || [];
    const size = sizes[0] || null;
    const unitPrice = size ? Number(size.price) : Number(item.display_price ?? item.price);
    addItem({ item, size, addOns: [], quantity: 1, unitPrice });
    setJustAdded({ name: item.name, at: Date.now() });
    toast.success(`${item.name} added`);
    setTimeout(() => setJustAdded((cur) => (cur && cur.name === item.name ? null : cur)), 3200);
  }

  return (
    <div>
      <DigitalHeader />
      <div className="mocca-page pb-28">
        <BackLink to={basePath}>Home</BackLink>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mocca-eyebrow">The Menu</p>
            <h1 className="mt-1 font-serif text-4xl text-mocca-ink lg:text-5xl">Crafted fresh.</h1>
            <p className="mt-2 max-w-xl text-sm text-mocca-muted">
              Search the full menu or browse by category. Every dish is prepared to order.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-pill border border-mocca-border bg-mocca-surface px-3 py-2 text-sm font-semibold">
            <UtensilsCrossed size={15} /> {items.length} dishes
          </div>
        </div>

        <div className="mocca-sticky-filters mt-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mocca-muted" size={18} />
            <input
              ref={searchRef}
              className="mocca-input pl-11"
              placeholder="Search items..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search items"
            />
          </div>
          <div className="mocca-hide-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              className={`mocca-chip ${catId === 'all' ? 'active' : ''}`}
              onClick={() => setCatId('all')}
            >
              All
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`mocca-chip ${catId === c.id ? 'active' : ''}`}
                onClick={() => setCatId(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-mocca-border/80 pt-3 text-sm">
          <span className="text-mocca-muted">{filtered.length} item{filtered.length === 1 ? '' : 's'}</span>
          {filterActive && (
            <button
              type="button"
              className="font-semibold text-mocca-eyebrow"
              onClick={() => {
                setCatId('all');
                setQ('');
              }}
            >
              Show all categories
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="mocca-card mt-6 p-10 text-center">
            <p className="font-serif text-2xl">No items found</p>
            <button
              type="button"
              className="mocca-btn-primary mocca-focus mt-5 inline-flex w-auto px-8"
              onClick={() => {
                setCatId('all');
                setQ('');
              }}
            >
              Show all categories
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 min-[340px]:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => (
              <article key={item.id} className="mocca-card overflow-hidden">
                <button
                  type="button"
                  className="mocca-focus block w-full text-left"
                  onClick={() => navigate(`${basePath}/product/${item.id}`)}
                >
                  <img
                    src={item.image_url || HERO}
                    alt={item.name}
                    className="h-44 w-full object-cover"
                    loading="lazy"
                  />
                </button>
                <div className="flex items-end justify-between gap-2 p-3.5">
                  <div className="min-w-0">
                    <h3 className="truncate font-serif text-lg leading-tight">{item.name}</h3>
                    <p className="mt-1 text-sm font-bold text-mocca-ink">
                      {formatRs(item.display_price ?? item.price)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="mocca-focus shrink-0 rounded-pill bg-mocca-primary px-3 py-2 text-xs font-bold text-white"
                    onClick={(e) => quickAdd(item, e)}
                  >
                    + ADD
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
      {justAdded && (
        <button
          type="button"
          className="mocca-floating-cart mocca-focus"
          onClick={() => navigate(`${basePath}/cart`)}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-bold">
            1
          </span>
          <span>Added to cart · View cart →</span>
        </button>
      )}
      {!justAdded && <FloatingCartBar taxRate={taxRate} />}
    </div>
  );
}

/* ===================== PRODUCT ===================== */
export function DigitalProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useDigitalToast();
  const { basePath, items, categories, addOns } = useDigitalMenu();
  const addItem = useDigitalCartStore((s) => s.addItem);
  const item = items.find((i) => String(i.id) === String(id));
  const sizes = item?.sizes || [];
  const [size, setSize] = useState(null);
  const [selectedAddOns, setSelectedAddOns] = useState([]);
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!item) return;
    setSize(sizes[0] || null);
    setSelectedAddOns([]);
    setNotes('');
    setQty(1);
  }, [item?.id]);

  if (!item) {
    return (
      <div>
        <DigitalHeader />
        <div className="mocca-page">
          <div className="mocca-card p-8 text-center">
            <p className="font-serif text-2xl">Dish not found</p>
            <button type="button" className="mocca-btn-primary mocca-focus mt-5" onClick={() => navigate(`${basePath}/menu`)}>
              Back to Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  const unit = lineUnitPrice(item, size, selectedAddOns);
  const liveTotal = unit * qty;

  function toggleAddOn(a) {
    setSelectedAddOns((prev) =>
      prev.some((x) => x.id === a.id) ? prev.filter((x) => x.id !== a.id) : [...prev, a]
    );
  }

  function submit() {
    addItem({
      item,
      size,
      addOns: selectedAddOns,
      instructions: notes,
      quantity: qty,
      unitPrice: unit,
    });
    toast.success(`${item.name} added to cart`);
    navigate(`${basePath}/menu`);
  }

  return (
    <div>
      <DigitalHeader />
      <div className="mocca-page pb-28 lg:pb-10">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="relative overflow-hidden rounded-[28px] shadow-mocca">
            <img src={item.image_url || HERO} alt={item.name} className="h-[280px] w-full object-cover lg:h-[560px]" />
            <button
              type="button"
              className="mocca-focus absolute left-3 top-3 rounded-pill border border-mocca-border bg-white/95 px-3 py-2 text-sm font-semibold shadow-mocca"
              onClick={() => navigate(`${basePath}/menu`)}
            >
              ‹ Menu
            </button>
          </div>

          <div>
            <p className="mocca-eyebrow">{categoryNameFor(item, categories)}</p>
            <h1 className="mt-1 font-serif text-4xl text-mocca-ink lg:text-5xl">{item.name}</h1>
            <p className="mt-2 text-xl font-bold">{formatRs(size?.price ?? item.display_price ?? item.price)}</p>
            {item.description ? <p className="mt-3 text-sm text-mocca-muted">{item.description}</p> : null}

            {sizes.length > 0 && (
              <div className="mt-6">
                <p className="text-sm font-semibold">Choose a size</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {sizes.map((s, idx) => {
                    const base = Number(sizes[0]?.price || 0);
                    const delta = Math.max(0, Number(s.price) - base);
                    const active = size?.id === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className={`mocca-chip ${active ? 'active' : ''}`}
                        onClick={() => setSize(s)}
                      >
                        {s.size_name}
                        {idx > 0 && delta > 0 ? ` · +${formatRs(delta)}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-6">
              <p className="text-sm font-semibold">Add-ons</p>
              <div className="mt-2 space-y-2">
                {addOns.map((a) => {
                  const checked = selectedAddOns.some((x) => x.id === a.id);
                  return (
                    <label
                      key={a.id}
                      className={`mocca-focus flex cursor-pointer items-center justify-between rounded-[16px] border px-3 py-3 ${
                        checked ? 'border-mocca-primary bg-mocca-accent/50' : 'border-mocca-border bg-mocca-surface'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#6B4423]"
                          checked={checked}
                          onChange={() => toggleAddOn(a)}
                        />
                        <span className="text-sm font-medium">{a.name}</span>
                      </span>
                      <span className="text-sm font-semibold text-mocca-muted">+{formatRs(a.price)}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="mt-6">
              <label className="text-sm font-semibold" htmlFor="special-notes">
                Special instructions (optional)
              </label>
              <textarea
                id="special-notes"
                className="mocca-input mt-2 min-h-[96px] resize-y"
                placeholder="e.g. Less sugar, extra ice..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="mt-6 flex items-center justify-between">
              <span className="text-sm font-semibold">Quantity</span>
              <QtyStepper value={qty} onChange={setQty} filledPlus />
            </div>

            <div className="mt-6 hidden lg:block">
              <button type="button" className="mocca-btn-primary mocca-focus w-full" onClick={submit}>
                Add to Cart · {formatRs(liveTotal)}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(var(--mocca-tab-h)+var(--safe-bottom))] z-40 border-t border-mocca-border bg-[#f6eee3]/95 p-3 backdrop-blur md:bottom-0 lg:hidden">
        <button type="button" className="mocca-btn-primary mocca-focus w-full" onClick={submit}>
          Add to Cart · {formatRs(liveTotal)}
        </button>
      </div>
    </div>
  );
}

/* ===================== CART ===================== */
export function DigitalCartPage() {
  const navigate = useNavigate();
  const { basePath, taxRate } = useDigitalMenu();
  const items = useDigitalCartStore((s) => s.items);
  const setQty = useDigitalCartStore((s) => s.setQty);
  const removeItem = useDigitalCartStore((s) => s.removeItem);
  const totals = useDigitalCartStore((s) => s.totals(taxRate));
  const taxPct = Math.round(Number(taxRate || 0.1) * 100);

  if (!items.length) {
    return (
      <div>
        <DigitalHeader />
        <div className="mocca-page">
          <BackLink to={`${basePath}/menu`}>Menu</BackLink>
          <div className="mocca-card mt-6 p-10 text-center">
            <ShoppingBag className="mx-auto text-mocca-muted" size={28} />
            <p className="mt-3 font-serif text-2xl">Your cart is empty</p>
            <p className="mt-2 text-sm text-mocca-muted">Add something delicious from the menu.</p>
            <button
              type="button"
              className="mocca-btn-primary mocca-focus mx-auto mt-6 w-auto px-8"
              onClick={() => navigate(`${basePath}/menu`)}
            >
              Back to Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <DigitalHeader />
      <div className="mocca-page">
        <BackLink to={`${basePath}/menu`}>Menu</BackLink>
        <p className="mocca-eyebrow mt-3">Your Selection</p>
        <h1 className="mt-1 font-serif text-4xl">Your cart</h1>
        <p className="mt-2 text-sm text-mocca-muted">
          {totals.count} item{totals.count === 1 ? '' : 's'} ready for the kitchen.
        </p>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_0.9fr]">
          <div className="space-y-3">
            {items.map((line) => (
              <div key={line.key} className="mocca-card flex gap-3 p-3">
                <img
                  src={line.image || HERO}
                  alt={line.name}
                  className="h-24 w-24 rounded-2xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-lg leading-tight">{displayCartName(line)}</h3>
                      {(line.add_ons?.length || line.instructions) && (
                        <p className="mt-1 text-xs text-mocca-muted">
                          {[...(line.add_ons || []).map((a) => a.name), line.instructions]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <p className="shrink-0 font-bold">{formatRs(line.unit_price * line.quantity)}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <QtyStepper value={line.quantity} onChange={(q) => setQty(line.key, q)} min={0} />
                    <button
                      type="button"
                      className="mocca-focus rounded-full p-2 text-[#b42318]"
                      aria-label="Remove item"
                      onClick={() => removeItem(line.key)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="mocca-card h-fit p-5 lg:sticky lg:top-24">
            <p className="mocca-eyebrow">Order Summary</p>
            <h2 className="mt-1 font-serif text-2xl">Almost there</h2>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-mocca-muted">Subtotal</span>
                <span className="font-semibold">{formatRs(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-mocca-muted">Tax ({taxPct}%)</span>
                <span className="font-semibold">{formatRs(totals.tax)}</span>
              </div>
              <div className="flex justify-between border-t border-mocca-border pt-3 text-base font-bold">
                <span>Total</span>
                <span>{formatRs(totals.total)}</span>
              </div>
            </div>
            <button
              type="button"
              className="mocca-btn-primary mocca-focus mt-5 w-full"
              onClick={() => navigate(`${basePath}/checkout`)}
            >
              Proceed to Checkout →
            </button>
            <button
              type="button"
              className="mt-3 w-full text-center text-sm font-semibold text-mocca-eyebrow"
              onClick={() => navigate(`${basePath}/menu`)}
            >
              Add more items
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}

/* ===================== CHECKOUT ===================== */
export function DigitalCheckoutPage() {
  const navigate = useNavigate();
  const toast = useDigitalToast();
  const { basePath, table, tables, tableId, taxRate, apiBase, rewardOffers } = useDigitalMenu();
  const items = useDigitalCartStore((s) => s.items);
  const clearCart = useDigitalCartStore((s) => s.clearCart);
  const offers = (rewardOffers || []).map((o) => ({
    id: o.id,
    label: o.name || o.label,
    points: Number(o.points_required || o.points || 0),
    percent: Number(o.discount_percent || o.percent || 0),
  }));

  const urlTable = String(table?.table_number ?? (Number(tableId) || ''));
  const tableOptions = (tables?.length ? tables : [{ table_number: 1 }, { table_number: 2 }, { table_number: 3 }, { table_number: 4 }]).map(
    (t) => String(t.table_number)
  );

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [diningType, setDiningType] = useState('dine-in');
  const [selectedTable, setSelectedTable] = useState(urlTable || tableOptions[0] || '1');
  const [paymentMethod, setPaymentMethod] = useState('counter');
  const [member, setMember] = useState(null);
  const [rewardId, setRewardId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (urlTable) setSelectedTable(urlTable);
  }, [urlTable]);

  useEffect(() => {
    const normalized = normalizePkPhone(phone);
    if (!normalized) {
      setMember(null);
      setRewardId('');
      return undefined;
    }
    const handle = setTimeout(() => {
      axios
        .get(`${apiBase}/digital-menu/rewards/lookup`, { params: { phone: `+92${normalized}` } })
        .then((res) => setMember(res.data.data || null))
        .catch(() => setMember(null));
    }, 400);
    return () => clearTimeout(handle);
  }, [phone, apiBase]);

  const selectedOffer = offers.find((o) => o.id === rewardId) || null;
  const points = Number(member?.reward_points || 0);
  const canUseOffer = selectedOffer && points >= selectedOffer.points;
  const discountAmount = canUseOffer
    ? Math.round(
        items.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0) * (selectedOffer.percent / 100)
      )
    : 0;
  const totals = useDigitalCartStore.getState().totals(taxRate, discountAmount);
  const taxPct = Math.round(Number(taxRate || 0.1) * 100);
  const valid =
    !!paymentMethod && (diningType === 'takeaway' || !!selectedTable) && items.length > 0;

  async function submit() {
    if (!valid || submitting) return;
    setSubmitting(true);
    try {
      const payload = {
        table_number: diningType === 'dine-in' ? Number(selectedTable) : null,
        dining_type: diningType,
        payment_method: paymentMethod,
        customer_name: name.trim() || null,
        customer_phone: normalizePkPhone(phone) ? `+92${normalizePkPhone(phone)}` : null,
        reward_redeem_points: canUseOffer ? selectedOffer.points : 0,
        reward_discount_percent: canUseOffer ? selectedOffer.percent : 0,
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
      navigate(`${basePath}/order-confirmed`, {
        state: {
          order: data.data,
          phone: payload.customer_phone,
          isMember: Boolean(member),
        },
        replace: true,
      });
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not place order. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!items.length) {
    return (
      <div>
        <DigitalHeader />
        <div className="mocca-page">
          <BackLink to={`${basePath}/cart`}>Cart</BackLink>
          <div className="mocca-card mt-6 p-10 text-center">
            <p className="font-serif text-2xl">Nothing to check out</p>
            <p className="mt-2 text-sm text-mocca-muted">Add something from the menu first.</p>
            <button
              type="button"
              className="mocca-btn-primary mocca-focus mx-auto mt-6 w-auto px-8"
              onClick={() => navigate(`${basePath}/menu`)}
            >
              Back to Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  const payments = [
    { id: 'counter', label: 'Pay at Counter', icon: Store },
    { id: 'cash', label: 'Cash', icon: Coins },
    { id: 'card', label: 'Card', icon: CreditCard },
    { id: 'digital', label: 'Digital Payment', icon: Smartphone },
  ];

  return (
    <div>
      <DigitalHeader />
      <div className="mocca-page pb-28 lg:pb-10">
        <BackLink to={`${basePath}/cart`}>Cart</BackLink>
        <p className="mocca-eyebrow mt-3">Final Step</p>
        <h1 className="mt-1 font-serif text-4xl">Checkout</h1>
        <p className="mt-2 text-sm text-mocca-muted">
          Contact details are optional. Payment is taken at the café.
        </p>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1.35fr_0.9fr]">
          <div className="space-y-4">
            <div className="mocca-card p-5">
              <h2 className="font-serif text-xl">Customer details</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-mocca-muted" htmlFor="cust-name">
                    Your name
                  </label>
                  <input
                    id="cust-name"
                    className="mocca-input mt-1"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-mocca-muted" htmlFor="cust-phone">
                    Phone number (optional)
                  </label>
                  <input
                    id="cust-phone"
                    className="mocca-input mt-1"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="03XX XXXXXXX"
                  />
                </div>
              </div>
              {member && (
                <p className="mt-3 text-sm text-mocca-eyebrow">
                  Rewards member · {Number(member.reward_points || 0)} pts available
                </p>
              )}
            </div>

            <div className="mocca-card p-5">
              <h2 className="font-serif text-xl">How are you dining?</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  className={`mocca-focus flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-[20px] border text-sm font-semibold ${
                    diningType === 'dine-in'
                      ? 'border-mocca-primary bg-mocca-primary text-white'
                      : 'border-mocca-border bg-mocca-surface'
                  }`}
                  onClick={() => setDiningType('dine-in')}
                >
                  <UtensilsCrossed size={22} /> Dine-in
                </button>
                <button
                  type="button"
                  className={`mocca-focus flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-[20px] border text-sm font-semibold ${
                    diningType === 'takeaway'
                      ? 'border-mocca-primary bg-mocca-primary text-white'
                      : 'border-mocca-border bg-mocca-surface'
                  }`}
                  onClick={() => setDiningType('takeaway')}
                >
                  <Heart size={22} /> Takeaway
                </button>
              </div>
              {diningType === 'dine-in' && (
                <div className="mt-4">
                  <label className="text-xs font-semibold text-mocca-muted" htmlFor="table-select">
                    Table
                  </label>
                  <select
                    id="table-select"
                    className="mocca-input mt-1"
                    value={selectedTable}
                    onChange={(e) => setSelectedTable(e.target.value)}
                  >
                    {tableOptions.map((t) => (
                      <option key={t} value={t}>
                        Table {String(t).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="mocca-card p-5">
              <h2 className="font-serif text-xl">Payment method</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {payments.map((p) => {
                  const Icon = p.icon;
                  const active = paymentMethod === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`mocca-focus flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-[20px] border px-3 text-xs font-semibold ${
                        active
                          ? 'border-mocca-primary bg-mocca-accent text-mocca-ink'
                          : 'border-mocca-border bg-mocca-surface'
                      }`}
                      onClick={() => setPaymentMethod(p.id)}
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                          active ? 'border-mocca-primary bg-mocca-primary' : 'border-mocca-border'
                        }`}
                      >
                        {active ? <Check size={10} className="text-white" /> : null}
                      </span>
                      <Icon size={20} />
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-mocca-muted">
                This choice is sent with the order. Payment is taken at the café and is not charged in the app.
              </p>
            </div>

            <div className="mocca-card p-5">
              <div className="flex items-center gap-2">
                <Gift size={18} className="text-mocca-primary" />
                <h2 className="font-serif text-xl">MOCCA Rewards</h2>
              </div>
              {!member ? (
                <p className="mt-2 text-sm text-mocca-muted">
                  Enter a rewards phone number above to redeem points, or join after placing your order.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  <p className="text-sm">Available points: <strong>{points}</strong></p>
                  {offers.map((o) => {
                    const enough = points >= o.points;
                    const active = rewardId === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        disabled={!enough}
                        className={`mocca-focus flex w-full items-center justify-between rounded-[16px] border px-3 py-3 text-left text-sm ${
                          active
                            ? 'border-mocca-primary bg-mocca-accent'
                            : 'border-mocca-border bg-mocca-surface'
                        } ${!enough ? 'opacity-55' : ''}`}
                        onClick={() => setRewardId(active ? '' : o.id)}
                      >
                        <span>
                          {o.label} · {o.points} pts
                        </span>
                        <span className="text-xs font-semibold text-mocca-muted">
                          {enough ? 'Tap to apply' : `Need ${o.points - points} more`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <aside className="mocca-card h-fit p-5 lg:sticky lg:top-24">
            <h2 className="font-serif text-2xl">Order summary</h2>
            <div className="mt-4 space-y-2 text-sm">
              {items.map((l) => (
                <div key={l.key} className="flex justify-between gap-3">
                  <span className="text-mocca-muted">
                    {l.quantity}× {displayCartName(l)}
                  </span>
                  <span className="font-semibold">{formatRs(l.unit_price * l.quantity)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-mocca-border pt-3">
                <span className="text-mocca-muted">Original amount</span>
                <span className="font-semibold">{formatRs(totals.subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#2f7d4b]">
                  <span>Reward discount</span>
                  <span className="font-semibold">−{formatRs(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-mocca-muted">Tax ({taxPct}%)</span>
                <span className="font-semibold">{formatRs(totals.tax)}</span>
              </div>
              <div className="flex justify-between border-t border-mocca-border pt-3 text-base font-bold">
                <span>Final payable amount</span>
                <span>{formatRs(totals.total)}</span>
              </div>
            </div>
            <button
              type="button"
              className="mocca-btn-primary mocca-focus mt-5 hidden w-full lg:inline-flex"
              disabled={!valid || submitting}
              onClick={submit}
            >
              {submitting ? 'Placing order...' : `Place Order · ${formatRs(totals.total)}`}
            </button>
          </aside>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(var(--mocca-tab-h)+var(--safe-bottom))] z-40 border-t border-mocca-border bg-[#f6eee3]/95 p-3 backdrop-blur lg:hidden">
        <button
          type="button"
          className="mocca-btn-primary mocca-focus w-full"
          disabled={!valid || submitting}
          onClick={submit}
        >
          {submitting ? 'Placing order...' : `Place Order · ${formatRs(totals.total)}`}
        </button>
      </div>
    </div>
  );
}

/* ===================== CONFIRMED ===================== */
export function DigitalOrderConfirmedPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { basePath } = useDigitalMenu();
  const clearCart = useDigitalCartStore((s) => s.clearCart);
  const order = location.state?.order;
  const phone = location.state?.phone || '';
  const isMember = Boolean(location.state?.isMember);

  useEffect(() => {
    clearCart();
  }, [clearCart]);

  const orderId = order?.order_number || '—';
  const tableLabel =
    order?.dining_type === 'takeaway'
      ? 'TAKEAWAY'
      : formatTableLabel(order?.table_number ?? 1);

  return (
    <div>
      <DigitalHeader />
      <div className="mocca-page mx-auto max-w-xl text-center">
        <h1 className="font-serif text-4xl lg:text-5xl">Order is Confirmed</h1>
        <p className="mt-2 text-sm text-mocca-muted">Your order has been sent to the MOCCA kitchen.</p>

        <div className="mocca-card mt-6 space-y-3 p-5 text-left text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-mocca-muted">Order ID</span>
            <span className="font-bold">{orderId}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-mocca-muted">Table Number</span>
            <span className="font-bold">{tableLabel}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-mocca-muted">Estimated Preparation Time</span>
            <span className="font-bold">15–25 minutes</span>
          </div>
        </div>

        <div className="mocca-card mt-4 flex gap-3 p-5 text-left">
          <Gift className="mt-0.5 shrink-0 text-mocca-primary" size={22} />
          <p className="text-sm text-mocca-muted">
            {isMember
              ? 'You earned 10 points once the kitchen accepts your order.'
              : 'Enjoyed your order? Create your rewards account and get 10 bonus points!'}
          </p>
        </div>

        {!isMember && (
          <button
            type="button"
            className="mocca-btn-primary mocca-focus mt-6 w-full"
            onClick={() =>
              navigate(`${basePath}/rewards`, { state: { phone: phone ? String(phone).replace(/^\+92/, '') : '' } })
            }
          >
            Create Account · Get 10 Points
          </button>
        )}
        <button
          type="button"
          className="mocca-btn-outline mocca-focus mt-3 w-full"
          onClick={() => {
            clearCart();
            navigate(basePath);
          }}
        >
          Back to Home Page
        </button>
      </div>
    </div>
  );
}

/* ===================== REWARDS ===================== */
export function DigitalRewardsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useDigitalToast();
  const { basePath, apiBase } = useDigitalMenu();
  const [phone, setPhone] = useState(location.state?.phone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    const normalized = normalizePkPhone(phone);
    if (!normalized) {
      setError('Enter a valid Pakistani mobile (3XXXXXXXXX)');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const { data } = await axios.post(`${apiBase}/digital-menu/rewards`, { phone: `+92${normalized}` });
      toast.success(data.message || 'Welcome to MOCCA Rewards');
      navigate(`${basePath}/rewards/me`, { state: { member: data.data }, replace: true });
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not save account');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <DigitalHeader bagOnly />
      <div className="mocca-page mx-auto max-w-xl">
        <BackLink to={basePath}>Back</BackLink>
        <p className="mocca-eyebrow mt-3">MOCCA Rewards</p>
        <h1 className="mt-1 font-serif text-4xl">Join MOCCA Rewards</h1>
        <p className="mt-3 text-sm leading-relaxed text-mocca-muted">
          Collect points on your orders and unlock drinks, desserts, and discounts. Your contact number is your
          rewards account — enter it anytime to restore your points.
        </p>

        <div className="mt-4 rounded-[18px] border border-mocca-primary/30 bg-mocca-accent/60 px-4 py-3 text-sm">
          Enjoyed your order? Get 10 bonus points when you create your account.
        </div>

        <form className="mocca-card mt-5 p-5" onSubmit={submit}>
          <h2 className="font-serif text-xl">Contact Number</h2>
          <div className="mt-3 flex gap-2">
            <div className="flex min-h-[52px] items-center rounded-input border border-mocca-border bg-mocca-surface px-3 text-sm font-semibold">
              +92 · Pakistan
            </div>
            <input
              className="mocca-input"
              placeholder="300 1234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-label="Phone number"
              autoComplete="tel"
            />
          </div>
          <p className="mt-2 text-xs text-mocca-muted">
            Pakistan (+92) is available. Returning guests: enter the same number to load your existing points.
          </p>
          {error && <p className="mt-2 text-sm text-[#9b2c2c]">{error}</p>}
          <button type="submit" className="mocca-btn-primary mocca-focus mt-5 w-full" disabled={saving}>
            {saving ? 'Saving account...' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function DigitalRewardsMePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { basePath, apiBase } = useDigitalMenu();
  const [member, setMember] = useState(location.state?.member || null);
  const [phoneInput, setPhoneInput] = useState('');

  useEffect(() => {
    if (member?.phone) {
      try {
        localStorage.setItem('mocca-rewards-phone', member.phone);
      } catch {
        /* ignore */
      }
    }
  }, [member]);

  useEffect(() => {
    if (member) return;
    let stored = '';
    try {
      stored = localStorage.getItem('mocca-rewards-phone') || '';
    } catch {
      stored = '';
    }
    if (!stored) return;
    axios
      .get(`${apiBase}/digital-menu/rewards/lookup`, { params: { phone: stored } })
      .then((res) => setMember(res.data.data))
      .catch(() => {});
  }, [member, apiBase]);

  if (!member) {
    return (
      <div>
        <DigitalHeader bagOnly />
        <div className="mocca-page mx-auto max-w-xl">
          <p className="font-serif text-3xl">My Rewards</p>
          <p className="mt-2 text-sm text-mocca-muted">Enter your number to load points.</p>
          <div className="mocca-card mt-4 p-5">
            <input
              className="mocca-input"
              placeholder="3XXXXXXXXX"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
            />
            <button
              type="button"
              className="mocca-btn-primary mocca-focus mt-4 w-full"
              onClick={async () => {
                const n = normalizePkPhone(phoneInput);
                if (!n) return;
                const { data } = await axios.get(`${apiBase}/digital-menu/rewards/lookup`, {
                  params: { phone: `+92${n}` },
                });
                if (data.data) setMember(data.data);
                else navigate(`${basePath}/rewards`, { state: { phone: n } });
              }}
            >
              Load rewards
            </button>
          </div>
        </div>
      </div>
    );
  }

  const points = Number(member.reward_points || 0);

  return (
    <div>
      <DigitalHeader bagOnly />
      <div className="mocca-page mx-auto max-w-3xl">
        <h1 className="font-serif text-4xl">My Rewards</h1>
        <p className="mt-1 text-sm text-mocca-muted">{formatDisplayPhone(member.phone)}</p>

        <div className="mocca-card mt-5 flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-mocca-accent text-mocca-primary">
              <Coins size={22} />
            </span>
            <div>
              <p className="mocca-eyebrow">Total Points</p>
              <p className="font-serif text-3xl">{points} Points</p>
              <p className="text-xs text-mocca-muted">Earn 10 points on every accepted order</p>
            </div>
          </div>
          <Link
            to={`${basePath}/rewards/history`}
            state={{ member }}
            className="text-sm font-semibold text-mocca-eyebrow no-underline"
          >
            Points History →
          </Link>
        </div>

        <h2 className="mt-8 font-serif text-2xl">Available Rewards</h2>
        <p className="mt-1 text-sm text-mocca-muted">
          Choose a reward in Customer Details at checkout — your points are deducted and the total updates instantly.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {REWARD_OFFERS.map((o) => {
            const need = Math.max(0, o.points - points);
            return (
              <div key={o.id} className="mocca-card p-5">
                <p className="mocca-eyebrow">This Reward</p>
                <h3 className="mt-1 font-serif text-2xl">{o.label}</h3>
                <p className="mt-2 text-sm font-semibold">{o.points} Points · {o.percent}% off</p>
                <p className="mt-3 text-sm text-mocca-muted">
                  {need > 0 ? `You need ${need} more points` : 'Available'}
                </p>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="mt-6 text-sm font-semibold text-mocca-eyebrow"
          onClick={() => {
            try {
              localStorage.removeItem('mocca-rewards-phone');
            } catch {
              /* ignore */
            }
            setMember(null);
            navigate(`${basePath}/rewards`);
          }}
        >
          Use a different number
        </button>
      </div>
    </div>
  );
}

export function DigitalRewardsHistoryPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { basePath, apiBase } = useDigitalMenu();
  const [member, setMember] = useState(location.state?.member || null);
  const [rows, setRows] = useState([]);

  useEffect(() => {
    let phone = member?.phone;
    if (!phone) {
      try {
        phone = localStorage.getItem('mocca-rewards-phone');
      } catch {
        phone = null;
      }
    }
    if (!phone) return;
    axios
      .get(`${apiBase}/digital-menu/rewards/history`, { params: { phone } })
      .then((res) => {
        setMember(res.data.data?.member || member);
        setRows(res.data.data?.transactions || []);
      })
      .catch(() => {});
  }, [apiBase, member?.phone]);

  const points = Number(member?.reward_points || 0);

  return (
    <div>
      <DigitalHeader bagOnly />
      <div className="mocca-page mx-auto max-w-2xl">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="mocca-btn-outline mocca-focus"
            onClick={() => navigate(`${basePath}/rewards/me`, { state: { member } })}
          >
            ← Back to My Rewards
          </button>
          <button type="button" className="mocca-btn-primary mocca-focus" onClick={() => navigate(basePath)}>
            Back to Home
          </button>
        </div>
        <h1 className="mt-5 font-serif text-4xl">Points History</h1>
        <p className="mt-1 text-sm text-mocca-muted">
          {formatDisplayPhone(member?.phone)} · {points} pts
        </p>

        <div className="mt-5 space-y-2">
          {rows.length === 0 ? (
            <div className="mocca-card p-6 text-sm text-mocca-muted">No points activity yet.</div>
          ) : (
            rows.map((r) => {
              const earned = Number(r.points) > 0 && r.transaction_type !== 'redeem';
              const when = r.created_at
                ? new Date(r.created_at).toLocaleString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';
              return (
                <div key={r.id} className="mocca-card flex items-center gap-3 p-4">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-mocca-accent text-mocca-primary">
                    <Gift size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{r.reason || r.transaction_type}</p>
                    <p className="text-xs text-mocca-muted">
                      {when} · {earned ? 'Earned' : 'Redeemed'}
                    </p>
                  </div>
                  <span className={`font-bold ${earned ? 'text-[#2f7d4b]' : 'text-[#b42318]'}`}>
                    {earned ? '+' : '−'}
                    {Math.abs(Number(r.points))} Points
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
