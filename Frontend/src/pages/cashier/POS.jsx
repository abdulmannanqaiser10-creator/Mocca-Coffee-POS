import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  Minus,
  Plus,
  Trash2,
  LogOut,
  History,
  DoorOpen,
  DoorClosed,
  ShoppingBag,
  CreditCard,
  Settings,
  Printer,
  X,
  Gift,
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import OrderDocuments from '../../components/OrderDocuments';
import SizeSelectModal from '../../components/SizeSelectModal';
import PosPrinterSettings from '../../components/PosPrinterSettings';
import BrandLogo from '../../components/BrandLogo';
import MenuImage from '../../components/MenuImage';
import Loading from '../../components/Loading';
import Modal from '../../components/Modal';
import DigitalOrderPopups from '../../components/DigitalOrderPopups';
import { formatPKR, moneyParts, roundMoney, CURRENCY_SYMBOL } from '../../utils/currency';

const PAYMENT_METHODS = ['cash', 'card', 'other'];
const FALLBACK_REDEEM_POINTS = 10;
const FALLBACK_REDEEM_PERCENT = 5;

function lineKey(menuItemId, sizeId) {
  return `${menuItemId}::${sizeId || 'base'}`;
}

function normalizePhone(value) {
  return String(value || '').replace(/[^\d+]/g, '').trim();
}

export default function POS() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const docsRef = useRef(null);
  const checkoutLock = useRef(false);
  const phoneLookupTimer = useRef(null);
  const bootstrapped = useRef(false);

  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [settings, setSettings] = useState({});
  const [printConfig, setPrintConfig] = useState(null);
  const [shift, setShift] = useState(null);
  const [shiftChecked, setShiftChecked] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amountPaid, setAmountPaid] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [rewardBalance, setRewardBalance] = useState(null);
  const [rewardLoading, setRewardLoading] = useState(false);
  const [redeemRewards, setRedeemRewards] = useState(false);
  const [rewardOffers, setRewardOffers] = useState([]);
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastOrder, setLastOrder] = useState(null);
  const [sizeItem, setSizeItem] = useState(null);
  const [openDigitalOrders, setOpenDigitalOrders] = useState([]);
  const [activeDigitalOrderId, setActiveDigitalOrderId] = useState(null);
  const [activeDigitalMeta, setActiveDigitalMeta] = useState(null);

  const taxRate = paymentMethod === 'card' ? 0.08 : 0.16;
  const symbol = settings.currency_symbol || CURRENCY_SYMBOL;
  const billPrinter = printConfig?.billPrinter || null;
  const kotPrinter = printConfig?.kotPrinter || null;
  const printer = billPrinter || kotPrinter;
  const printMode = printConfig?.printMode || 'separate';
  const shiftOpen = Boolean(shift?.id);

  const loadCatalog = useCallback(async ({ full = false } = {}) => {
    const calls = [
      api.get('/menu', { params: { active: 'true' } }),
      api.get('/shifts/current'),
    ];
    if (full || !bootstrapped.current) {
      calls.push(
        api.get('/categories', { params: { active: 'true' } }),
        api.get('/settings'),
        api.get('/printers-config')
      );
    }
    const results = await Promise.all(calls);
    setItems(results[0].data.data || []);
    setShift(results[1].data.data || null);
    setShiftChecked(true);
    if (full || !bootstrapped.current) {
      setCategories(results[2].data.data || []);
      setSettings(results[3].data.data || {});
      setPrintConfig(results[4].data.data || null);
      bootstrapped.current = true;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        await loadCatalog({ full: true });
      } catch (err) {
        if (!cancelled) toast.error(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadCatalog, toast]);

  useEffect(() => {
    if (cart.length > 0) setCartOpen(true);
  }, [cart.length]);

  function hydrateFromDigitalOrder(order) {
    if (!requireShift()) return;
    let rawItems = order.items_json;
    if (typeof rawItems === 'string') {
      try {
        rawItems = JSON.parse(rawItems);
      } catch {
        rawItems = [];
      }
    }
    const lines = Array.isArray(rawItems) ? rawItems : [];
    if (!lines.length) {
      toast.error('Digital order has no items');
      return;
    }

    const nextCart = lines.map((line, idx) => {
      const menu = items.find((m) => m.id === line.menu_item_id);
      const size =
        (menu?.sizes || []).find((s) => s.id === line.size_id) ||
        (line.size_id
          ? { id: line.size_id, size_name: line.size_name, price: line.unit_price }
          : null);
      const addOnNote = Array.isArray(line.add_ons) && line.add_ons.length
        ? line.add_ons.map((a) => a.name).filter(Boolean).join(', ')
        : '';
      const notes = [line.notes, addOnNote].filter(Boolean).join(' · ') || null;
      const key = `${line.menu_item_id || 'x'}::${line.size_id || 'base'}::${idx}`;
      return {
        key,
        menu_item_id: line.menu_item_id,
        size_id: line.size_id || null,
        size_name: line.size_name || size?.size_name || null,
        name: line.item_name || menu?.name || 'Item',
        unit_price: Number(line.unit_price ?? size?.price ?? menu?.price ?? 0),
        quantity: Number(line.quantity || 1),
        notes,
        stock_quantity: Number(menu?.stock_quantity ?? 9999),
        track_inventory: Boolean(menu?.track_inventory),
        image_url: line.image_url || menu?.image_url,
        size_choice: Boolean(line.size_name),
      };
    });

    setCart(nextCart);
    setCartOpen(true);
    setCheckoutOpen(false);
    setCustomerName(order.customer_name || '');
    setCustomerPhone(order.customer_phone || '');
    setDiscountAmount(Number(order.discount_amount || 0));
    setDiscountPercent(0);
    setRedeemRewards(false);
    const pm = String(order.payment_method || 'counter').toLowerCase();
    setPaymentMethod(pm === 'card' ? 'card' : pm === 'digital' ? 'other' : 'cash');
    setActiveDigitalOrderId(order.id);
    setActiveDigitalMeta({
      order_number: order.order_number,
      dining_type: order.dining_type,
      table_number: order.table_number,
    });
    toast.success(
      `Loaded ${order.order_number} · ${
        order.dining_type === 'takeaway' ? 'Takeaway' : `Table ${order.table_number}`
      }`
    );
  }

  useEffect(() => {
    if (phoneLookupTimer.current) clearTimeout(phoneLookupTimer.current);
    const phone = normalizePhone(customerPhone);
    setRedeemRewards(false);
    if (phone.length < 10) {
      setRewardBalance(null);
      return undefined;
    }
    phoneLookupTimer.current = setTimeout(async () => {
      setRewardLoading(true);
      try {
        const { data } = await api.get('/rewards/lookup', { params: { phone } });
        setRewardBalance(Number(data.data?.balance ?? data.data?.customer?.reward_points ?? 0));
        const foundName = data.data?.customer?.name;
        if (foundName && !customerName.trim()) {
          setCustomerName(foundName);
        }
      } catch {
        setRewardBalance(0);
      } finally {
        setRewardLoading(false);
      }
    }, 350);
    return () => {
      if (phoneLookupTimer.current) clearTimeout(phoneLookupTimer.current);
    };
  }, [customerPhone]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const catOk = activeCategory === 'all' || item.category_id === activeCategory;
      const q = search.trim().toLowerCase();
      const searchOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [items, activeCategory, search]);

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, line) => sum + roundMoney(line.unit_price * line.quantity), 0),
    [cart]
  );

  const baseTotals = useMemo(
    () => moneyParts(cartSubtotal, discountAmount, discountPercent, taxRate),
    [cartSubtotal, discountAmount, discountPercent, taxRate]
  );

  const selectedOffer = useMemo(
    () => rewardOffers.find((o) => o.id === selectedOfferId) || null,
    [rewardOffers, selectedOfferId]
  );
  const redeemPointsNeeded = Number(
    selectedOffer?.points_required || FALLBACK_REDEEM_POINTS
  );
  const redeemPercent = Number(
    selectedOffer?.discount_percent || FALLBACK_REDEEM_PERCENT
  );

  const rewardDiscount = useMemo(() => {
    if (!redeemRewards) return 0;
    const afterManual = roundMoney(baseTotals.subtotal - baseTotals.discount);
    return roundMoney((afterManual * redeemPercent) / 100);
  }, [redeemRewards, baseTotals, redeemPercent]);

  useEffect(() => {
    api
      .get('/rewards/offers', { params: { active: 'true' } })
      .then((res) => {
        const rows = res.data.data || [];
        setRewardOffers(rows);
        if (rows[0] && !selectedOfferId) setSelectedOfferId(rows[0].id);
      })
      .catch(() => setRewardOffers([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const digitalOrderId = searchParams.get('digitalOrderId');
    if (!digitalOrderId || !items.length || !shiftOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get(`/digital-menu/orders/${digitalOrderId}`);
        if (cancelled || !data.data) return;
        hydrateFromDigitalOrder(data.data);
        setSearchParams({}, { replace: true });
      } catch (err) {
        toast.error(err.message || 'Could not open digital order');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, items.length, shiftOpen]);

  const totals = useMemo(() => {
    const afterReward = roundMoney(Math.max(0, baseTotals.subtotal - baseTotals.discount - rewardDiscount));
    const tax = roundMoney(afterReward * taxRate);
    return {
      subtotal: baseTotals.subtotal,
      discount: baseTotals.discount,
      rewardDiscount,
      tax,
      total: roundMoney(afterReward + tax),
    };
  }, [baseTotals, rewardDiscount, taxRate]);

  function requireShift() {
    if (!shiftOpen) {
      toast.error('Please Open Shift');
      return false;
    }
    return true;
  }

  function handleItemClick(item) {
    if (!requireShift()) return;
    if (item.track_inventory && Number(item.stock_quantity) <= 0) {
      toast.error(`${item.name} is out of stock`);
      return;
    }
    const sizes = Array.isArray(item.sizes) ? item.sizes : [];
    // 2+ sizes → Select Size popup. 0–1 sizes → add directly (no popup).
    if (sizes.length >= 2) {
      setSizeItem(item);
      return;
    }
    if (sizes.length === 1) {
      addSizedLine(item, sizes[0], 1, null);
      return;
    }
    addSizedLine(item, null, 1, null);
  }

  function cartLineDisplayName(item, size) {
    const sizeCount = Array.isArray(item.sizes) ? item.sizes.length : 0;
    // Only show "(Size)" when the cashier actually chose among multiple sizes.
    if (sizeCount >= 2 && size?.size_name) {
      return `${item.name} (${size.size_name})`;
    }
    return item.name;
  }

  function addSizedLine(item, size, quantity = 1, notes = null) {
    if (!requireShift()) return;
    const key = lineKey(item.id, size?.id);
    setCart((prev) => {
      const existing = prev.find((l) => l.key === key && (l.notes || null) === (notes || null));
      if (existing) {
        const nextQty = existing.quantity + quantity;
        if (item.track_inventory && nextQty > Number(item.stock_quantity)) {
          toast.error('Not enough stock');
          return prev;
        }
        return prev.map((l) =>
          l.key === existing.key && l.notes === existing.notes ? { ...l, quantity: nextQty } : l
        );
      }
      return [
        ...prev,
        {
          key,
          menu_item_id: item.id,
          size_id: size?.id || null,
          // Keep size fields for pricing/API even when label is hidden (single-size items).
          size_name: size?.size_name || null,
          name: cartLineDisplayName(item, size),
          unit_price: Number(size?.price ?? item.price),
          quantity,
          notes,
          stock_quantity: Number(item.stock_quantity),
          track_inventory: item.track_inventory,
          image_url: item.image_url,
          size_choice: Array.isArray(item.sizes) && item.sizes.length >= 2,
        },
      ];
    });
    setCartOpen(true);
  }

  function updateQty(key, notes, delta) {
    if (!requireShift()) return;
    setCart((prev) =>
      prev
        .map((l) => {
          if (l.key !== key || (l.notes || null) !== (notes || null)) return l;
          const quantity = l.quantity + delta;
          if (l.track_inventory && quantity > l.stock_quantity) {
            toast.error('Not enough stock');
            return l;
          }
          return { ...l, quantity };
        })
        .filter((l) => l.quantity > 0)
    );
  }

  function removeLine(key, notes) {
    setCart((prev) => prev.filter((l) => !(l.key === key && (l.notes || null) === (notes || null))));
  }

  function openCheckout() {
    if (!requireShift()) return;
    if (!cart.length) {
      toast.error('Cart is empty');
      return;
    }
    setAmountPaid(String(totals.total));
    setCheckoutOpen(true);
  }

  async function completeOrder() {
    if (submitting || checkoutLock.current) return;
    if (!requireShift()) return;
    const paid = roundMoney(amountPaid);
    if (Number.isNaN(paid) || paid < totals.total) {
      toast.error('Amount paid must cover the total');
      return;
    }
    if (redeemRewards && (rewardBalance == null || rewardBalance < redeemPointsNeeded)) {
      toast.error(`Need ${redeemPointsNeeded} points to redeem`);
      return;
    }

    checkoutLock.current = true;
    setSubmitting(true);
    const clientRequestId = crypto.randomUUID();

    try {
      const { data } = await api.post('/orders', {
        items: cart.map((l) => ({
          menu_item_id: l.menu_item_id,
          size_id: l.size_id,
          size_name: l.size_name,
          quantity: l.quantity,
          notes: l.notes,
        })),
        customer_name: customerName.trim() || undefined,
        customer_phone: normalizePhone(customerPhone) || undefined,
        discount_amount: Number(discountAmount) || 0,
        discount_percent: Number(discountPercent) || 0,
        payment_method: paymentMethod,
        amount_paid: paid,
        tax_rate: taxRate,
        redeem_rewards: Boolean(redeemRewards),
        reward_offer_id: redeemRewards ? selectedOfferId || undefined : undefined,
        client_request_id: clientRequestId,
        digital_order_id: activeDigitalOrderId || undefined,
        order_type:
          activeDigitalMeta?.dining_type === 'dine-in' || activeDigitalMeta?.dining_type === 'dine_in'
            ? 'dine_in'
            : activeDigitalMeta
              ? 'takeaway'
              : undefined,
        table_number: activeDigitalMeta?.table_number ?? undefined,
        source: activeDigitalOrderId ? 'digital_menu' : undefined,
        notes: activeDigitalMeta
          ? `Digital menu ${activeDigitalMeta.order_number}${
              activeDigitalMeta.dining_type === 'takeaway'
                ? ' · Takeaway'
                : ` · Table ${activeDigitalMeta.table_number}`
            }`
          : undefined,
      });

      const order = {
        ...data.data,
        cashier_name: user?.name,
        customer_name: data.data.customer_name || customerName.trim() || null,
        customer_phone: data.data.customer_phone || normalizePhone(customerPhone) || null,
        reward_discount_amount: data.data.reward_discount_amount || rewardDiscount,
        srb_invoice_id: data.data.srb_invoice_id || data.srb?.srb_invoice_id || null,
        srb_qr_code_link: data.data.srb_qr_code_link || data.srb?.qr_code_link || null,
        srb_status: data.data.srb_status || data.srb?.status || null,
        srb: data.srb || null,
      };

      // Capture sold qty before clearing cart for instant local stock update.
      const soldById = new Map();
      for (const line of cart) {
        soldById.set(
          line.menu_item_id,
          (soldById.get(line.menu_item_id) || 0) + Number(line.quantity || 0)
        );
      }

      setLastOrder(order);
      setCheckoutOpen(false);
      setCart([]);
      setCartOpen(false);
      setDiscountAmount(0);
      setDiscountPercent(0);
      setCustomerName('');
      setCustomerPhone('');
      setRewardBalance(null);
      setRedeemRewards(false);
      setActiveDigitalOrderId(null);
      setActiveDigitalMeta(null);
      setOpenDigitalOrders((prev) => prev.filter((o) => o.id !== activeDigitalOrderId));
      setItems((prev) =>
        prev.map((item) => {
          const sold = soldById.get(item.id);
          if (!sold || !item.track_inventory) return item;
          return {
            ...item,
            stock_quantity: Math.max(0, Number(item.stock_quantity || 0) - sold),
          };
        })
      );
      toast.success(
        data.duplicate
          ? `Order ${order.order_number} already completed`
          : `Order ${order.order_number} completed`
      );
      if (Array.isArray(data.stock_warnings) && data.stock_warnings.length) {
        data.stock_warnings.slice(0, 3).forEach((w) => toast.error(w));
      }

      setSubmitting(false);
      checkoutLock.current = false;

      // Print immediately — do not wait for SRB, email, or catalog refresh.
      queueMicrotask(async () => {
        try {
          const printerApi = docsRef.current;
          if (!printerApi?.printAll) {
            throw new Error('Printer module not ready. Use Print KOT / Print Bill to retry.');
          }
          const result = await printerApi.printAll({ order, force: !data.duplicate });
          if (result?.skipped) {
            toast.info('Documents already printed for this order');
          } else if (result?.printed?.kot && result?.printed?.bill) {
            toast.success('KOT and Bill Receipt printed');
          } else {
            toast.error('Print incomplete — please use Print KOT / Print Bill');
          }
        } catch (err) {
          toast.error(err.message || 'Print failed. Use Print KOT / Print Bill to retry.');
        }

        // Background refresh only — never blocks printing
        loadCatalog({ full: false }).catch(() => {});
      });
    } catch (err) {
      toast.error(err.message);
      setSubmitting(false);
      checkoutLock.current = false;
    }
  }

  async function printBill() {
    if (!lastOrder) {
      toast.info('Complete an order first');
      return;
    }
    try {
      await docsRef.current?.printBill();
      toast.success('Bill sent to printer');
    } catch (err) {
      toast.error(err.message || 'Bill print failed');
    }
  }

  async function printKot() {
    if (!lastOrder) {
      toast.info('Complete an order first');
      return;
    }
    try {
      await docsRef.current?.printKot();
      toast.success('KOT sent to printer');
    } catch (err) {
      toast.error(err.message || 'KOT print failed');
    }
  }

  if (loading) return <Loading label="Loading POS..." variant="pos" />;

  const showCart = cartOpen && cart.length > 0;
  const canRedeem = Number(rewardBalance || 0) >= redeemPointsNeeded;

  return (
    <div className={`pos-shell ${showCart ? 'cart-visible' : 'cart-hidden'}`}>
      <header className="pos-header">
        <div className="brand-inline">
          <BrandLogo size={40} />
          <div>
            <strong>MOCCA POS</strong>
            <small>
              {user?.name} · Cashier · PKR
              {shiftChecked && !shiftOpen ? ' · Shift closed' : ''}
            </small>
          </div>
        </div>
        <div className="pos-actions">
          {!showCart && cart.length > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => setCartOpen(true)}>
              <ShoppingBag size={16} /> Order ({cart.length})
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/pos/history')}>
            <History size={16} /> History
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/pos/history?action=opening')}
          >
            <DoorOpen size={16} /> Opening
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/pos/history?action=closing')}
          >
            <DoorClosed size={16} /> Closing
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setSettingsOpen(true)}>
            <Settings size={16} /> Settings
          </button>
          <button type="button" className="btn btn-ghost" onClick={printBill} disabled={!lastOrder}>
            <Printer size={16} /> Print Bill
          </button>
          <button type="button" className="btn btn-ghost" onClick={printKot} disabled={!lastOrder}>
            <Printer size={16} /> Print KOT
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              logout();
              navigate('/login');
            }}
          >
            <LogOut size={16} /> Logout
          </button>
        </div>
      </header>

      {shiftChecked && !shiftOpen && (
        <div className="pos-shift-banner" role="status">
          Please Open Shift before selling. Use <strong>Opening</strong> in the navbar.
        </div>
      )}

      {openDigitalOrders.length > 0 && (
        <div className="pos-digital-open-banner" role="status">
          <strong>Digital orders ready:</strong>
          {openDigitalOrders.slice(0, 6).map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => hydrateFromDigitalOrder(o)}
              title="Open in cart"
            >
              {o.order_number}
              {o.dining_type === 'takeaway' ? ' · Takeaway' : ` · T${o.table_number}`}
            </button>
          ))}
        </div>
      )}

      {activeDigitalMeta && (
        <div className="pos-shift-banner" role="status">
          Editing digital order <strong>{activeDigitalMeta.order_number}</strong>
          {activeDigitalMeta.dining_type === 'takeaway'
            ? ' · Takeaway'
            : ` · Table ${activeDigitalMeta.table_number}`}
          . Confirm Bill & KOT when ready.
        </div>
      )}

      <DigitalOrderPopups
        enabled
        onOpenListChange={setOpenDigitalOrders}
        onViewOrder={hydrateFromDigitalOrder}
      />

      <div className="pos-workspace">
        <section className="pos-catalog">
          <div className="pos-catalog-toolbar">
            <div className="search-row">
              <Search size={18} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search coffee, food, desserts, boba..."
              />
            </div>
            <div className="chip-row">
              <button
                type="button"
                className={`chip ${activeCategory === 'all' ? 'active' : ''}`}
                onClick={() => setActiveCategory('all')}
              >
                All Items
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chip chip-image ${activeCategory === c.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(c.id)}
                  style={{
                    '--chip-image': `url(${c.image_url || 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=120&h=120&fit=crop'})`,
                  }}
                >
                  <span className="chip-thumb" />
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="pos-catalog-scroll">
            <div className="menu-grid">
              {filteredItems.map((item, idx) => {
                const sizes = Array.isArray(item.sizes) ? item.sizes : [];
                const multiSize = sizes.length > 1;
                const fromPrice = item.display_price ?? item.price;
                const accent = (idx % 5) + 1;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`menu-card menu-card-accent-${accent} animate-fade-up ${!shiftOpen ? 'is-disabled' : ''}`}
                    style={{ animationDelay: `${Math.min(idx, 12) * 20}ms` }}
                    onClick={() => handleItemClick(item)}
                  >
                    <div className="menu-card-image">
                      <MenuImage src={item.image_url} alt={item.name} />
                      {multiSize && <span className="size-badge">{sizes.length} sizes</span>}
                      <span className="price-pill">
                        {multiSize
                          ? `from ${formatPKR(fromPrice, { symbol })}`
                          : formatPKR(fromPrice, { symbol })}
                      </span>
                    </div>
                    <div className="menu-card-body">
                      <strong>{item.name}</strong>
                      <p>{item.description}</p>
                      <div className="menu-card-meta">
                        <small className="category-tag">{item.category_name}</small>
                        {multiSize ? <small className="menu-card-sizes">Select size</small> : null}
                      </div>
                    </div>
                  </button>
                );
              })}
              {!filteredItems.length && <div className="empty-state">No menu items found</div>}
            </div>
          </div>
        </section>

        {showCart && (
          <aside className="pos-cart animate-fade-up">
            <div className="cart-title">
              <div className="cart-title-left">
                <ShoppingBag size={18} />
                <div>
                  <h3>Current Order</h3>
                  <small>
                    {cart.length} item{cart.length === 1 ? '' : 's'}
                  </small>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn soft"
                aria-label="Hide order"
                onClick={() => setCartOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="cart-lines">
              {cart.map((line) => (
                <div key={`${line.key}-${line.notes || ''}`} className="cart-line">
                  <div
                    className="cart-thumb"
                    style={{
                      backgroundImage: `url(${line.image_url || 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=80&h=80&fit=crop'})`,
                    }}
                  />
                  <div className="cart-line-main">
                    <strong>{line.name}</strong>
                    <p>
                      {formatPKR(line.unit_price, { symbol })}
                      {line.notes ? ` · ${line.notes}` : ''}
                    </p>
                    <div className="qty-controls">
                      <button type="button" onClick={() => updateQty(line.key, line.notes, -1)}>
                        <Minus size={14} />
                      </button>
                      <span>{line.quantity}</span>
                      <button type="button" onClick={() => updateQty(line.key, line.notes, 1)}>
                        <Plus size={14} />
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => removeLine(line.key, line.notes)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="cart-line-total">
                    {formatPKR(line.unit_price * line.quantity, { symbol })}
                  </div>
                </div>
              ))}
            </div>

            <div className="cart-summary">
              <div className="discount-row">
                <label>
                  Discount %
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(e.target.value)}
                  />
                </label>
                <label>
                  Discount {symbol}
                  <input
                    type="number"
                    min="0"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                  />
                </label>
              </div>
              <div className="summary-row">
                <span>Subtotal</span>
                <span>{formatPKR(totals.subtotal, { symbol })}</span>
              </div>
              <div className="summary-row">
                <span>Discount</span>
                <span>-{formatPKR(totals.discount, { symbol })}</span>
              </div>
              {rewardDiscount > 0 && (
                <div className="summary-row">
                  <span>Rewards (5%)</span>
                  <span>-{formatPKR(rewardDiscount, { symbol })}</span>
                </div>
              )}
              <div className="summary-row">
                <span>Sales Tax ({(taxRate * 100).toFixed(0)}%)</span>
                <span>{formatPKR(totals.tax, { symbol })}</span>
              </div>
              <div className="summary-row total">
                <span>Total</span>
                <span>{formatPKR(totals.total, { symbol })}</span>
              </div>
              <button type="button" className="btn btn-primary btn-block btn-lg" onClick={openCheckout}>
                <CreditCard size={18} /> Checkout · {formatPKR(totals.total, { symbol })}
              </button>
            </div>
          </aside>
        )}
      </div>

      <SizeSelectModal
        open={!!sizeItem}
        item={sizeItem}
        symbol={symbol}
        onClose={() => setSizeItem(null)}
        onConfirm={({ item, size, quantity, notes }) => {
          addSizedLine(item, size, quantity, notes);
          setSizeItem(null);
        }}
      />

      <Modal open={checkoutOpen} title="Complete Payment" onClose={() => !submitting && setCheckoutOpen(false)}>
        <div className="form-grid">
          <label>
            Customer name
            <input
              type="text"
              value={customerName}
              placeholder="Enter customer name"
              maxLength={150}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </label>
          <label>
            Phone Number
            <input
              type="tel"
              value={customerPhone}
              placeholder="03XXXXXXXXX"
              maxLength={20}
              onChange={(e) => setCustomerPhone(e.target.value)}
            />
          </label>
          <div className="reward-balance-box">
            <Gift size={16} />
            <div>
              <strong>Available reward points</strong>
              <p>
                {rewardLoading
                  ? 'Looking up…'
                  : rewardBalance == null
                    ? 'Enter phone number to view points'
                    : `${rewardBalance} pts`}
              </p>
            </div>
          </div>
          {rewardOffers.length > 0 && (
            <label>
              Reward offer
              <select
                value={selectedOfferId}
                onChange={(e) => {
                  setSelectedOfferId(e.target.value);
                  setRedeemRewards(false);
                }}
              >
                {rewardOffers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} · {o.points_required} pts · {Number(o.discount_percent)}%
                  </option>
                ))}
              </select>
            </label>
          )}
          {canRedeem && (
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={redeemRewards}
                onChange={(e) => {
                  const on = e.target.checked;
                  setRedeemRewards(on);
                  const nextReward = on
                    ? roundMoney(
                        ((baseTotals.subtotal - baseTotals.discount) * redeemPercent) / 100
                      )
                    : 0;
                  const after = roundMoney(
                    Math.max(0, baseTotals.subtotal - baseTotals.discount - nextReward)
                  );
                  const tax = roundMoney(after * taxRate);
                  setAmountPaid(String(roundMoney(after + tax)));
                }}
              />
              Redeem {redeemPointsNeeded} points for {redeemPercent}% discount (
              {formatPKR(
                roundMoney(((baseTotals.subtotal - baseTotals.discount) * redeemPercent) / 100),
                { symbol }
              )}
              )
            </label>
          )}
          <label>
            Payment method
            <select
              value={paymentMethod}
              onChange={(e) => {
                const next = e.target.value;
                setPaymentMethod(next);
                const nextTax = next === 'card' ? 0.08 : 0.16;
                const after = roundMoney(
                  Math.max(0, baseTotals.subtotal - baseTotals.discount - (redeemRewards ? rewardDiscount : 0))
                );
                const tax = roundMoney(after * nextTax);
                setAmountPaid(String(roundMoney(after + tax)));
              }}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                  {m === 'cash' ? ' (16% tax)' : m === 'card' ? ' (8% tax)' : ''}
                </option>
              ))}
            </select>
          </label>
          {rewardDiscount > 0 && (
            <div className="summary-row">
              <span>Rewards discount</span>
              <span>-{formatPKR(rewardDiscount, { symbol })}</span>
            </div>
          )}
          <div className="summary-row">
            <span>Sales Tax ({(taxRate * 100).toFixed(0)}%)</span>
            <span>{formatPKR(totals.tax, { symbol })}</span>
          </div>
          <label>
            Amount paid ({symbol})
            <input
              type="number"
              min={totals.total}
              step="1"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
            />
          </label>
          <div className="summary-row total">
            <span>Due</span>
            <span>{formatPKR(totals.total, { symbol })}</span>
          </div>
          <div className="summary-row">
            <span>Change</span>
            <span>
              {formatPKR(Math.max(roundMoney(Number(amountPaid || 0) - totals.total), 0), { symbol })}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-block btn-lg"
            disabled={submitting}
            onClick={completeOrder}
          >
            {submitting ? 'Processing...' : 'Confirm Bill & KOT'}
          </button>
        </div>
      </Modal>

      <PosPrinterSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={(cfg) => setPrintConfig(cfg)}
      />

      <OrderDocuments
        ref={docsRef}
        order={lastOrder}
        printer={printer}
        billPrinter={billPrinter}
        kotPrinter={kotPrinter}
        printMode={printMode}
        restaurant={{
          name: settings.restaurant_name,
          address: settings.address,
          phone: settings.phone,
          receipt_footer: settings.receipt_footer,
        }}
        symbol={symbol}
      />
    </div>
  );
}
