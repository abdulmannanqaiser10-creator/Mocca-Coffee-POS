import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';

const empty = {
  name: '',
  email: '',
  phone: '',
  role: 'cashier',
  pin: '',
  branch_id: '',
  is_active: true,
};

export default function Staff() {
  const [rows, setRows] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const [staffRes, branchRes] = await Promise.all([api.get('/staff'), api.get('/branches')]);
      setRows(staffRes.data.data);
      setBranches(branchRes.data.data);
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
      const payload = { ...form, branch_id: form.branch_id || null };
      if (editingId) {
        if (!payload.pin) delete payload.pin;
        await api.put(`/staff/${editingId}`, payload);
        toast.success('Staff updated');
      } else {
        await api.post('/staff', payload);
        toast.success('Staff created');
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
    if (!confirm('Deactivate this staff member?')) return;
    try {
      await api.delete(`/staff/${id}`);
      toast.success('Staff deactivated');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function activate(row) {
    try {
      await api.put(`/staff/${row.id}`, {
        name: row.name,
        email: row.email,
        phone: row.phone,
        role: row.role,
        branch_id: row.branch_id,
        is_active: true,
      });
      toast.success('Staff activated');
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
          <h3>Staff</h3>
          <p>PINs are hashed on the server and never stored in the browser</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditingId(null);
            setForm({ ...empty, branch_id: branches[0]?.id || '' });
            setOpen(true);
          }}
        >
          Add Staff
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Branch</th>
              <th>Contact</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td className="capitalize">{row.role}</td>
                <td>{row.branch_name || '—'}</td>
                <td>
                  {row.email || '—'}
                  <br />
                  <small>{row.phone || ''}</small>
                </td>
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
                      onClick={() => {
                        setEditingId(row.id);
                        setForm({
                          name: row.name,
                          email: row.email || '',
                          phone: row.phone || '',
                          role: row.role,
                          pin: '',
                          branch_id: row.branch_id || '',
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
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={async () => {
                          try {
                            await api.put(`/staff/${row.id}`, { is_active: true });
                            toast.success('Staff activated');
                            load();
                          } catch (err) {
                            toast.error(err.message);
                          }
                        }}
                      >
                        Activate
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} title={editingId ? 'Edit Staff' : 'New Staff'} onClose={() => setOpen(false)}>
        <form className="form-grid" onSubmit={save}>
          <label>
            Name
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label>
            Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="cashier">Cashier</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <label>
            Branch
            <select value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
              <option value="">None</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Email
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label>
            Phone
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label>
            {editingId ? 'New PIN (optional)' : 'PIN'}
            <input
              required={!editingId}
              pattern="\d{4,8}"
              value={form.pin}
              onChange={(e) => setForm({ ...form, pin: e.target.value })}
              placeholder="4–8 digits"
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
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
