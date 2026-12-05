import { Link, NavLink, useNavigate } from 'react-router-dom';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Gift,
  Home,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import { formatTableLabel, useDigitalMenu } from './DigitalMenuContext';
import { useDigitalCartStore } from './cartStore';

const ToastCtx = createContext(null);

export function DigitalToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, tone = 'ok') => {
    const id = crypto.randomUUID();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
  }, []);
  const api = useMemo(
    () => ({
      success: (m) => push(m, 'ok'),
      error: (m) => push(m, 'err'),
    }),
    [push]
  );
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[90] flex justify-center px-4">
        <div className="flex w-full max-w-md flex-col gap-2">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className={`pointer-events-auto rounded-pill border px-4 py-3 text-center text-sm font-semibold shadow-mocca ${
                  t.tone === 'err'
                    ? 'border-red-200 bg-[#fff1f0] text-[#9b2c2c]'
                    : 'border-mocca-border bg-mocca-surface text-mocca-ink'
                }`}
              >
                {t.message}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </ToastCtx.Provider>
  );
}

export function useDigitalToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useDigitalToast requires provider');
  return ctx;
}

export function QtyStepper({ value, onChange, min = 1, filledPlus = false }) {
  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        className="mocca-focus flex h-11 w-11 items-center justify-center rounded-full border border-mocca-border bg-mocca-surface text-mocca-primary"
        aria-label="Decrease quantity"
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus size={16} />
      </button>
      <span className="min-w-6 text-center text-sm font-bold">{value}</span>
      <button
        type="button"
        className={`mocca-focus flex h-11 w-11 items-center justify-center rounded-full ${
          filledPlus
            ? 'bg-mocca-primary text-white shadow-mocca-btn'
            : 'border border-mocca-border bg-mocca-surface text-mocca-primary'
        }`}
        aria-label="Increase quantity"
        onClick={() => onChange(value + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

function LogoPill({ compact = false }) {
  const { basePath, table } = useDigitalMenu();
  const label = formatTableLabel(table?.table_number);
  return (
    <Link to={basePath} className="mocca-focus flex min-w-0 items-center gap-2.5 no-underline">
      <img
        src="/logo.png"
        alt="MOCCA"
        className="h-10 w-10 rounded-full border border-mocca-border object-cover bg-mocca-surface"
      />
      <div className="min-w-0 leading-tight">
        <div className="font-serif text-xl font-semibold tracking-wide text-mocca-ink">MOCCA</div>
        {!compact && (
          <div className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-mocca-muted">
            {label} · Digital Menu
          </div>
        )}
      </div>
    </Link>
  );
}

export function DigitalHeader({ bagOnly = false }) {
  const { basePath, apiBase, table, tableId } = useDigitalMenu();
  const navigate = useNavigate();
  const toast = useDigitalToast();
  const items = useDigitalCartStore((s) => s.items);
  const bump = useDigitalCartStore((s) => s.bump);
  const count = items.reduce((sum, l) => sum + l.quantity, 0);
  const [busy, setBusy] = useState(false);

  async function callWaiter() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch(`${apiBase}/digital-menu/service-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'call_waiter',
          table_number: table?.table_number ?? (Number(tableId) || null),
        }),
      }).then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.message || 'Request failed');
      });
      toast.success('Waiter has been notified');
    } catch (err) {
      toast.error(err.message || 'Could not call waiter');
    } finally {
      setTimeout(() => setBusy(false), 2500);
    }
  }

  const navClass = ({ isActive }) =>
    `mocca-focus rounded-pill px-4 py-2 text-sm font-semibold no-underline transition ${
      isActive ? 'bg-mocca-accent text-mocca-primary' : 'text-mocca-muted hover:text-mocca-ink'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-mocca-border/80 bg-[#f6eee3]/90 backdrop-blur-md">
      <div className="mx-auto flex min-h-[72px] max-w-desk items-center justify-between gap-3 px-3 py-2 sm:px-5">
        <LogoPill />

        {!bagOnly && (
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            <NavLink to={basePath} end className={navClass}>
              Home
            </NavLink>
            <NavLink to={`${basePath}/menu`} className={navClass}>
              Menu
            </NavLink>
            <NavLink to={`${basePath}/cart`} className={navClass}>
              Cart
            </NavLink>
            <NavLink to={`${basePath}/rewards`} className={navClass}>
              Rewards
            </NavLink>
          </nav>
        )}

        <div className="flex items-center gap-2">
          {!bagOnly && (
            <>
              <button
                type="button"
                className="mocca-icon-btn mocca-focus"
                aria-label="Search items"
                onClick={() => navigate(`${basePath}/menu?focus=search`)}
              >
                <Search size={18} />
              </button>
              <button
                type="button"
                className="mocca-icon-btn mocca-focus"
                aria-label="Call waiter"
                disabled={busy}
                onClick={callWaiter}
              >
                <Bell size={18} />
              </button>
            </>
          )}
          <button
            type="button"
            className="mocca-icon-btn mocca-focus"
            aria-label="Open cart"
            onClick={() => navigate(`${basePath}/cart`)}
          >
            <ShoppingBag size={18} />
            {count > 0 && (
              <span
                key={bump}
                className={`mocca-badge-bump absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-mocca-primary px-1 text-[10px] font-bold text-white`}
              >
                {count}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

export function DigitalBottomNav() {
  const { basePath } = useDigitalMenu();
  const items = useDigitalCartStore((s) => s.items);
  const count = items.reduce((sum, l) => sum + l.quantity, 0);

  const tabs = [
    { to: basePath, label: 'Home', icon: Home, end: true },
    { to: `${basePath}/menu`, label: 'Menu', icon: UtensilsCrossed },
    { to: `${basePath}/cart`, label: 'Cart', icon: ShoppingBag, badge: count },
    { to: `${basePath}/rewards`, label: 'Rewards', icon: Gift },
  ];

  return (
    <nav className="mocca-bottom-nav" aria-label="Mobile navigation">
      <div className="mocca-bottom-nav-inner">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) => `mocca-tab mocca-focus ${isActive ? 'active' : ''}`}
          >
            <span className="relative">
              <t.icon size={20} />
              {t.badge > 0 && (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-mocca-primary px-1 text-[9px] font-bold text-white">
                  {t.badge}
                </span>
              )}
            </span>
            {t.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function FloatingCartBar({ taxRate }) {
  const { basePath } = useDigitalMenu();
  const navigate = useNavigate();
  const items = useDigitalCartStore((s) => s.items);
  const totals = useDigitalCartStore((s) => s.totals(taxRate));
  if (!items.length) return null;
  return (
    <button
      type="button"
      className="mocca-floating-cart mocca-focus"
      onClick={() => navigate(`${basePath}/cart`)}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-bold">
        {totals.count}
      </span>
      <span>
        Rs. {Math.round(totals.total).toLocaleString('en-PK')} · View Cart →
      </span>
    </button>
  );
}

export function BackLink({ to, children = 'Back' }) {
  return (
    <Link
      to={to}
      className="mocca-focus inline-flex items-center gap-1 text-sm font-semibold text-mocca-muted no-underline hover:text-mocca-ink"
    >
      ‹ {children}
    </Link>
  );
}
