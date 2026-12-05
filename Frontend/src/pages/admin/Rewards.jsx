import { useEffect, useState } from 'react';
import { Gift, Users, ArrowUpRight, ArrowDownRight, Coins, Search, Plus, Pencil, Trash2 } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loading from '../../components/Loading';
import Modal from '../../components/Modal';

const emptyAdjust = { phone: '', points: '', reason: '' };
const emptyOffer = {
  name: '',
  points_required: '',
  discount_percent: '',
  description: '',
  is_active: true,
};

export default function Rewards() {
  const [summary, setSummary] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [offers, setOffers] = useState([]);
  const [txPage, setTxPage] = useState(1);
  const [txPages, setTxPages] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyAdjust);
  const [saving, setSaving] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerForm, setOfferForm] = useState(emptyOffer);
  const [editingOfferId, setEditingOfferId] = useState(null);
  const [offerSaving, setOfferSaving] = useState(false);
  const toast = useToast();

  async function load(opts = {}) {
    const q = opts.search ?? search;
    const page = opts.page ?? txPage;
    setLoading(true);
    try {
      const [sumRes, custRes, txRes, offerRes] = await Promise.all([
        api.get('/rewards/summary'),
        api.get('/rewards/customers', { params: q.trim() ? { search: q.trim() } : {} }),
        api.get('/rewards/transactions', { params: { page, limit: 15 } }),
        api.get('/rewards/offers'),
      ]);
      setSummary(sumRes.data.data || null);
      setCustomers(custRes.data.data || []);
      setTransactions(txRes.data.data || []);
      setOffers(offerRes.data.data || []);
      setTxPage(txRes.data.pagination?.page || page);
      setTxPages(txRes.data.pagination?.totalPages || 1);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load({ search: '', page: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load({ search }), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function adjust(e) {
    e.preventDefault();
    if (saving) return;
    const points = Number(form.points);
    if (!form.phone.trim()) {
      toast.error('Phone is required');
      return;
    }
    if (!Number.isFinite(points) || points === 0) {
      toast.error('Enter a non-zero points amount (+/-)');
      return;
    }
    if (!form.reason.trim()) {
      toast.error('Reason is required');
      return;
    }
    setSaving(true);
    try {
      await api.post('/rewards/adjust', {
        phone: form.phone.trim(),
        points,
        reason: form.reason.trim(),
      });
      toast.success('Points adjusted');
      setForm(emptyAdjust);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  function openCreateOffer() {
    setEditingOfferId(null);
    setOfferForm(emptyOffer);
    setOfferOpen(true);
  }

  function openEditOffer(offer) {
    setEditingOfferId(offer.id);
    setOfferForm({
      name: offer.name || '',
      points_required: String(offer.points_required ?? ''),
      discount_percent: String(offer.discount_percent ?? ''),
      description: offer.description || '',
      is_active: offer.is_active !== false,
    });
    setOfferOpen(true);
  }

  async function saveOffer(e) {
    e.preventDefault();
    if (offerSaving) return;
    const points = Number(offerForm.points_required);
    const percent = Number(offerForm.discount_percent);
    if (!offerForm.name.trim()) {
      toast.error('Reward name is required');
      return;
    }
    if (!Number.isFinite(points) || points <= 0) {
      toast.error('Required points must be greater than 0');
      return;
    }
    if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
      toast.error('Discount percent must be between 0 and 100');
      return;
    }
    setOfferSaving(true);
    try {
      const payload = {
        name: offerForm.name.trim(),
        points_required: points,
        discount_percent: percent,
        description: offerForm.description.trim() || null,
        is_active: Boolean(offerForm.is_active),
      };
      if (editingOfferId) {
        await api.put(`/rewards/offers/${editingOfferId}`, payload);
        toast.success('Reward updated');
      } else {
        await api.post('/rewards/offers', payload);
        toast.success('Reward created');
      }
      setOfferOpen(false);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setOfferSaving(false);
    }
  }

  async function deleteOffer(offer) {
    if (!window.confirm(`Delete reward "${offer.name}"?`)) return;
    try {
      await api.delete(`/rewards/offers/${offer.id}`);
      toast.success('Reward deleted');
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  const cards = [
    {
      label: 'Registered customers',
      value: summary?.total_customers_with_phone ?? '—',
      icon: Users,
    },
    { label: 'Points issued', value: summary?.points_issued ?? '—', icon: ArrowUpRight },
    { label: 'Points redeemed', value: summary?.points_redeemed ?? '—', icon: ArrowDownRight },
    { label: 'Points available', value: summary?.points_available ?? '—', icon: Coins },
  ];

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Rewards</h3>
          <p>Loyalty balances, history and configurable redemption offers</p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={() => load()}>
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={openCreateOffer}>
            <Plus size={16} /> Add Reward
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

      <section className="panel">
        <div className="panel-head">
          <h3>
            <Gift size={18} style={{ display: 'inline', marginRight: 6 }} />
            Reward offers
          </h3>
          <small>Used in POS checkout and Digital Menu</small>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Points</th>
                <th>Discount</th>
                <th>Status</th>
                <th>Description</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {offers.map((o) => (
                <tr key={o.id}>
                  <td>
                    <strong>{o.name}</strong>
                  </td>
                  <td>{o.points_required}</td>
                  <td>{Number(o.discount_percent)}%</td>
                  <td>
                    <span className={`badge ${o.is_active ? 'ok' : 'off'}`}>
                      {o.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>{o.description || '—'}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn btn-ghost" onClick={() => openEditOffer(o)}>
                        <Pencil size={14} /> Edit
                      </button>
                      <button type="button" className="btn btn-ghost" onClick={() => deleteOffer(o)}>
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!offers.length && (
                <tr>
                  <td colSpan={6} className="empty-state">
                    No reward offers yet. Click Add Reward to create one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h3>
            <Gift size={18} style={{ display: 'inline', marginRight: 6 }} />
            Adjust points
          </h3>
          <small>Use negative values to deduct</small>
        </div>
        <form className="form-grid two" onSubmit={adjust}>
          <label>
            Customer phone
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="03XXXXXXXXX"
              required
            />
          </label>
          <label>
            Points (+/-)
            <input
              type="number"
              step="1"
              value={form.points}
              onChange={(e) => setForm({ ...form, points: e.target.value })}
              placeholder="e.g. 50 or -20"
              required
            />
          </label>
          <label className="full">
            Reason
            <input
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Manual credit / correction"
              required
            />
          </label>
          <div className="modal-actions full">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Apply adjustment'}
            </button>
          </div>
        </form>
      </section>

      {loading ? (
        <Loading />
      ) : (
        <>
          <section className="panel">
            <div className="panel-head">
              <h3>Customers with points</h3>
              <label className="search-field panel-search">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name or phone..."
                />
              </label>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Earned</th>
                    <th>Redeemed</th>
                    <th>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name || '—'}</strong>
                      </td>
                      <td>{c.phone}</td>
                      <td>{c.earned}</td>
                      <td>{c.redeemed}</td>
                      <td>
                        <strong>{c.balance}</strong>
                      </td>
                    </tr>
                  ))}
                  {!customers.length && (
                    <tr>
                      <td colSpan={5} className="empty-state">
                        No customers with phone numbers yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>Transaction history</h3>
              <small>
                Page {txPage} / {txPages}
              </small>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Customer</th>
                    <th>Phone</th>
                    <th>Type</th>
                    <th>Points</th>
                    <th>Balance after</th>
                    <th>Reason</th>
                    <th>By</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td>{t.created_at ? new Date(t.created_at).toLocaleString() : '—'}</td>
                      <td>{t.customer_name || '—'}</td>
                      <td>{t.customer_phone || '—'}</td>
                      <td className="capitalize">{t.transaction_type || '—'}</td>
                      <td style={{ color: Number(t.points) < 0 ? 'var(--danger)' : 'var(--success)' }}>
                        {Number(t.points) > 0 ? `+${t.points}` : t.points}
                      </td>
                      <td>{t.balance_after}</td>
                      <td>{t.reason || '—'}</td>
                      <td>{t.created_by_name || '—'}</td>
                    </tr>
                  ))}
                  {!transactions.length && (
                    <tr>
                      <td colSpan={8} className="empty-state">
                        No reward transactions yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="row-actions" style={{ marginTop: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={txPage <= 1}
                onClick={() => load({ page: txPage - 1 })}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={txPage >= txPages}
                onClick={() => load({ page: txPage + 1 })}
              >
                Next
              </button>
            </div>
          </section>
        </>
      )}

      <Modal
        open={offerOpen}
        title={editingOfferId ? 'Edit Reward' : 'Add Reward'}
        onClose={() => setOfferOpen(false)}
      >
        <form className="stack" onSubmit={saveOffer}>
          <label>
            Reward name
            <input
              required
              value={offerForm.name}
              onChange={(e) => setOfferForm({ ...offerForm, name: e.target.value })}
              placeholder="15% Discount"
            />
          </label>
          <label>
            Required points
            <input
              type="number"
              min="1"
              step="1"
              required
              value={offerForm.points_required}
              onChange={(e) => setOfferForm({ ...offerForm, points_required: e.target.value })}
              placeholder="10"
            />
          </label>
          <label>
            Discount percentage
            <input
              type="number"
              min="0.01"
              max="100"
              step="0.01"
              required
              value={offerForm.discount_percent}
              onChange={(e) => setOfferForm({ ...offerForm, discount_percent: e.target.value })}
              placeholder="15"
            />
          </label>
          <label>
            Description (optional)
            <input
              value={offerForm.description}
              onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })}
              placeholder="Redeem points for percentage off"
            />
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={Boolean(offerForm.is_active)}
              onChange={(e) => setOfferForm({ ...offerForm, is_active: e.target.checked })}
            />
            Active
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setOfferOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={offerSaving}>
              {offerSaving ? 'Saving…' : editingOfferId ? 'Save changes' : 'Create reward'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
