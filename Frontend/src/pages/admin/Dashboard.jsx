import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  ShoppingBag,
  TriangleAlert,
  UtensilsCrossed,
  Coffee,
  Users,
  TrendingUp,
  CalendarDays,
  Wallet,
  Package,
  ChefHat,
  Ban,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loading from '../../components/Loading';
import { formatPKR } from '../../utils/currency';

const PERIODS = [
  { id: 'day', label: 'Daily' },
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
  { id: 'year', label: 'Yearly' },
];

const CHART_COLORS = ['#6b4632', '#c89b4a', '#d4a017', '#3d2619', '#a67c52', '#8b5e3c'];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      {payload.map((p) => (
        <div key={p.dataKey}>
          <span>{p.name}: </span>
          {p.dataKey === 'revenue' || p.name?.toLowerCase().includes('revenue')
            ? formatPKR(p.value)
            : p.value}
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [invSummary, setInvSummary] = useState(null);
  const [recipeSummary, setRecipeSummary] = useState(null);
  const [period, setPeriod] = useState('week');
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  function loadExtras() {
    return Promise.all([
      api.get('/ingredients/summary').then((res) => setInvSummary(res.data.data)).catch(() => {}),
      api.get('/recipes/summary').then((res) => setRecipeSummary(res.data.data)).catch(() => {}),
    ]);
  }

  function loadDashboard(showSpinner = true) {
    if (showSpinner) setLoading(true);
    return Promise.all([
      api.get('/reports/dashboard', { params: { period } }).then((res) => setData(res.data.data)),
      loadExtras(),
    ])
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.get('/reports/dashboard', { params: { period } }),
      api.get('/ingredients/summary').catch(() => null),
      api.get('/recipes/summary').catch(() => null),
    ])
      .then(([dashRes, invRes, recipeRes]) => {
        if (cancelled) return;
        setData(dashRes.data.data);
        if (invRes) setInvSummary(invRes.data.data);
        if (recipeRes) setRecipeSummary(recipeRes.data.data);
      })
      .catch((err) => {
        if (!cancelled) toast.error(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // Auto-refresh dashboard without full page reload
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') {
        api
          .get('/reports/dashboard', { params: { period } })
          .then((res) => {
            if (!cancelled) setData(res.data.data);
          })
          .catch(() => {});
        loadExtras();
      }
    }, 15000);

    function onFocus() {
      loadDashboard(false);
    }
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      clearInterval(poll);
      window.removeEventListener('focus', onFocus);
    };
  }, [period]);

  const periodLabel = PERIODS.find((p) => p.id === period)?.label || 'Weekly';

  const cards = useMemo(() => {
    if (!data) return [];
    const extra = [];
    if (invSummary) {
      extra.push(
        { label: 'Inventory Value', value: formatPKR(invSummary.valuation || 0), icon: Package },
        { label: 'Ingredient Low', value: invSummary.low ?? 0, icon: TriangleAlert },
        { label: 'Ingredient Out', value: invSummary.out ?? 0, icon: Ban }
      );
    }
    if (recipeSummary) {
      extra.push({
        label: 'Recipes',
        value: `${recipeSummary.active_recipes ?? 0}/${recipeSummary.total_recipes ?? 0}`,
        icon: ChefHat,
      });
    }
    return [
      { label: `${periodLabel} Revenue`, value: formatPKR(data.periodRevenue || 0), icon: Banknote },
      { label: `${periodLabel} Orders`, value: data.periodOrders || 0, icon: ShoppingBag },
      { label: 'Avg Ticket', value: formatPKR(data.periodAvgTicket || 0), icon: TrendingUp },
      { label: 'Total Expenses', value: formatPKR(data.totalExpenses || 0), icon: Wallet },
      { label: "Today's Revenue", value: formatPKR(data.todayRevenue || 0), icon: CalendarDays },
      { label: 'Active Menu', value: data.activeMenuItems || 0, icon: UtensilsCrossed },
      { label: 'Customers', value: data.customers || 0, icon: Users },
      { label: 'Low Stock Alerts', value: data.lowStockCount || 0, icon: TriangleAlert },
      { label: 'Year Revenue', value: formatPKR(data.yearRevenue || 0), icon: Coffee },
      ...extra,
    ];
  }, [data, periodLabel, invSummary, recipeSummary]);

  if (loading && !data) return <Loading variant="skeleton" />;
  if (!data) return null;

  const paymentData = (data.paymentMix || []).map((p) => ({
    name: (p.payment_method || 'other').replace(/_/g, ' '),
    value: Number(p.revenue) || 0,
    orders: p.orders,
  }));

  return (
    <div className="stack-lg">
      <div
        className="dash-hero"
        style={{
          backgroundImage:
            "linear-gradient(120deg, rgba(26,18,14,.82), rgba(107,70,50,.5)), url('https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1400&h=500&fit=crop')",
        }}
      >
        <div className="dash-hero-row">
          <div>
            <p>
              <Coffee size={14} style={{ display: 'inline', marginRight: 6 }} />
              Mocca operations overview
            </p>
            <h3>Premium coffee sales at a glance</h3>
          </div>
          <div className="period-tabs" role="tablist" aria-label="Sales period">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={period === p.id}
                className={`period-tab ${period === p.id ? 'active' : ''}`}
                onClick={() => setPeriod(p.id)}
                disabled={loading}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="stat-grid dash-stats">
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

      <div className="snapshot-row">
        <div className="snapshot-chip">
          <span>Week</span>
          <strong>
            {formatPKR(data.weekRevenue)} · {data.weekOrders} orders
          </strong>
        </div>
        <div className="snapshot-chip">
          <span>Month</span>
          <strong>
            {formatPKR(data.monthRevenue)} · {data.monthOrders} orders
          </strong>
        </div>
        <div className="snapshot-chip">
          <span>Year</span>
          <strong>
            {formatPKR(data.yearRevenue)} · {data.yearOrders} orders
          </strong>
        </div>
      </div>

      <div className="two-col">
        <section className="panel chart-panel">
          <div className="panel-head">
            <h3>{periodLabel} sales & orders</h3>
            <small>Live database · {data.periodRange?.bucket || 'day'} buckets</small>
          </div>
          <div className="chart-box">
            {(data.salesTrend || []).length ? (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={data.salesTrend}>
                  <defs>
                    <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#c89b4a" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#c89b4a" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eadfce" />
                  <XAxis dataKey="label" tick={{ fill: '#74665b', fontSize: 11 }} />
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: '#74665b', fontSize: 11 }}
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)}
                  />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: '#74665b', fontSize: 11 }} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#6b4632"
                    fill="url(#revFill)"
                    strokeWidth={2.5}
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="orders"
                    name="Orders"
                    stroke="#d4a017"
                    fill="transparent"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="empty-state">No sales in this period yet</div>
            )}
          </div>
        </section>

        <section className="panel chart-panel">
          <div className="panel-head">
            <h3>Payment mix</h3>
            <small>{periodLabel} revenue share</small>
          </div>
          <div className="chart-box">
            {paymentData.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={paymentData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={95}
                    paddingAngle={3}
                  >
                    {paymentData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatPKR(v)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="empty-state">No payments yet</div>
            )}
          </div>
        </section>
      </div>

      <div className="two-col">
        <section className="panel chart-panel">
          <div className="panel-head">
            <h3>Top-selling products</h3>
            <small>{periodLabel} by quantity</small>
          </div>
          <div className="chart-box">
            {(data.topItems || []).length ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.topItems} layout="vertical" margin={{ left: 8, right: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eadfce" horizontal={false} />
                  <XAxis type="number" tick={{ fill: '#74665b', fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="item_name"
                    width={110}
                    tick={{ fill: '#74665b', fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(v, name) =>
                      name === 'revenue' ? formatPKR(v) : v
                    }
                  />
                  <Bar dataKey="qty" name="Qty" fill="#6b4632" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="empty-state">No product sales yet</div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>Product revenue</h3>
            <small>Top performers</small>
          </div>
          <ul className="simple-list">
            {(data.topItems || []).map((item) => (
              <li key={item.item_name}>
                <span>{item.item_name}</span>
                <strong>
                  {item.qty} · {formatPKR(item.revenue)}
                </strong>
              </li>
            ))}
            {!data.topItems?.length && <li className="empty-state">No sales data</li>}
          </ul>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3>Recent orders</h3>
          <small>Latest completed activity</small>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Cashier</th>
                <th>Payment</th>
                <th>Total</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {(data.recentOrders || []).map((o) => (
                <tr key={o.id}>
                  <td>{o.order_number}</td>
                  <td>{o.customer_name || 'Walk-in'}</td>
                  <td>{o.cashier_name || '—'}</td>
                  <td className="capitalize">{o.payment_method}</td>
                  <td>{formatPKR(o.total)}</td>
                  <td>{new Date(o.created_at).toLocaleString()}</td>
                </tr>
              ))}
              {!data.recentOrders?.length && (
                <tr>
                  <td colSpan={6} className="empty-state">
                    No orders yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
