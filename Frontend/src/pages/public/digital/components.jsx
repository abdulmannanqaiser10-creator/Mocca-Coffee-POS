import { Link, useNavigate } from 'react-router-dom';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Menu, Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { useDigitalMenu } from './DigitalMenuContext';
import { useDigitalCartStore } from './cartStore';

const ToastCtx = createContext(null);

export function DigitalToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, tone = 'ok') => {
    const id = crypto.randomUUID();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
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
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[80] flex justify-center px-4">
        <div className="flex w-full max-w-phone flex-col gap-2">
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

export function DigitalHeader({
  variant = 'default',
  onClose,
  showSearch = true,
}) {
  const { basePath } = useDigitalMenu();
  const navigate = useNavigate();
  const items = useDigitalCartStore((s) => s.items);
  const bump = useDigitalCartStore((s) => s.bump);
  const count = items.reduce((sum, l) => sum + l.quantity, 0);

  if (variant === 'close') {
    return (
      <header className="sticky top-0 z-30 flex items-center justify-between bg-[#fbf1e6]/95 px-4 py-3 backdrop-blur-md">
        <Link to={basePath} className="mocca-logo mocca-focus">
          MOCCA
        </Link>
        <button
          type="button"
          className="mocca-focus flex h-11 w-11 items-center justify-center rounded-full"
          aria-label="Close"
          onClick={onClose || (() => navigate(-1))}
        >
          <X size={22} />
        </button>
      </header>
    );
  }

  if (variant === 'checkout') {
    return (
      <header className="sticky top-0 z-30 grid grid-cols-3 items-center bg-[#fbf1e6]/95 px-3 py-3 backdrop-blur-md">
        <button
          type="button"
          className="mocca-focus justify-self-start rounded-full p-2"
          aria-label="Go back"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft size={22} />
        </button>
        <Link to={basePath} className="mocca-logo justify-self-center text-center mocca-focus">
          MOCCA
        </Link>
        <div className="flex items-center justify-end gap-1">
          <Link to={`${basePath}/cart`} className="mocca-focus relative rounded-full p-2" aria-label="Cart">
            <ShoppingBag size={20} />
            {count > 0 && (
              <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-mocca-primary px-1 text-[10px] font-bold text-white">
                {count}
              </span>
            )}
          </Link>
          <button
            type="button"
            className="mocca-focus rounded-full p-2"
            aria-label="Menu"
            onClick={() => navigate(`${basePath}/menu`)}
          >
            <Menu size={20} />
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between bg-[#fbf1e6]/95 px-4 py-3 backdrop-blur-md">
      <Link to={basePath} className="mocca-logo mocca-focus">
        MOCCA
      </Link>
      <div className="flex items-center gap-1">
        {showSearch && (
          <button
            type="button"
            className="mocca-focus rounded-full p-2"
            aria-label="Search"
            onClick={() => navigate(`${basePath}/menu?focus=search`)}
          >
            <Search size={20} />
          </button>
        )}
        <Link to={`${basePath}/cart`} className="mocca-focus relative rounded-full p-2" aria-label="Cart">
          <ShoppingBag size={20} className={bump ? 'mocca-badge-bump' : ''} />
          {count > 0 && (
            <span
              key={bump}
              className={`absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-mocca-primary px-1 text-[10px] font-bold text-white ${
                bump ? 'mocca-badge-bump' : ''
              }`}
            >
              {count}
            </span>
          )}
        </Link>
        <button
          type="button"
          className="mocca-focus rounded-full p-2"
          aria-label="Open menu"
          onClick={() => navigate(`${basePath}/menu`)}
        >
          <Menu size={20} />
        </button>
      </div>
    </header>
  );
}

export function QtyStepper({ value, onChange, min = 1 }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-pill border border-mocca-border bg-mocca-surface px-2 py-1">
      <button
        type="button"
        className="mocca-focus flex h-9 w-9 items-center justify-center rounded-full text-mocca-primary"
        aria-label="Decrease quantity"
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus size={16} />
      </button>
      <span className="min-w-6 text-center text-sm font-bold">{value}</span>
      <button
        type="button"
        className="mocca-focus flex h-9 w-9 items-center justify-center rounded-full text-mocca-primary"
        aria-label="Increase quantity"
        onClick={() => onChange(value + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

export function DecorLeaves() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <img
        src="/digitalmenu/bean.svg"
        alt=""
        className="absolute -left-5 -top-3 h-24 w-24 -rotate-[18deg] opacity-45"
      />
      <img
        src="/digitalmenu/leaf.svg"
        alt=""
        className="absolute -right-3 top-6 h-20 w-20 rotate-12 opacity-50"
      />
      <img
        src="/digitalmenu/leaf-2.svg"
        alt=""
        className="absolute bottom-14 left-2 h-16 w-16 rotate-[8deg] opacity-40"
      />
      <img
        src="/digitalmenu/bean.svg"
        alt=""
        className="absolute -bottom-2 right-6 h-14 w-14 rotate-[24deg] opacity-30"
      />
    </div>
  );
}
