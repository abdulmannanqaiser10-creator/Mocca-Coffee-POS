import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { Coffee } from 'lucide-react';
import Loading from '../../components/Loading';
import MenuImage from '../../components/MenuImage';
import { formatPKR } from '../../utils/currency';

const apiBase = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api`
  : '/api';

export default function DigitalMenu() {
  const { tableNumber } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeCat, setActiveCat] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    axios
      .get(`${apiBase}/digital-menu/t/${tableNumber}`, { timeout: 30000 })
      .then((res) => {
        if (cancelled) return;
        const payload = res.data.data;
        setData(payload);
        const firstWithItems = (payload.categories || []).find((c) => c.items?.length);
        setActiveCat(firstWithItems?.id || payload.categories?.[0]?.id || '');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.response?.data?.message || err.message || 'Menu unavailable');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tableNumber]);

  if (loading) {
    return (
      <div className="digital-menu-page">
        <Loading label="Loading menu..." />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="digital-menu-page">
        <div className="panel" style={{ maxWidth: 420, margin: '2rem auto', textAlign: 'center' }}>
          <Coffee size={28} />
          <h3 style={{ marginTop: '0.75rem' }}>Menu unavailable</h3>
          <p style={{ color: 'var(--muted)' }}>{error || 'Table not found'}</p>
        </div>
      </div>
    );
  }

  const categories = (data.categories || []).filter((c) => (c.items || []).length > 0);
  const active = categories.find((c) => c.id === activeCat) || categories[0];

  return (
    <div className="digital-menu-page">
      <header className="digital-menu-hero">
        <div className="digital-menu-brand">
          <Coffee size={22} />
          <div>
            <strong>MOCCA</strong>
            <p>{data.table?.name || `Table ${tableNumber}`}</p>
          </div>
        </div>
      </header>

      <nav className="digital-menu-cats" aria-label="Categories">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`period-tab ${active?.id === cat.id ? 'active' : ''}`}
            onClick={() => setActiveCat(cat.id)}
          >
            {cat.name}
          </button>
        ))}
      </nav>

      <main className="digital-menu-list">
        {!active ? (
          <div className="empty-state">No items on the menu yet</div>
        ) : (
          <>
            <h2>{active.name}</h2>
            {active.description ? <p className="digital-menu-cat-desc">{active.description}</p> : null}
            <div className="digital-menu-items">
              {(active.items || []).map((item) => (
                <article key={item.id} className="digital-menu-item">
                  <div className="digital-menu-thumb">
                    {item.image_url ? (
                      <MenuImage src={item.image_url} alt={item.name} />
                    ) : (
                      <span className="placeholder">
                        <Coffee size={20} />
                      </span>
                    )}
                  </div>
                  <div className="digital-menu-item-body">
                    <div className="digital-menu-item-top">
                      <h3>{item.name}</h3>
                      <strong>{formatPKR(item.display_price ?? item.price)}</strong>
                    </div>
                    {item.description ? <p>{item.description}</p> : null}
                    {item.has_sizes && item.sizes?.length ? (
                      <ul className="digital-menu-sizes">
                        {item.sizes.map((s) => (
                          <li key={s.id}>
                            <span>{s.size_name}</span>
                            <span>{formatPKR(s.price)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </main>

      <footer className="digital-menu-footer">Powered by Mocca POS</footer>
    </div>
  );
}
