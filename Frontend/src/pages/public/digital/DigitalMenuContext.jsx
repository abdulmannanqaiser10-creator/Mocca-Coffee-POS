import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';

const apiBase = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api`
  : '/api';

const DigitalMenuContext = createContext(null);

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

  const value = useMemo(() => {
    const items = data?.menu_items || [];
    const categories = (data?.categories || []).filter((c) => (c.items || []).length > 0);
    return {
      apiBase,
      basePath,
      tableId,
      table: data?.table || null,
      tables: data?.tables || [],
      taxRate: Number(data?.tax_rate ?? 0.1),
      featured: data?.featured || items[0] || null,
      categories,
      items,
      addOns: data?.add_ons || [
        { id: 'extra-shot', name: 'Extra Shot', price: 100 },
        { id: 'caramel-syrup', name: 'Caramel Syrup', price: 80 },
        { id: 'whipped-cream', name: 'Whipped Cream', price: 80 },
      ],
      loading,
      error,
    };
  }, [apiBase, basePath, tableId, data, loading, error]);

  return <DigitalMenuContext.Provider value={value}>{children}</DigitalMenuContext.Provider>;
}

export function useDigitalMenu() {
  const ctx = useContext(DigitalMenuContext);
  if (!ctx) throw new Error('useDigitalMenu must be used within DigitalMenuProvider');
  return ctx;
}

export function formatMenuPKR(amount) {
  const n = Math.round(Number(amount) || 0);
  return `PKR ${n.toLocaleString('en-PK')}`;
}
