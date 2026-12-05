import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Package,
  TriangleAlert,
  Ban,
  Banknote,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import Loading from '../../../components/Loading';
import { formatPKR } from '../../../utils/currency';
import { aggregateMonthlyMoves, playAlertBeep } from './utils';

const CHART_COLORS = ['#6b4632', '#c89b4a', '#d4a017'];

export default function DashboardTab() {
  const [summary, setSummary] = useState(null);
  const [lowRows, setLowRows] = useState([]);
  const [outRows, setOutRows] = useState([]);
  const [chartData, setChartData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [soundOn, setSoundOn] = useState(() => {
    try {
      return localStorage.getItem('mocca_inv_sound') !== 'off';
    } catch {
      return true;
    }
  });
  const knownAlerts = useRef(new Set());
  const primed = useRef(false);
  const toast = useToast();

  async function load(quiet = false) {
    if (!quiet) setLoading(true);
    try {
      const from = new Date();
      from.setMonth(from.getMonth() - 6);
      const fromStr = from.toISOString().slice(0, 10);

      const [sumRes, lowRes, outRes, moveRes] = await Promise.all([
        api.get('/ingredients/summary'),
        api.get('/ingredients', { params: { stock: 'low', limit: 20, sort: 'quantity' } }),
        api.get('/ingredients', { params: { stock: 'out', limit: 20, sort: 'name' } }),
        api.get('/ingredients/movements', { params: { from: fromStr, limit: 100 } }),
      ]);

      setSummary(sumRes.data.data || null);
      setLowRows(lowRes.data.data || []);
      setOutRows(outRes.data.data || []);

      // Fetch more pages of movements if needed for chart (best-effort)
      let moves = moveRes.data.data || [];
      const totalPages = moveRes.data.pagination?.totalPages || 1;
      if (totalPages > 1) {
        const extra = await Promise.all(
          Array.from({ length: Math.min(totalPages - 1, 4) }, (_, i) =>
            api.get('/ingredients/movements', {
              params: { from: fromStr, limit: 100, page: i + 2 },
            })
          )
        );
        for (const res of extra) moves = moves.concat(res.data.data || []);
      }
      setChartData(aggregateMonthlyMoves(moves));

      const alertKeys = [
        ...(lowRes.data.data || []).map((r) => `low:${r.id}`),
        ...(outRes.data.data || []).map((r) => `out:${r.id}`),
      ];
      if (!primed.current) {
        knownAlerts.current = new Set(alertKeys);
        primed.current = true;
      } else {
        const fresh = alertKeys.filter((k) => !knownAlerts.current.has(k));
        if (fresh.length) {
          const msg = `${fresh.length} new stock alert(s)`;
          toast.info(msg);
          if (soundOn) playAlertBeep();
          fresh.forEach((k) => knownAlerts.current.add(k));
        }
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') load(true);
    }, 20000);
    return () => clearInterval(poll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundOn]);

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    try {
      localStorage.setItem('mocca_inv_sound', next ? 'on' : 'off');
    } catch {
      /* ignore */
    }
  }

  async function buildRecipes() {
    if (!confirm('Build estimated recipes for menu items missing recipes?')) return;
    setBuilding(true);
    try {
      const { data } = await api.post('/inventory/build-recipes', { only_missing: true });
      toast.success(data.message || `Built ${data.data?.created_count || 0} recipe(s)`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBuilding(false);
    }
  }

  const pieData = useMemo(() => {
    if (!summary?.status_counts) return [];
    return [
      { name: 'OK', value: summary.status_counts.ok || 0 },
      { name: 'Low', value: summary.status_counts.low || 0 },
      { name: 'Out', value: summary.status_counts.out || 0 },
    ].filter((d) => d.value > 0);
  }, [summary]);

  const cards = [
    { label: 'Active items', value: summary?.active_count ?? '—', icon: Package },
    { label: 'Valuation', value: formatPKR(summary?.valuation || 0), icon: Banknote },
    { label: 'Low stock', value: summary?.low ?? '—', icon: TriangleAlert },
    { label: 'Out of stock', value: summary?.out ?? '—', icon: Ban },
  ];

  if (loading && !summary) return <Loading />;

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Inventory dashboard</h3>
          <p>Ingredient stock health, valuation and alerts</p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={toggleSound}>
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            {soundOn ? 'Alerts on' : 'Alerts off'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => load()} disabled={loading}>
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={buildRecipes} disabled={building}>
            <Wand2 size={16} /> {building ? 'Building...' : 'Build Recipes From Menu'}
          </button>
        </div>
      </div>

      <div className="stat-grid">
        {cards.map(({ label, value, icon: Icon }) => (
          <div key={label} className="stat-card">
            <div className="stat-icon">
              <Icon size={20} />
            </div>
            <div>
              <p>{label}</p>
              <h3>{value}</h3>
            </div>
          </div>
        ))}
      </div>

      <div className="two-col">
        <section className="panel chart-panel">
          <div className="panel-head">
            <h3>Stock status</h3>
            <small>Active ingredients</small>
          </div>
          <div className="chart-box">
            {pieData.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90}>
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="empty-state">No ingredient data</div>
            )}
          </div>
        </section>

        <section className="panel chart-panel">
          <div className="panel-head">
            <h3>Stock in vs out</h3>
            <small>Last 6 months</small>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eadfce" />
                <XAxis dataKey="label" tick={{ fill: '#74665b', fontSize: 11 }} />
                <YAxis tick={{ fill: '#74665b', fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="in" name="Stock in" fill="#6b4632" radius={[6, 6, 0, 0]} />
                <Bar dataKey="out" name="Stock out" fill="#c89b4a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <h3>Low stock</h3>
            <small>{lowRows.length} items</small>
          </div>
          <ul className="simple-list">
            {lowRows.map((r) => (
              <li key={r.id}>
                <span>{r.name}</span>
                <strong>
                  {r.quantity} {r.unit} / min {r.min_stock}
                </strong>
              </li>
            ))}
            {!lowRows.length && <li className="empty-state">No low stock items</li>}
          </ul>
        </section>
        <section className="panel">
          <div className="panel-head">
            <h3>Out of stock</h3>
            <small>{outRows.length} items</small>
          </div>
          <ul className="simple-list">
            {outRows.map((r) => (
              <li key={r.id}>
                <span>{r.name}</span>
                <strong className="danger-text">0 {r.unit}</strong>
              </li>
            ))}
            {!outRows.length && <li className="empty-state">No out-of-stock items</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
