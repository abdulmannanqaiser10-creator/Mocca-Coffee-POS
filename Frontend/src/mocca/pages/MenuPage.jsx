import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import MoccaHeader from '../components/MoccaHeader';
import { CATEGORIES, MENU_ITEMS, formatPKR } from '../data/menu';
import { useCartStore } from '../store/cartStore';
import { useMoccaToast } from '../components/MoccaToast';

export default function MenuPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toast = useMoccaToast();
  const addItem = useCartStore((s) => s.addItem);
  const searchRef = useRef(null);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  useEffect(() => {
    if (params.get('focus') === 'search') {
      searchRef.current?.focus();
    }
  }, [params]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MENU_ITEMS.filter((item) => {
      const catOk = category === 'All' || item.category === category;
      const searchOk = !q || item.name.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [query, category]);

  function quickAdd(item, e) {
    e.stopPropagation();
    addItem({ item, sizeId: 'regular', addOnIds: [], quantity: 1 });
    toast.success(`${item.name} added`);
  }

  return (
    <div className="pb-8">
      <MoccaHeader showSearch={false} />

      <div className="px-4 pt-1">
        <label className="mocca-card flex items-center gap-2 px-4 py-3">
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for items..."
            className="mocca-focus w-full border-0 bg-transparent text-sm text-mocca-ink outline-none placeholder:text-mocca-muted"
            aria-label="Search for items"
          />
          <Search size={18} className="shrink-0 text-mocca-muted" />
        </label>

        <div className="mocca-hide-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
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
              onClick={() => navigate(`/product/${item.id}`)}
            >
              <div className="relative aspect-square overflow-hidden">
                <img
                  src={item.image}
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
                <p className="line-clamp-2 text-[13px] font-semibold leading-tight text-mocca-ink">
                  {item.name}
                </p>
                <p className="mt-1 text-xs font-bold text-mocca-primary">{formatPKR(item.price)}</p>
              </div>
            </button>
          ))}
        </div>

        {!filtered.length && (
          <div className="mocca-card mt-6 px-4 py-10 text-center text-mocca-muted">
            No items found
          </div>
        )}
      </div>
    </div>
  );
}
