import { useEffect, useState } from 'react';
import { Plus, Printer, Search } from 'lucide-react';
import api from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import Modal from '../../../components/Modal';
import Loading from '../../../components/Loading';
import { formatPKR } from '../../../utils/currency';
import { INGREDIENT_UNITS } from './utils';

const emptyLine = () => ({ ingredient_id: '', quantity: '', unit: 'kg', unit_cost: '' });

export default function PurchasesTab() {
  const [rows, setRows] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState({
    supplier_id: '',
    invoice_number: '',
    purchase_date: '',
    notes: '',
    items: [emptyLine()],
  });
  const [poPreview, setPoPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load(opts = {}) {
    setLoading(true);
    try {
      const params = {};
      const q = opts.search ?? search;
      const st = opts.status ?? status;
      if (q.trim()) params.search = q.trim();
      if (st) params.status = st;
      const [poRes, supRes, ingRes] = await Promise.all([
        api.get('/purchases', { params }),
        api.get('/suppliers'),
        api.get('/ingredients', { params: { limit: 100 } }),
      ]);
      setRows(poRes.data.data || []);
      setSuppliers(supRes.data.data || []);
      setIngredients(ingRes.data.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status]);

  async function openCreate() {
    try {
      const { data } = await api.get('/purchases/next-po-number');
      setPoPreview(data.data?.po_number || '');
    } catch {
      setPoPreview('');
    }
    setForm({
      supplier_id: '',
      invoice_number: '',
      purchase_date: new Date().toISOString().slice(0, 10),
      notes: '',
      items: [emptyLine()],
    });
    setOpen(true);
  }

  function updateLine(idx, patch) {
    setForm((prev) => {
      const items = [...prev.items];
      items[idx] = { ...items[idx], ...patch };
      return { ...prev, items };
    });
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    const items = form.items
      .filter((l) => l.ingredient_id && Number(l.quantity) > 0)
      .map((l) => ({
        ingredient_id: l.ingredient_id,
        quantity: Number(l.quantity),
        unit: l.unit,
        unit_cost: Number(l.unit_cost || 0),
      }));
    if (!items.length) {
      toast.error('Add at least one line');
      return;
    }
    setSaving(true);
    try {
      await api.post('/purchases', {
        supplier_id: form.supplier_id || null,
        invoice_number: form.invoice_number || null,
        purchase_date: form.purchase_date || null,
        notes: form.notes || null,
        items,
      });
      toast.success('Purchase order created');
      setOpen(false);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(row) {
    try {
      const { data } = await api.get(`/purchases/${row.id}`);
      setDetail(data.data);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function act(id, action) {
    const labels = { send: 'Send', receive: 'Receive', cancel: 'Cancel' };
    if (!confirm(`${labels[action]} this purchase order?`)) return;
    try {
      const { data } = await api.post(`/purchases/${id}/${action}`);
      toast.success(data.message || 'Updated');
      setDetail(data.data);
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  function printPo(po) {
    if (!po) return;
    const win = window.open('', '_blank', 'noopener,noreferrer,width=720,height=900');
    if (!win) {
      toast.error('Popup blocked');
      return;
    }
    const lines = (po.items || [])
      .map(
        (i) =>
          `<tr><td>${i.ingredient_name || ''}</td><td>${i.quantity} ${i.unit}</td><td>${formatPKR(i.unit_cost)}</td><td>${formatPKR(i.line_total)}</td></tr>`
      )
      .join('');
    win.document.write(`<!doctype html><html><head><title>${po.po_number}</title>
      <style>body{font-family:system-ui;padding:24px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:8px;text-align:left}</style>
      </head><body>
      <h1>Purchase Order ${po.po_number}</h1>
      <p>Supplier: ${po.supplier_name || '—'}<br/>Date: ${po.purchase_date || '—'}<br/>Status: ${po.status}</p>
      <table><thead><tr><th>Item</th><th>Qty</th><th>Unit cost</th><th>Line</th></tr></thead>
      <tbody>${lines}</tbody></table>
      <p><strong>Total: ${formatPKR(po.total_amount || 0)}</strong></p>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  }

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Purchases</h3>
          <p>Create, send, receive and print purchase orders</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> New PO
        </button>
      </div>

      <div className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PO, invoice, supplier..."
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="Draft">Draft</option>
          <option value="Sent">Sent</option>
          <option value="Received">Received</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>PO #</th>
                <th>Supplier</th>
                <th>Date</th>
                <th>Status</th>
                <th>Lines</th>
                <th>Total</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.po_number}</strong>
                  </td>
                  <td>{row.supplier_name || '—'}</td>
                  <td>{row.purchase_date ? String(row.purchase_date).slice(0, 10) : '—'}</td>
                  <td>
                    <span className="badge ok">{row.status}</span>
                  </td>
                  <td>{row.line_count ?? 0}</td>
                  <td>{formatPKR(row.total_amount || 0)}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn btn-ghost" onClick={() => openDetail(row)}>
                        Open
                      </button>
                      {row.status === 'Draft' && (
                        <button type="button" className="btn btn-ghost" onClick={() => act(row.id, 'send')}>
                          Send
                        </button>
                      )}
                      {['Draft', 'Sent'].includes(row.status) && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => act(row.id, 'receive')}
                        >
                          Receive
                        </button>
                      )}
                      {!['Received', 'Cancelled'].includes(row.status) && (
                        <button
                          type="button"
                          className="btn btn-ghost danger-text"
                          onClick={() => act(row.id, 'cancel')}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={7} className="empty-state">
                    No purchase orders yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} title={`New purchase order${poPreview ? ` · ${poPreview}` : ''}`} onClose={() => setOpen(false)} wide>
        <form className="form-grid two" onSubmit={save}>
          <label>
            Supplier
            <select
              value={form.supplier_id}
              onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
            >
              <option value="">Optional</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Invoice #
            <input
              value={form.invoice_number}
              onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
            />
          </label>
          <label>
            Purchase date
            <input
              type="date"
              value={form.purchase_date}
              onChange={(e) => setForm({ ...form, purchase_date: e.target.value })}
            />
          </label>
          <label className="full">
            Notes
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </label>

          <div className="full">
            <div className="panel-head">
              <h4>Lines</h4>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setForm({ ...form, items: [...form.items, emptyLine()] })}
              >
                <Plus size={14} /> Line
              </button>
            </div>
            {form.items.map((line, idx) => (
              <div key={idx} className="form-grid two" style={{ marginBottom: '0.55rem' }}>
                <label className="full">
                  Ingredient
                  <select
                    required
                    value={line.ingredient_id}
                    onChange={(e) => {
                      const ing = ingredients.find((i) => i.id === e.target.value);
                      updateLine(idx, {
                        ingredient_id: e.target.value,
                        unit: ing?.unit || line.unit,
                        unit_cost: ing?.purchase_price ?? line.unit_cost,
                      });
                    }}
                  >
                    <option value="">Select...</option>
                    {ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Qty
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    required
                    value={line.quantity}
                    onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                  />
                </label>
                <label>
                  Unit
                  <select value={line.unit} onChange={(e) => updateLine(idx, { unit: e.target.value })}>
                    {INGREDIENT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Unit cost
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.unit_cost}
                    onChange={(e) => updateLine(idx, { unit_cost: e.target.value })}
                  />
                </label>
                {form.items.length > 1 && (
                  <div className="row-actions full">
                    <button
                      type="button"
                      className="btn btn-ghost danger-text"
                      onClick={() =>
                        setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })
                      }
                    >
                      Remove line
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="modal-actions full">
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Create Draft PO'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!detail}
        title={detail ? `PO ${detail.po_number}` : 'Purchase'}
        onClose={() => setDetail(null)}
        wide
      >
        {detail && (
          <div className="stack-lg">
            <p>
              Supplier: <strong>{detail.supplier_name || '—'}</strong> · Status:{' '}
              <span className="badge ok">{detail.status}</span>
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Qty</th>
                    <th>Unit cost</th>
                    <th>Line</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.items || []).map((i) => (
                    <tr key={i.id}>
                      <td>{i.ingredient_name}</td>
                      <td>
                        {i.quantity} {i.unit}
                      </td>
                      <td>{formatPKR(i.unit_cost)}</td>
                      <td>{formatPKR(i.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              <strong>Total: {formatPKR(detail.total_amount || 0)}</strong>
            </p>
            <div className="row-actions">
              <button type="button" className="btn btn-ghost" onClick={() => printPo(detail)}>
                <Printer size={14} /> Print
              </button>
              {detail.status === 'Draft' && (
                <button type="button" className="btn btn-primary" onClick={() => act(detail.id, 'send')}>
                  Send
                </button>
              )}
              {['Draft', 'Sent'].includes(detail.status) && (
                <button type="button" className="btn btn-primary" onClick={() => act(detail.id, 'receive')}>
                  Receive
                </button>
              )}
              {!['Received', 'Cancelled'].includes(detail.status) && (
                <button
                  type="button"
                  className="btn btn-ghost danger-text"
                  onClick={() => act(detail.id, 'cancel')}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
