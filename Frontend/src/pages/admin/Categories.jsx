import { useEffect, useMemo, useState } from 'react';
import { Search, Plus } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';

const empty = {
  name: '',
  description: '',
  image_url: '',
  sort_order: 0,
  is_active: true,
};

export default function Categories() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const toast = useToast();

  async function load(query = search) {
    setLoading(true);
    try {
      const { data } = await api.get('/categories', {
        params: query.trim() ? { search: query.trim() } : {},
      });
      setRows(data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load('');
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), 280);
    return () => clearTimeout(t);
  }, [search]);

  const filtered = useMemo(() => {
    if (statusFilter === 'active') return rows.filter((r) => r.is_active);
    if (statusFilter === 'inactive') return rows.filter((r) => !r.is_active);
    return rows;
  }, [rows, statusFilter]);

  function closeModal() {
    if (saving) return;
    setOpen(false);
    setEditingId(null);
    setForm(empty);
  }

  function openCreate() {
    setEditingId(null);
    setForm({ ...empty, sort_order: rows.length + 1 });
    setOpen(true);
  }

  function openEdit(row) {
    setEditingId(row.id);
    setForm({
      name: row.name || '',
      description: row.description || '',
      image_url: row.image_url || '',
      sort_order: Number(row.sort_order) || 0,
      is_active: !!row.is_active,
    });
    setOpen(true);
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    if (!form.name.trim()) {
      toast.error('Category name is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        sort_order: Number(form.sort_order) || 0,
      };
      if (editingId) {
        await api.put(`/categories/${editingId}`, payload);
        toast.success('Category updated');
      } else {
        await api.post('/categories', payload);
        toast.success('Category created');
      }
      closeModal();
      await load(search);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(id) {
    const row = rows.find((r) => r.id === id);
    const hasItems = Number(row?.item_count || 0) > 0;
    if (
      !confirm(
        hasItems
          ? `"${row?.name}" has ${row.item_count} menu item(s). It will be deactivated (not deleted) to protect those items. Continue?`
          : `Permanently delete category "${row?.name || ''}"?`
      )
    ) {
      return;
    }
    try {
      const { data } = await api.delete(`/categories/${id}`);
      toast.success(data.message || 'Category deleted');
      await load(search);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function toggleActive(row) {
    const next = !row.is_active;
    if (
      !confirm(
        next
          ? `Activate category "${row.name}"?`
          : `Deactivate category "${row.name}"? It will hide from POS.`
      )
    ) {
      return;
    }
    try {
      await api.put(`/categories/${row.id}`, {
        name: row.name,
        description: row.description,
        image_url: row.image_url,
        sort_order: row.sort_order,
        is_active: next,
      });
      toast.success(next ? 'Category activated' : 'Category deactivated');
      await load(search);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Categories</h3>
          <p>Organize Mocca drinks, food and desserts for POS</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Add Category
        </button>
      </div>

      <div className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            aria-label="Search categories"
          />
        </label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Status filter">
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="card-grid">
          {filtered.map((row) => (
            <div key={row.id} className="media-card">
              <div
                className="media-thumb"
                style={{
                  backgroundImage: `url(${row.image_url || 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=400&h=300&fit=crop'})`,
                }}
              />
              <div className="media-body">
                <div className="row-between">
                  <strong>{row.name}</strong>
                  <span className={`badge ${row.is_active ? 'ok' : 'off'}`}>
                    {row.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p>{row.description || 'No description'}</p>
                <small>
                  {row.item_count} items · sort {row.sort_order}
                </small>
                <div className="row-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => openEdit(row)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => toggleActive(row)}>
                    {row.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost danger-text"
                    onClick={() => remove(row.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
          {!filtered.length && (
            <div className="empty-state panel" style={{ padding: '2rem', gridColumn: '1 / -1' }}>
              No categories match your filters
            </div>
          )}
        </div>
      )}

      <Modal open={open} title={editingId ? 'Edit Category' : 'New Category'} onClose={closeModal}>
        <form className="form-grid" onSubmit={save}>
          <label>
            Name
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            Description
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>
          <label>
            Image URL
            <input
              value={form.image_url}
              onChange={(e) => setForm({ ...form, image_url: e.target.value })}
            />
          </label>
          <label>
            Sort order
            <input
              type="number"
              value={form.sort_order}
              onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
            />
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
              {saving ? 'Saving...' : editingId ? 'Update Category' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
