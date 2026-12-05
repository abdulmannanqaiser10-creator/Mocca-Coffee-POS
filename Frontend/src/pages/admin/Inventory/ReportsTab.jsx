import { useState } from 'react';
import { Download } from 'lucide-react';
import api from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import Loading from '../../../components/Loading';
import { formatPKR } from '../../../utils/currency';
import { downloadCsv } from './utils';

const REPORTS = [
  { id: 'currentStock', label: 'Current stock' },
  { id: 'lowStock', label: 'Low stock' },
  { id: 'movements', label: 'Movements' },
  { id: 'valuation', label: 'Valuation' },
];

export default function ReportsTab() {
  const [type, setType] = useState('currentStock');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState([]);
  const [totalValuation, setTotalValuation] = useState(null);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  async function run() {
    setLoading(true);
    try {
      const params = {};
      if (type === 'movements') {
        if (from) params.from = from;
        if (to) params.to = to;
      }
      const { data } = await api.get(`/ingredients/reports/${type}`, { params });
      setRows(data.data || []);
      setTotalValuation(data.total_valuation ?? null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  function exportCsv() {
    if (!rows.length) {
      toast.info('Run a report first');
      return;
    }
    const keys = Object.keys(rows[0]);
    downloadCsv(
      `inventory-${type}-${new Date().toISOString().slice(0, 10)}.csv`,
      rows,
      keys.map((k) => ({ label: k, key: k }))
    );
  }

  const columns = rows[0] ? Object.keys(rows[0]) : [];

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Inventory reports</h3>
          <p>Stock, movements and valuation exports</p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            <Download size={16} /> CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={run} disabled={loading}>
            {loading ? 'Loading...' : 'Run report'}
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <select value={type} onChange={(e) => setType(e.target.value)}>
          {REPORTS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        {type === 'movements' && (
          <>
            <label>
              From
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              To
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </>
        )}
      </div>

      {totalValuation != null && (
        <div className="stat-card" style={{ maxWidth: 280 }}>
          <p>Total valuation</p>
          <h3>{formatPKR(totalValuation)}</h3>
        </div>
      )}

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <tr key={idx}>
                  {columns.map((c) => (
                    <td key={c}>
                      {c.includes('value') || c.includes('cost') || c === 'unit_cost'
                        ? formatPKR(row[c] || 0)
                        : c === 'created_at' && row[c]
                          ? new Date(row[c]).toLocaleString()
                          : String(row[c] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={Math.max(columns.length, 1)} className="empty-state">
                    Run a report to see results
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
