import { useEffect, useState } from 'react';
import { Search, Plus } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';
import { formatPKR } from '../../utils/currency';

const empty = {
  title: '',
  category: 'general',
  amount: '',
  notes: '',
  expense_date: new Date().toISOString().slice(0, 10),
  payment_method: 'cash',
  receipt_url: '',
};

export default function Expenses() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const toast = useToast();

  async function load(q = search) {
    setLoading(true);
    try {
      const { data } = await api.get('/expenses', {
        params: q.trim() ? { search: q.trim() } : {},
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
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), 280);
    return () => clearTimeout(t);
  }, [search]);

  function closeModal() {
    if (saving) return;
    setOpen(false);
    setEditingId(null);
    setForm(empty);
  }

  function openCreate() {
    setEditingId(null);
    setForm({ ...empty, expense_date: new Date().toISOString().slice(0, 10) });
    setOpen(true);
  }

  function openEdit(row) {
    setEditingId(row.id);
    setForm({
      title: row.title || '',
      category: row.category || 'general',
      amount: row.amount,
      notes: row.notes || '',
      expense_date: String(row.expense_date).slice(0, 10),
      payment_method: row.payment_method || 'cash',
      receipt_url: row.receipt_url || '',
    });
    setOpen(true);
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    if (!form.title.trim()) {
      toast.error('Expense title is required');
      return;
    }
    const amount = Number(form.amount);
    if (Number.isNaN(amount) || amount < 0) {
      toast.error('Enter a valid amount in PKR');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category,
        amount,
        notes: form.notes || null,
        expense_date: form.expense_date,
        payment_method: form.payment_method,
        receipt_url: form.receipt_url || null,
      };
      if (editingId) {
        await api.put(`/expenses/${editingId}`, payload);
        toast.success('Expense updated');
      } else {
        await api.post('/expenses', payload);
        toast.success('Expense created');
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
    if (!confirm('Delete this expense?')) return;
    try {
      await api.delete(`/expenses/${id}`);
      toast.success('Expense deleted');
      await load(search);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Expenses</h3>
          <p>Track store costs for dashboard and closing reports</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Add Expense
        </button>
      </div>

      <div className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expenses..."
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
                <th>Date</th>
                <th>Title</th>
                <th>Category</th>
                <th>Payment</th>
                <th>Amount</th>
                <th>By</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{String(row.expense_date).slice(0, 10)}</td>
                  <td>
                    <strong>{row.title}</strong>
                    {row.notes ? (
                      <div>
                        <small>{row.notes}</small>
                      </div>
                    ) : null}
                    {row.receipt_url ? (
                      <div>
                        <small>
                          <a href={row.receipt_url} target="_blank" rel="noreferrer">
                            Receipt
                          </a>
                        </small>
                      </div>
                    ) : null}
                  </td>
                  <td className="capitalize">{row.category}</td>
                  <td className="capitalize">{row.payment_method || 'cash'}</td>
                  <td>{formatPKR(row.amount)}</td>
                  <td>{row.created_by_name || '—'}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn btn-ghost" onClick={() => openEdit(row)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost danger-text"
                        onClick={() => remove(row.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={7} className="empty-state">
                    No expenses yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} title={editingId ? 'Edit Expense' : 'Add Expense'} onClose={closeModal} wide>
        <form className="form-grid two" onSubmit={save}>
          <label>
            Expense title
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Electricity bill"
            />
          </label>
          <label>
            Expense category
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option value="general">General</option>
              <option value="supplies">Supplies</option>
              <option value="utilities">Utilities</option>
              <option value="rent">Rent</option>
              <option value="payroll">Payroll</option>
              <option value="maintenance">Maintenance</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            Amount (PKR)
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </label>
          <label>
            Date
            <input
              type="date"
              required
              value={form.expense_date}
              onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
            />
          </label>
          <label>
            Payment method
            <select
              value={form.payment_method}
              onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
            >
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="mobile">Mobile</option>
              <option value="bank">Bank transfer</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            Receipt / attachment URL
            <input
              value={form.receipt_url}
              onChange={(e) => setForm({ ...form, receipt_url: e.target.value })}
              placeholder="Optional link to receipt image"
            />
          </label>
          <label className="full">
            Description
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={3}
              placeholder="Optional details"
            />
          </label>
          <div className="modal-actions full">
            <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
