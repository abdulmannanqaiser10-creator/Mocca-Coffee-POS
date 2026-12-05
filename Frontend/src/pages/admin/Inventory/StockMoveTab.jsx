import { useEffect, useState } from 'react';
import api from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import Loading from '../../../components/Loading';
import { STOCK_OUT_REASONS } from './utils';

export default function StockMoveTab({ direction }) {
  const isIn = direction === 'in';
  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    ingredient_id: '',
    quantity: '',
    reason: 'Stock Out',
    notes: '',
    reference: '',
  });
  const toast = useToast();

  async function loadIngredients() {
    setLoading(true);
    try {
      const { data } = await api.get('/ingredients', {
        params: { limit: 100, sort: 'name' },
      });
      setIngredients(data.data || []);
      if (!form.ingredient_id && data.data?.[0]) {
        setForm((f) => ({ ...f, ingredient_id: data.data[0].id }));
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadIngredients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direction]);

  const selected = ingredients.find((i) => i.id === form.ingredient_id);

  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    const qty = Number(form.quantity);
    if (!form.ingredient_id) {
      toast.error('Select an ingredient');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error('Enter a positive quantity');
      return;
    }
    setSaving(true);
    try {
      if (isIn) {
        await api.post(`/ingredients/${form.ingredient_id}/stock-in`, {
          quantity: qty,
          notes: form.notes || null,
          reference: form.reference || 'stock-in',
        });
        toast.success('Stock in recorded');
      } else {
        await api.post(`/ingredients/${form.ingredient_id}/stock-out`, {
          quantity: qty,
          reason: form.reason,
          notes: form.notes || null,
          reference: form.reference || undefined,
        });
        toast.success('Stock out recorded');
      }
      setForm((f) => ({ ...f, quantity: '', notes: '', reference: '' }));
      await loadIngredients();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Loading />;

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>{isIn ? 'Stock In' : 'Stock Out'}</h3>
          <p>
            {isIn
              ? 'Add inventory to an ingredient'
              : 'Remove inventory (waste, adjustment or stock out)'}
          </p>
        </div>
      </div>

      <section className="panel" style={{ maxWidth: 560 }}>
        <form className="form-grid" onSubmit={submit}>
          <label>
            Ingredient
            <select
              required
              value={form.ingredient_id}
              onChange={(e) => setForm({ ...form, ingredient_id: e.target.value })}
            >
              <option value="">Select...</option>
              {ingredients.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} · {i.quantity} {i.unit}
                </option>
              ))}
            </select>
          </label>
          {selected && (
            <p className="field-hint">
              Current stock: {selected.quantity} {selected.unit} · min {selected.min_stock}
            </p>
          )}
          <label>
            Quantity
            <input
              type="number"
              min="0.001"
              step="any"
              required
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
          </label>
          {!isIn && (
            <label>
              Reason
              <select
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
              >
                {STOCK_OUT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Reference
            <input
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              placeholder="Optional"
            />
          </label>
          <label>
            Notes
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </label>
          <div className="modal-actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : isIn ? 'Confirm Stock In' : 'Confirm Stock Out'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
