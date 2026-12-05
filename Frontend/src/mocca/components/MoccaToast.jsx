import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const ToastCtx = createContext(null);

export function MoccaToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const push = useCallback((message, tone = 'ok') => {
    const id = crypto.randomUUID();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 2600);
  }, []);

  const api = useMemo(
    () => ({
      success: (message) => push(message, 'ok'),
      error: (message) => push(message, 'err'),
      info: (message) => push(message, 'ok'),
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
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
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

export function useMoccaToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useMoccaToast must be used within MoccaToastProvider');
  return ctx;
}
