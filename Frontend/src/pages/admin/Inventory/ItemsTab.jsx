import { useEffect, useState } from 'react';
import { Search, Plus, Download } from 'lucide-react';
import api from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import Modal from '../../../components/Modal';
import Loading from '../../../components/Loading';
import { formatPKR } from '../../../utils/currency';
import { downloadCsv, INGREDIENT_UNITS } from './utils';

const emptyForm = {
  name: '',
  category: '',
  sku: '',
  unit: 'kg',
  quantity: 0,
  min_stock: 0,
  purchase_price: '',
  selling_price: '',
  supplier_id: '',
  expiry_date: '',
  notes: '',
  is_active: true,
};

export default function ItemsTab() {
  const [rows, setRows] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [stock, setStock] = useState('');
  const [sort, setSort] = useState('name');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load(opts = {}) {
    const p = opts.page ?? page;
    setLoading(true);
    try {
      const params = {
        page: p,
        limit: 10,
        sort: opts.sort ?? sort,
        active: 'false',
      };
      const q = opts.search ?? search;
      const st = opts.stock ?? stock;
      if (q.trim()) params.search = q.trim();
      if (st) params.stock = st;
      const [listRes, supRes] = await Promise.all([
        api.get('/ingredients', { params }),
        api.get('/suppliers', { params: { active: 'false' } }),
      ]);
      setRows(listRes.data.data || []);
      setPagination(listRes.data.pagination || { page: p, totalPages: 1, total: 0 });
      setPage(listRes.data.pagination?.page || p);
      setSuppliers(supRes.data.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load({ page: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load({ page: 1 }), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, stock, sort]);

  function closeModal() {
    if (saving) return;
    setOpen(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(row) {
    setEditingId(row.id);
    setForm({
      name: row.name || '',
      category: row.category || '',
      sku: row.sku || '',
      unit: row.unit || 'pcs',
      quantity: row.quantity,
      min_stock: row.min_stock ?? 0,
      purchase_price: row.purchase_price ?? '',
      selling_price: row.selling_price ?? '',
      supplier_id: row.supplier_id || '',
      expiry_date: row.expiry_date ? String(row.expiry_date).slice(0, 10) : '',
      notes: row.notes || '',
      is_active: row.is_active !== false,
    });
    setOpen(true);
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    if (!form.name.trim()) {
      toast.error('Name is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim() || null,
        sku: form.sku.trim() || null,
        unit: form.unit,
        min_stock: Number(form.min_stock) || 0,
        purchase_price: Number(form.purchase_price || 0),
        selling_price: form.selling_price === '' ? null : Number(form.selling_price),
        supplier_id: form.supplier_id || null,
        expiry_date: form.expiry_date || null,
        notes: form.notes || null,
        is_active: !!form.is_active,
      };
      if (editingId) {
        await api.put(`/ingredients/${editingId}`, payload);
        toast.success('Ingredient updated');
      } else {
        await api.post('/ingredients', {
          ...payload,
          quantity: Number(form.quantity) || 0,
        });
        toast.success('Ingredient created');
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
    if (!confirm(`Delete "${row.name}"?`)) return;
    try {
      const { data } = await api.delete(`/ingredients/${row.id}`);
      toast.success(data.message || 'Deleted');
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  function exportCsv() {
    downloadCsv(
      `ingredients-${new Date().toISOString().slice(0, 10)}.csv`,
      rows,
      [
        { label: 'Name', key: 'name' },
        { label: 'SKU', key: 'sku' },
        { label: 'Category', key: 'category' },
        { label: 'Unit', key: 'unit' },
        { label: 'Qty', key: 'quantity' },
        { label: 'Min', key: 'min_stock' },
        { label: 'Purchase', key: 'purchase_price' },
        { label: 'Value', key: 'stock_value' },
        { label: 'Status', key: 'stock_status' },
        { label: 'Supplier', key: 'supplier_name' },
      ]
    );
  }

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Ingredients</h3>
          <p>CRUD, search, filter and export</p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            <Download size={16} /> CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add item
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, SKU, category..."
          />
        </label>
        <select value={stock} onChange={(e) => setStock(e.target.value)}>
          <option value="">All stock</option>
          <option value="ok">OK</option>
          <option value="low">Low</option>
          <option value="out">Out</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="name">Sort: Name</option>
          <option value="quantity">Qty ↑</option>
          <option value="quantity_desc">Qty ↓</option>
          <option value="value">Value</option>
          <option value="status">Status</option>
          <option value="updated">Updated</option>
        </select>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Category</th>
                <th>Qty</th>
                <th>Min</th>
                <th>Unit cost</th>
                <th>Value</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const status = row.stock_status || 'ok';
                return (
                  <tr
                    key={row.id}
                    className={status === 'out' ? 'row-danger' : status === 'low' ? 'row-warn' : ''}
                  >
                    <td>
                      <strong>{row.name}</strong>
                      {!row.is_active ? (
                        <div>
                          <small>Inactive</small>
                        </div>
                      ) : null}
                      {row.sku ? (
                        <div>
                          <small>{row.sku}</small>
                        </div>
                      ) : null}
                    </td>
                    <td>{row.category || '—'}</td>
                    <td>
                      {row.quantity} {row.unit}
                    </td>
                    <td>{row.min_stock}</td>
                    <td>{formatPKR(row.purchase_price || 0)}</td>
                    <td>{formatPKR(row.stock_value || 0)}</td>
                    <td>
                      <span
                        className={`badge ${status === 'ok' ? 'ok' : status === 'low' ? 'warn' : 'off'}`}
                      >
                        {status}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn btn-ghost" onClick={() => openEdit(row)}>
                          Edit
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
                  <td colSpan={8} className="empty-state">
                    No ingredients yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="row-actions">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={page <= 1}
          onClick={() => load({ page: page - 1 })}
        >
          Previous
        </button>
        <span>
          Page {pagination.page} / {pagination.totalPages} · {pagination.total}
        </span>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={page >= pagination.totalPages}
          onClick={() => load({ page: page + 1 })}
        >
          Next
        </button>
      </div>

      <Modal open={open} title={editingId ? 'Edit ingredient' : 'Add ingredient'} onClose={closeModal} wide>
        <form className="form-grid two" onSubmit={save}>
          <label>
            Name
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            Category
            <input
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            />
          </label>
          <label>
            SKU
            <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          </label>
          <label>
            Unit
            <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
              {INGREDIENT_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
          {!editingId && (
            <label>
              Opening qty
              <input
                type="number"
                min="0"
                step="any"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
            </label>
          )}
          <label>
            Min stock
            <input
              type="number"
              min="0"
              step="any"
              value={form.min_stock}
              onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
            />
          </label>
          <label>
            Purchase price
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.purchase_price}
              onChange={(e) => setForm({ ...form, purchase_price: e.target.value })}
            />
          </label>
          <label>
            Selling price
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.selling_price}
              onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
            />
          </label>
          <label>
            Supplier
            <select
              value={form.supplier_id}
              onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
            >
              <option value="">None</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Expiry
            <input
              type="date"
              value={form.expiry_date}
              onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
            />
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Active
          </label>
          <label className="full">
            Notes
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </label>
          {editingId && (
            <p className="full field-hint">
              Quantity changes only via Stock In / Stock Out or Purchases.
            </p>
          )}
          <div className="modal-actions full">
            <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Save' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
