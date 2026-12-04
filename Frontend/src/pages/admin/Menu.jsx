import { useEffect, useState } from 'react';
import { Plus, Trash2, Search } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';
import { formatPKR, CURRENCY_SYMBOL } from '../../utils/currency';

const empty = {
  category_id: '',
  name: '',
  description: '',
  price: '',
  image_url: '',
  sku: '',
  is_active: true,
  track_inventory: true,
  stock_quantity: 50,
  low_stock_threshold: 10,
  unit: 'pcs',
  sizes: [{ size_name: 'Regular', price: '' }],
};

export default function Menu() {
  const [rows, setRows] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const toast = useToast();

  async function load(opts = {}) {
    const q = opts.search ?? search;
    const cat = opts.category_id ?? categoryFilter;
    const quiet = opts.quiet === true;
    if (!quiet) setLoading(true);
    try {
      const params = {};
      if (q.trim()) params.search = q.trim();
      if (cat) params.category_id = cat;
      const [menuRes, catRes] = await Promise.all([
        api.get('/menu', { params }),
        api.get('/categories'),
      ]);
      let items = menuRes.data.data || [];
      const status = opts.status ?? statusFilter;
      if (status === 'active') items = items.filter((r) => r.is_active);
      if (status === 'inactive') items = items.filter((r) => !r.is_active);
      setRows(items);
      setCategories(catRes.data.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  }

  useEffect(() => {
    load({ search: '', category_id: '', status: 'all' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load({ quiet: true }), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, categoryFilter, statusFilter]);

  function closeModal() {
    if (saving) return;
    setOpen(false);
    setEditingId(null);
    setForm(empty);
  }

  function openCreate() {
    const activeCats = categories.filter((c) => c.is_active);
    if (!activeCats.length && !categories.length) {
      toast.error('Create a category first before adding menu items');
      return;
    }
    setEditingId(null);
    setForm({
      ...empty,
      category_id: activeCats[0]?.id || categories[0]?.id || '',
      price: '',
      sizes: [{ size_name: 'Regular', price: '' }],
    });
    setOpen(true);
  }

  function formFromItem(item) {
    const sizes = (item.sizes || []).map((s) => ({
      id: s.id,
      size_name: s.size_name,
      price: String(s.price ?? ''),
      sort_order: Number(s.sort_order) || 0,
    }));
    return {
      category_id: item.category_id || '',
      name: item.name || '',
      description: item.description || '',
      price: item.price != null ? String(item.price) : '',
      image_url: item.image_url || '',
      sku: item.sku || '',
      is_active: !!item.is_active,
      track_inventory: !!item.track_inventory,
      stock_quantity: Number(item.stock_quantity ?? 0),
      low_stock_threshold: Number(item.low_stock_threshold ?? 10),
      unit: item.unit || 'pcs',
      sizes: sizes.length
        ? sizes
        : [{ size_name: 'Regular', price: String(item.price ?? item.display_price ?? '') }],
    };
  }

  async function openEdit(row) {
    if (!row?.id) {
      toast.error('Could not open this menu item');
      return;
    }
    // Open immediately with list row data so Edit always shows a form,
    // then refresh from GET /menu/:id when available.
    setEditingId(row.id);
    setForm(formFromItem(row));
    setOpen(true);

    try {
      const { data } = await api.get(`/menu/${row.id}`);
      const item = data?.data;
      if (!item || item.id !== row.id) return;
      setEditingId(item.id);
      setForm(formFromItem(item));
    } catch (err) {
      toast.error(err.message || 'Could not refresh menu item details');
    }
  }

  function updateSize(index, patch) {
    setForm((prev) => ({
      ...prev,
      sizes: prev.sizes.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }));
  }

  function addSize() {
    setForm((prev) => ({
      ...prev,
      sizes: [...prev.sizes, { size_name: '', price: '' }],
    }));
  }

  function removeSize(index) {
    setForm((prev) => ({
      ...prev,
      sizes: prev.sizes.filter((_, i) => i !== index),
    }));
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    if (!form.name.trim()) {
      toast.error('Item name is required');
      return;
    }
    if (!form.category_id) {
      toast.error('Select a category');
      return;
    }
    const sizes = (form.sizes || [])
      .map((s, i) => ({
        id: s.id,
        size_name: String(s.size_name || '').trim(),
        price: Number(s.price),
        sort_order: i + 1,
      }))
      .filter((s) => s.size_name);

    if (!sizes.length) {
      toast.error('Add at least one size with a price');
      return;
    }
    if (sizes.some((s) => Number.isNaN(s.price) || s.price < 0)) {
      toast.error('Each size needs a valid PKR price');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        price: Math.min(...sizes.map((s) => s.price)),
        stock_quantity: Number(form.stock_quantity),
        low_stock_threshold: Number(form.low_stock_threshold),
        sizes,
      };
      if (editingId) {
        await api.put(`/menu/${editingId}`, payload);
        toast.success('Menu item updated');
      } else {
        await api.post('/menu', payload);
        toast.success('Menu item created');
      }
      closeModal();
      await load({ quiet: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(id) {
    if (!confirm('Deactivate this menu item?')) return;
    try {
      await api.delete(`/menu/${id}`);
      toast.success('Menu item deactivated');
      await load({ quiet: true });
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function reactivate(row) {
    try {
      await api.put(`/menu/${row.id}`, { is_active: true });
      toast.success('Menu item activated');
      await load({ quiet: true });
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Menu Management</h3>
          <p>Manage Mocca items, sizes and PKR prices for POS</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Add Item
        </button>
      </div>

      <div className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search menu items..."
            aria-label="Search menu"
          />
        </label>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Category filter"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Status filter"
        >
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>Sizes / Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="table-user">
                      <img
                        src={
                          row.image_url ||
                          'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=80&h=80&fit=crop'
                        }
                        alt=""
                      />
                      <div>
                        <strong>{row.name}</strong>
                        <small>{row.description}</small>
                      </div>
                    </div>
                  </td>
                  <td>{row.category_name}</td>
                  <td>
                    {(row.sizes || []).length ? (
                      <div className="size-chips">
                        {row.sizes.map((s) => (
                          <span key={s.id} className="size-chip">
                            {s.size_name}: {formatPKR(s.price)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      formatPKR(row.price)
                    )}
                  </td>
                  <td>{row.track_inventory ? `${row.stock_quantity} ${row.unit}` : '—'}</td>
                  <td>
                    <span className={`badge ${row.is_active ? 'ok' : 'off'}`}>
                      {row.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openEdit(row);
                        }}
                      >
                        Edit
                      </button>
                      {row.is_active ? (
                        <button
                          type="button"
                          className="btn btn-ghost danger-text"
                          onClick={() => deactivate(row.id)}
                        >
                          Deactivate
                        </button>
                      ) : (
                        <button type="button" className="btn btn-ghost" onClick={() => reactivate(row)}>
                          Activate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={6} className="empty-state">
                    No menu items match your filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={open}
        title={editingId ? 'Edit Menu Item' : 'New Menu Item'}
        onClose={closeModal}
        wide
      >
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
            <select
              required
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            >
              <option value="">Select...</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="full">
            Description
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>
          <label>
            Base price ({CURRENCY_SYMBOL})
            <input
              type="number"
              min="0"
              step="1"
              placeholder="e.g. 110"
              value={form.price}
              onChange={(e) => {
                const price = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  price,
                  sizes: prev.sizes.length
                    ? prev.sizes.map((s, i) => (i === 0 ? { ...s, price } : s))
                    : [{ size_name: 'Regular', price }],
                }));
              }}
            />
          </label>
          <label>
            Image URL
            <input
              value={form.image_url}
              onChange={(e) => setForm({ ...form, image_url: e.target.value })}
              placeholder="Optional image link"
            />
          </label>
          <label>
            SKU
            <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          </label>

          <div className="full size-editor">
            <div className="row-between">
              <strong>Sizes & prices ({CURRENCY_SYMBOL})</strong>
              <button type="button" className="btn btn-ghost" onClick={addSize}>
                <Plus size={14} /> Add size
              </button>
            </div>
            {form.sizes.map((size, index) => (
              <div key={size.id || index} className="size-editor-row">
                <input
                  required
                  placeholder="Size name (Regular, Large...)"
                  value={size.size_name}
                  onChange={(e) => updateSize(index, { size_name: e.target.value })}
                />
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Price"
                  value={size.price}
                  onChange={(e) => updateSize(index, { price: e.target.value })}
                />
                <button
                  type="button"
                  className="icon-btn soft"
                  onClick={() => removeSize(index)}
                  disabled={form.sizes.length <= 1}
                  aria-label="Remove size"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>

          <label>
            Stock quantity
            <input
              type="number"
              min="0"
              value={form.stock_quantity}
              onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
            />
          </label>
          <label>
            Low stock threshold
            <input
              type="number"
              min="0"
              value={form.low_stock_threshold}
              onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
            />
          </label>
          <label>
            Unit
            <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
              <option value="pcs">pcs</option>
              <option value="kg">kg</option>
              <option value="g">g</option>
              <option value="L">L</option>
              <option value="ml">ml</option>
              <option value="box">box</option>
            </select>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.track_inventory}
              onChange={(e) => setForm({ ...form, track_inventory: e.target.checked })}
            />
            Track inventory
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Active on POS
          </label>
          <div className="modal-actions full">
            <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Update Item' : 'Save Item'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
