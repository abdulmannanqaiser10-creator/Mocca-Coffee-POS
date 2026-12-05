import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';

const apiBase = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api`
  : '/api';

const DigitalMenuContext = createContext(null);

const FALLBACK_ADDONS = [
  { id: 'extra-ice', name: 'Extra Ice', price: 50 },
  { id: 'lemon', name: 'Lemon', price: 50 },
  { id: 'mint-leaves', name: 'Mint Leaves', price: 30 },
];

export function DigitalMenuProvider({ children }) {
  const { tableNumber } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const tableId = String(tableNumber || '').trim();
  const basePath = `/Digitalmenu/t/${tableId || '1'}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    axios
      .get(`${apiBase}/digital-menu/t/${tableId}`, { timeout: 30000 })
      .then((res) => {
        if (cancelled) return;
        setData(res.data.data || null);
      })
      .catch((err) => {
        if (cancelled) return;
        // Soft-fail invalid tables: still allow browsing if catalog endpoint works via fallback table 1
        setError(err.response?.data?.message || err.message || 'Menu unavailable');
        setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tableId]);

  // If table invalid, retry catalog via table 1 so UI can still offer table chips / takeaway
  useEffect(() => {
    if (!error || data) return;
    let cancelled = false;
    axios
      .get(`${apiBase}/digital-menu/t/1`, { timeout: 30000 })
      .then((res) => {
        if (cancelled) return;
        const payload = res.data.data || null;
        if (payload) {
          setData({
            ...payload,
            table: null,
            invalid_table: true,
          });
          setError('');
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [error, data]);

  const value = useMemo(() => {
    const items = data?.menu_items || [];
    const categories = (data?.categories || []).filter((c) => (c.items || []).length > 0);
    return {
      apiBase,
      basePath,
      tableId,
      table: data?.table || null,
      tables: data?.tables || [],
      invalidTable: Boolean(data?.invalid_table),
      taxRate: Number(data?.tax_rate ?? 0.1),
      featured: data?.featured || items[0] || null,
      categories,
      items,
      addOns: data?.add_ons?.length ? data.add_ons : FALLBACK_ADDONS,
      rewardOffers: data?.reward_offers?.length
        ? data.reward_offers
        : REWARD_OFFERS.map((o) => ({
            id: o.id,
            name: o.label,
            points_required: o.points,
            discount_percent: o.percent,
          })),
      loading,
      error: data ? '' : error,
    };
  }, [basePath, tableId, data, loading, error]);

  return <DigitalMenuContext.Provider value={value}>{children}</DigitalMenuContext.Provider>;
}

export function useDigitalMenu() {
  const ctx = useContext(DigitalMenuContext);
  if (!ctx) throw new Error('useDigitalMenu must be used within DigitalMenuProvider');
  return ctx;
}

export function formatRs(amount) {
  const n = Math.round(Number(amount) || 0);
  return `Rs. ${n.toLocaleString('en-PK')}`;
}

/** @deprecated use formatRs */
export function formatMenuPKR(amount) {
  return formatRs(amount);
}

export function formatTableLabel(num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return 'TABLE —';
  return `TABLE ${String(n).padStart(2, '0')}`;
}

export const REWARD_OFFERS = [
  { id: 'pct10', label: '10% Discount', points: 20, percent: 10 },
  { id: 'pct20', label: '20% Discount', points: 40, percent: 20 },
];
