import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';

const empty = { name: '', address: '', phone: '', email: '', is_active: true };

export default function Branches() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get('/branches');
      setRows(data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/branches/${editingId}`, form);
        toast.success('Branch updated');
      } else {
        await api.post('/branches', form);
        toast.success('Branch created');
      }
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(id) {
    if (!confirm('Deactivate this branch?')) return;
    try {
      await api.delete(`/branches/${id}`);
      toast.success('Branch deactivated');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function activate(row) {
    try {
      await api.put(`/branches/${row.id}`, {
        name: row.name,
        address: row.address,
        phone: row.phone,
        email: row.email,
        is_active: true,
      });
      toast.success('Branch activated');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  if (loading) return <Loading />;

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Branches</h3>
          <p>Locations linked to staff and orders</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditingId(null);
            setForm(empty);
            setOpen(true);
          }}
        >
          Add Branch
        </button>
      </div>

      <div className="card-grid">
        {rows.map((row) => (
          <div key={row.id} className="panel">
            <div className="row-between">
              <h4>{row.name}</h4>
              <span className={`badge ${row.is_active ? 'ok' : 'off'}`}>
                {row.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p>{row.address || 'No address'}</p>
            <small>
              {row.phone || 'No phone'} · {row.staff_count} staff
            </small>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setEditingId(row.id);
                  setForm({
                    name: row.name,
                    address: row.address || '',
                    phone: row.phone || '',
                    email: row.email || '',
                    is_active: row.is_active,
                  });
                  setOpen(true);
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
                <button type="button" className="btn btn-ghost" onClick={() => activate(row)}>
                  Activate
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} title={editingId ? 'Edit Branch' : 'New Branch'} onClose={() => setOpen(false)}>
        <form className="form-grid" onSubmit={save}>
          <label>
            Name
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label>
            Address
            <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </label>
          <label>
            Phone
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label>
            Email
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Active
          </label>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
