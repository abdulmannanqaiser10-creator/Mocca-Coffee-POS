import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import api from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import Modal from '../../../components/Modal';
import Loading from '../../../components/Loading';

const empty = {
  name: '',
  contact_name: '',
  phone: '',
  email: '',
  payment_terms: '',
  address: '',
  notes: '',
  is_active: true,
};

export default function SuppliersTab() {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load(q = search) {
    setLoading(true);
    try {
      const { data } = await api.get('/suppliers', {
        params: { active: 'false', ...(q.trim() ? { search: q.trim() } : {}) },
      });
      setRows(data.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function closeModal() {
    if (saving) return;
    setOpen(false);
    setEditingId(null);
    setForm(empty);
  }

  function openCreate() {
    setEditingId(null);
    setForm(empty);
    setOpen(true);
  }

  function openEdit(row) {
    setEditingId(row.id);
    setForm({
      name: row.name || '',
      contact_name: row.contact_name || '',
      phone: row.phone || '',
      email: row.email || '',
      payment_terms: row.payment_terms || '',
      address: row.address || '',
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
        ...form,
        name: form.name.trim(),
        contact_name: form.contact_name.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        payment_terms: form.payment_terms.trim() || null,
        address: form.address.trim() || null,
        notes: form.notes.trim() || null,
      };
      if (editingId) {
        await api.put(`/suppliers/${editingId}`, payload);
        toast.success('Supplier updated');
      } else {
        await api.post('/suppliers', payload);
        toast.success('Supplier created');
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
    if (!confirm(`Delete or deactivate "${row.name}"?`)) return;
    try {
      const { data } = await api.delete(`/suppliers/${row.id}`);
      toast.success(data.message || 'Done');
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Suppliers</h3>
          <p>Vendor contacts and payment terms</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Add supplier
        </button>
      </div>

      <div className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search suppliers..."
          />
        </label>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Contact</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Items</th>
                <th>POs</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.name}</strong>
                  </td>
                  <td>{row.contact_name || '—'}</td>
                  <td>{row.phone || '—'}</td>
                  <td>{row.email || '—'}</td>
                  <td>{row.ingredient_count ?? 0}</td>
                  <td>{row.purchase_count ?? 0}</td>
                  <td>
                    <span className={`badge ${row.is_active ? 'ok' : 'off'}`}>
                      {row.is_active ? 'Active' : 'Off'}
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
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={8} className="empty-state">
                    No suppliers yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} title={editingId ? 'Edit supplier' : 'Add supplier'} onClose={closeModal} wide>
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
            Contact name
            <input
              value={form.contact_name}
              onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
            />
          </label>
          <label>
            Phone
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label>
            Payment terms
            <input
              value={form.payment_terms}
              onChange={(e) => setForm({ ...form, payment_terms: e.target.value })}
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
            Address
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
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
