import { useEffect, useState } from 'react';
import {
  Search,
  Package,
  TriangleAlert,
  Boxes,
  Ban,
  Plus,
  ArrowDownToLine,
  ArrowUpFromLine,
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';
import { formatPKR } from '../../utils/currency';

const emptyForm = {
  menu_item_id: '',
  quantity: 50,
  low_stock_threshold: 10,
  unit: 'pcs',
  purchase_price: '',
  supplier: '',
  expiry_date: '',
  delta: '',
  reason: 'manual_adjustment',
};

export default function Inventory() {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lowOnly, setLowOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('add');
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load(opts = {}) {
    const low = opts.low ?? lowOnly;
    const q = opts.search ?? search;
    setLoading(true);
    try {
      const params = {};
      if (low) params.low = 'true';
      if (q.trim()) params.search = q.trim();
      const [invRes, availRes] = await Promise.all([
        api.get('/inventory', { params }),
        api.get('/inventory/available-items'),
      ]);
      setRows(invRes.data.data || []);
      setSummary(invRes.data.summary || null);
      setMenuItems(availRes.data.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load({ search: '', low: false });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load({ search, low: lowOnly }), 280);
    return () => clearTimeout(t);
  }, [search]);

  function closeModal() {
    if (saving) return;
    setOpen(false);
    setSelected(null);
    setForm(emptyForm);
  }

  function openAdd() {
    const withoutInv = menuItems.filter((m) => !m.has_inventory);
    setMode('add');
    setSelected(null);
    setForm({
      ...emptyForm,
      menu_item_id: withoutInv[0]?.id || menuItems[0]?.id || '',
      quantity: 50,
      low_stock_threshold: 10,
    });
    setOpen(true);
  }

  function openEdit(row) {
    setMode('edit');
    setSelected(row);
    setForm({
      ...emptyForm,
      menu_item_id: row.menu_item_id,
      quantity: Number(row.quantity) || 0,
      low_stock_threshold: Number(row.low_stock_threshold) || 10,
      unit: row.unit || 'pcs',
      purchase_price: row.purchase_price ?? '',
      supplier: row.supplier || '',
      expiry_date: row.expiry_date ? String(row.expiry_date).slice(0, 10) : '',
    });
    setOpen(true);
  }

  function openStock(row, direction) {
    setMode(direction);
    setSelected(row);
    setForm({
      ...emptyForm,
      menu_item_id: row.menu_item_id,
      delta: '',
      reason: direction === 'in' ? 'restock' : 'stock_out',
    });
    setOpen(true);
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      if (mode === 'add') {
        if (!form.menu_item_id) {
          toast.error('Select a product');
          setSaving(false);
          return;
        }
        await api.post('/inventory', {
          menu_item_id: form.menu_item_id,
          quantity: Number(form.quantity),
          low_stock_threshold: Number(form.low_stock_threshold),
          unit: form.unit,
          purchase_price: Number(form.purchase_price || 0),
          supplier: form.supplier || null,
          expiry_date: form.expiry_date || null,
        });
        toast.success('Inventory added');
      } else if (mode === 'edit') {
        await api.put(`/inventory/${form.menu_item_id}`, {
          quantity: Number(form.quantity),
          low_stock_threshold: Number(form.low_stock_threshold),
          unit: form.unit,
          purchase_price: Number(form.purchase_price || 0),
          supplier: form.supplier || null,
          expiry_date: form.expiry_date || null,
        });
        toast.success('Inventory updated');
      } else {
        const amt = Number(form.delta);
        if (!amt || amt <= 0) {
          toast.error('Enter a valid quantity');
          setSaving(false);
          return;
        }
        await api.post('/inventory/adjust', {
          menu_item_id: form.menu_item_id,
          delta: mode === 'in' ? amt : -amt,
          reason: form.reason,
        });
        toast.success(mode === 'in' ? 'Stock in recorded' : 'Stock out recorded');
      }
      closeModal();
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(row) {
    if (!confirm(`Delete inventory for "${row.item_name}"?`)) return;
    try {
      await api.delete(`/inventory/${row.menu_item_id}`);
      toast.success('Inventory deleted');
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  const cards = [
    { label: 'Tracked SKUs', value: summary?.total_skus ?? '—', icon: Package },
    { label: 'Total units', value: summary?.total_units ?? '—', icon: Boxes },
    { label: 'Low stock', value: summary?.low_stock ?? '—', icon: TriangleAlert },
    { label: 'Out of stock', value: summary?.out_of_stock ?? '—', icon: Ban },
  ];

  const addable = menuItems.filter((m) => !m.has_inventory);
  const modalTitle =
    mode === 'add'
      ? 'Add Inventory'
      : mode === 'edit'
        ? `Edit · ${selected?.item_name || ''}`
        : mode === 'in'
          ? `Stock In · ${selected?.item_name || ''}`
          : `Stock Out · ${selected?.item_name || ''}`;

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Inventory</h3>
          <p>Stock levels, suppliers, alerts and stock movements</p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={() => load()}>
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Inventory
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

      <div className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item, supplier or category..."
          />
        </label>
        <label className="checkbox-row filter-check">
          <input
            type="checkbox"
            checked={lowOnly}
            onChange={(e) => {
              const next = e.target.checked;
              setLowOnly(next);
              load({ low: next, search });
            }}
          />
          Low stock only
        </label>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Qty</th>
                <th>Min</th>
                <th>Unit</th>
                <th>Purchase</th>
                <th>Supplier</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const qty = Number(row.quantity);
                const low = qty <= Number(row.low_stock_threshold);
                const out = qty <= 0;
                return (
                  <tr key={row.id} className={out ? 'row-danger' : low ? 'row-warn' : ''}>
                    <td>
                      <strong>{row.item_name}</strong>
                      {row.expiry_date ? (
                        <div>
                          <small>Exp {String(row.expiry_date).slice(0, 10)}</small>
                        </div>
                      ) : null}
                    </td>
                    <td>{row.category_name}</td>
                    <td>
                      {row.quantity} {row.unit}
                    </td>
                    <td>{row.low_stock_threshold}</td>
                    <td>{row.unit}</td>
                    <td>{formatPKR(row.purchase_price || 0)}</td>
                    <td>{row.supplier || '—'}</td>
                    <td>
                      <span className={`badge ${out ? 'off' : low ? 'warn' : 'ok'}`}>
                        {out ? 'Out' : low ? 'Low' : 'OK'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn btn-ghost" onClick={() => openEdit(row)}>
                          Edit
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={() => openStock(row, 'in')}>
                          <ArrowDownToLine size={14} /> In
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={() => openStock(row, 'out')}>
                          <ArrowUpFromLine size={14} /> Out
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost danger-text"
                          onClick={() => remove(row)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={9} className="empty-state">
                    No inventory records yet — click Add Inventory
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} title={modalTitle} onClose={closeModal} wide={mode === 'add' || mode === 'edit'}>
        <form className="form-grid two" onSubmit={save}>
          {mode === 'add' ? (
            <label className="full">
              Product / ingredient
              <select
                required
                value={form.menu_item_id}
                onChange={(e) => setForm({ ...form, menu_item_id: e.target.value })}
              >
                <option value="">Select menu item...</option>
                {addable.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.category_name} · {item.name}
                  </option>
                ))}
              </select>
              {!addable.length ? (
                <small className="field-hint">All active menu items already have inventory. Add a menu item first.</small>
              ) : null}
            </label>
          ) : mode === 'edit' ? (
            <label className="full">
              Product
              <input value={selected?.item_name || ''} disabled />
            </label>
          ) : (
            <label className="full">
              Current stock
              <input value={`${selected?.quantity ?? 0} ${selected?.unit || ''}`} disabled />
            </label>
          )}

          {mode === 'add' || mode === 'edit' ? (
            <>
              <label>
                Quantity
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                />
              </label>
              <label>
                Minimum stock level
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={form.low_stock_threshold}
                  onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
                />
              </label>
              <label>
                Unit
                <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                  <option value="pcs">pieces</option>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="L">litre</option>
                  <option value="ml">ml</option>
                  <option value="box">box</option>
                </select>
              </label>
              <label>
                Purchase price (PKR)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.purchase_price}
                  onChange={(e) => setForm({ ...form, purchase_price: e.target.value })}
                />
              </label>
              <label>
                Supplier
                <input
                  value={form.supplier}
                  onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                  placeholder="Optional"
                />
              </label>
              <label>
                Expiry date
                <input
                  type="date"
                  value={form.expiry_date}
                  onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                />
              </label>
            </>
          ) : (
            <label className="full">
              {mode === 'in' ? 'Stock in quantity' : 'Stock out quantity'}
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={form.delta}
                onChange={(e) => setForm({ ...form, delta: e.target.value })}
              />
            </label>
          )}

          <div className="modal-actions full">
            <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || (mode === 'add' && !addable.length)}>
              {saving
                ? 'Saving...'
                : mode === 'add'
                  ? 'Add Inventory'
                  : mode === 'edit'
                    ? 'Save Changes'
                    : mode === 'in'
                      ? 'Confirm Stock In'
                      : 'Confirm Stock Out'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
