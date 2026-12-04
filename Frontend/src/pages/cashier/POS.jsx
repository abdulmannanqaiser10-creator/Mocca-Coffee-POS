import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import OrderDocuments from '../../components/OrderDocuments';
import SizeSelectModal from '../../components/SizeSelectModal';
import PosPrinterSettings from '../../components/PosPrinterSettings';
import BrandLogo from '../../components/BrandLogo';
import Loading from '../../components/Loading';
import Modal from '../../components/Modal';
import { formatPKR, moneyParts, roundMoney, CURRENCY_SYMBOL } from '../../utils/currency';
import { deliverOwnerEmailFallback } from '../../utils/ownerEmail';

const PAYMENT_METHODS = ['cash', 'card', 'mobile', 'other'];

function lineKey(menuItemId, sizeId) {
  return `${menuItemId}::${sizeId || 'base'}`;
}

export default function POS() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const docsRef = useRef(null);
  const checkoutLock = useRef(false);

  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [settings, setSettings] = useState({});
  const [printConfig, setPrintConfig] = useState(null);
  const [activeCategory, setActiveCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amountPaid, setAmountPaid] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customers, setCustomers] = useState([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastOrder, setLastOrder] = useState(null);
  const [sizeItem, setSizeItem] = useState(null);

  // Payment-based sales tax: cash 16%, card 8%
  const taxRate = paymentMethod === 'card' ? 0.08 : 0.16;
  const symbol = settings.currency_symbol || CURRENCY_SYMBOL;
  const billPrinter = printConfig?.billPrinter || null;
  const kotPrinter = printConfig?.kotPrinter || null;
  const printer = billPrinter || kotPrinter;
  const printMode = printConfig?.printMode || 'separate';

  async function loadData() {
    setLoading(true);
    try {
      const [catRes, menuRes, settingsRes, cfgRes, customersRes] = await Promise.all([
        api.get('/categories', { params: { active: 'true' } }),
        api.get('/menu', { params: { active: 'true' } }),
        api.get('/settings'),
        api.get('/printers-config'),
        api.get('/customers'),
      ]);
      setCategories(catRes.data.data);
      setItems(menuRes.data.data);
      setSettings(settingsRes.data.data);
      setPrintConfig(cfgRes.data.data);
      setCustomers(customersRes.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (cart.length > 0) setCartOpen(true);
  }, [cart.length]);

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

  const totals = useMemo(() => {
    const subtotal = cart.reduce(
      (sum, line) => sum + roundMoney(line.unit_price * line.quantity),
      0
    );
    return moneyParts(subtotal, discountAmount, discountPercent, taxRate);
  }, [cart, discountAmount, discountPercent, taxRate, paymentMethod]);

  function handleItemClick(item) {
    if (item.track_inventory && Number(item.stock_quantity) <= 0) {
      toast.error(`${item.name} is out of stock`);
      return;
    }
    const sizes = item.sizes || [];
    if (sizes.length > 1) {
      setSizeItem(item);
      return;
    }
    if (sizes.length === 1) {
      addSizedLine(item, sizes[0], 1, null);
      return;
    }
    addSizedLine(item, null, 1, null);
  }

  function addSizedLine(item, size, quantity = 1, notes = null) {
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
          size_name: size?.size_name || null,
          name: size ? `${item.name} (${size.size_name})` : item.name,
          unit_price: Number(size?.price ?? item.price),
          quantity,
          notes,
          stock_quantity: Number(item.stock_quantity),
          track_inventory: item.track_inventory,
          image_url: item.image_url,
        },
      ];
    });
    setCartOpen(true);
  }

  function updateQty(key, notes, delta) {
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
    if (!cart.length) {
      toast.error('Cart is empty');
      return;
    }
    setAmountPaid(String(totals.total));
    setCheckoutOpen(true);
  }

  async function completeOrder() {
    if (submitting || checkoutLock.current) return;
    const paid = roundMoney(amountPaid);
    if (Number.isNaN(paid) || paid < totals.total) {
      toast.error('Amount paid must cover the total');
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
        customer_id: customerId || null,
        customer_name: customerName.trim() || undefined,
        discount_amount: Number(discountAmount) || 0,
        discount_percent: Number(discountPercent) || 0,
        payment_method: paymentMethod,
        amount_paid: paid,
        tax_rate: taxRate,
        client_request_id: clientRequestId,
      });

      const order = {
        ...data.data,
        cashier_name: user?.name,
        customer_name:
          data.data.customer_name ||
          customerName.trim() ||
          customers.find((c) => c.id === customerId)?.name ||
          null,
        srb_invoice_id: data.data.srb_invoice_id || data.srb?.srb_invoice_id || null,
        srb_qr_code_link: data.data.srb_qr_code_link || data.srb?.qr_code_link || null,
        srb_status: data.data.srb_status || data.srb?.status || null,
        srb: data.srb || null,
      };
      setLastOrder(order);
      setCheckoutOpen(false);
      setCart([]);
      setCartOpen(false);
      setDiscountAmount(0);
      setDiscountPercent(0);
      setCustomerId('');
      setCustomerName('');
      toast.success(
        data.duplicate
          ? `Order ${order.order_number} already completed`
          : `Order ${order.order_number} completed`
      );

      // Release the Confirm button immediately — never wait on print dialogs.
      setSubmitting(false);
      checkoutLock.current = false;

      // Fire print + email without blocking checkout UI.
      (async () => {
        try {
          let printerApi = docsRef.current;
          for (let i = 0; i < 10 && !printerApi?.printAll; i += 1) {
            await new Promise((r) => setTimeout(r, 40));
            printerApi = docsRef.current;
          }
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

        try {
          const ownerEmail = await deliverOwnerEmailFallback(data.owner_email);
          if (ownerEmail?.success && !ownerEmail?.duplicate) {
            toast.success(ownerEmail.message || 'Owner sale email sent');
          } else if (ownerEmail?.duplicate) {
            toast.info(ownerEmail.message || 'Owner email already sent for this sale');
          } else if (ownerEmail?.needsActivation) {
            toast.error(
              ownerEmail.error || ownerEmail.message || 'Activate FormSubmit from Gmail first'
            );
          } else if (ownerEmail?.error) {
            toast.error(`Owner email failed: ${ownerEmail.error}`);
          }
        } catch {
          /* email must never break checkout/print */
        }

        try {
          await loadData();
        } catch {
          /* ignore refresh errors */
        }
      })();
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

  async function reprintLast() {
    if (!lastOrder) {
      toast.info('No recent order to reprint');
      return;
    }
    try {
      await docsRef.current?.reprint();
      toast.success('KOT and bill reprinted');
    } catch (err) {
      toast.error(err.message || 'Print failed');
    }
  }

  if (loading) return <Loading label="Loading POS..." variant="pos" />;

  const showCart = cartOpen && cart.length > 0;

  return (
    <div className={`pos-shell ${showCart ? 'cart-visible' : 'cart-hidden'}`}>
      <header className="pos-header">
        <div className="brand-inline">
          <BrandLogo size={40} />
          <div>
            <strong>MOCCA POS</strong>
            <small>
              {user?.name} · Cashier · PKR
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
          <button type="button" className="btn btn-ghost" onClick={reprintLast} disabled={!lastOrder}>
            Reprint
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
            {activeCategory !== 'all' && (
              <div className="category-banner">
                <div>
                  <strong>{categories.find((c) => c.id === activeCategory)?.name}</strong>
                  <p>{categories.find((c) => c.id === activeCategory)?.description}</p>
                </div>
                <span>{filteredItems.length} items</span>
              </div>
            )}
          </div>

          <div className="pos-catalog-scroll">
            <div className="menu-grid">
              {filteredItems.map((item, idx) => {
                const sizes = item.sizes || [];
                const fromPrice = item.display_price ?? item.price;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="menu-card animate-fade-up"
                    style={{ animationDelay: `${Math.min(idx, 12) * 30}ms` }}
                    onClick={() => handleItemClick(item)}
                  >
                    <div
                      className="menu-card-image"
                      style={{
                        backgroundImage: `url(${item.image_url || 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400&h=300&fit=crop'})`,
                      }}
                    >
                      <span className="price-pill">
                        {sizes.length > 1
                          ? `from ${formatPKR(fromPrice, { symbol })}`
                          : formatPKR(fromPrice, { symbol })}
                      </span>
                      {sizes.length > 1 && <span className="size-badge">{sizes.length} sizes</span>}
                    </div>
                    <div className="menu-card-body">
                      <strong>{item.name}</strong>
                      <p>{item.description}</p>
                      <div className="menu-card-meta">
                        <small className="category-tag">{item.category_name}</small>
                        <small>
                          {item.track_inventory
                            ? `Stock ${Math.max(0, Math.floor(Number(item.stock_quantity)))}`
                            : 'Always available'}
                        </small>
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
              onChange={(e) => {
                const next = e.target.value;
                setCustomerName(next);
                if (customerId) {
                  const selected = customers.find((c) => c.id === customerId);
                  if (selected && selected.name !== next) setCustomerId('');
                }
              }}
            />
          </label>
          <label>
            Saved customer
            <select
              value={customerId}
              onChange={(e) => {
                const id = e.target.value;
                setCustomerId(id);
                const selected = customers.find((c) => c.id === id);
                setCustomerName(selected?.name || '');
              }}
            >
              <option value="">Walk-in / new name above</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Payment method
            <select
              value={paymentMethod}
              onChange={(e) => {
                const next = e.target.value;
                setPaymentMethod(next);
                const nextTax = next === 'card' ? 0.08 : 0.16;
                const nextTotals = moneyParts(
                  cart.reduce((sum, line) => sum + roundMoney(line.unit_price * line.quantity), 0),
                  discountAmount,
                  discountPercent,
                  nextTax
                );
                setAmountPaid(String(nextTotals.total));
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
