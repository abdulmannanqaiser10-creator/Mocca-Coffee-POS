import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  RefreshCw,
  LayoutGrid,
  List,
  ChefHat,
  Eye,
  Pencil,
  Trash2,
  BookOpen,
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';
import { formatPKR } from '../../utils/currency';

const UNITS = ['g', 'kg', 'ml', 'liter', 'pcs'];

const emptyLine = () => ({ ingredient_id: '', quantity: '', unit: 'g' });

const emptyForm = {
  name: '',
  menu_item_id: '',
  category_id: '',
  servings: 1,
  prep_time_minutes: 0,
  cook_time_minutes: 0,
  selling_price: '',
  is_active: true,
  is_estimated: false,
  instructions: '',
  notes: '',
  ingredients: [emptyLine()],
};

function marginColor(pct) {
  const n = Number(pct) || 0;
  if (n >= 40) return 'var(--success)';
  if (n >= 20) return 'var(--warn)';
  return 'var(--danger)';
}

function lineCost(line, ingredients) {
  const ing = ingredients.find((i) => i.id === line.ingredient_id);
  if (!ing || !line.quantity) return 0;
  const qty = Number(line.quantity) || 0;
  const price = Number(ing.purchase_price) || 0;
  // Rough: assume same unit as storage when compatible; otherwise show 0 until save validates
  if (String(line.unit).toLowerCase() === String(ing.unit).toLowerCase()) {
    return qty * price;
  }
  // simple conversions for display
  const u = String(line.unit).toLowerCase();
  const s = String(ing.unit).toLowerCase();
  if (u === 'g' && s === 'kg') return (qty / 1000) * price;
  if (u === 'kg' && s === 'g') return qty * 1000 * price;
  if (u === 'ml' && s === 'liter') return (qty / 1000) * price;
  if (u === 'liter' && s === 'ml') return qty * 1000 * price;
  return qty * price;
}

export default function Recipes() {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [view, setView] = useState('cards');
  const [loading, setLoading] = useState(true);
  const [ingredients, setIngredients] = useState([]);
  const [availableMenu, setAvailableMenu] = useState([]);
  const [open, setOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewRecipe, setViewRecipe] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load(opts = {}) {
    const q = opts.search ?? search;
    const st = opts.status ?? status;
    const p = opts.page ?? page;
    setLoading(true);
    try {
      const params = { page: p, limit: 6 };
      if (q.trim()) params.search = q.trim();
      if (st && st !== 'all') params.status = st;
      const [listRes, sumRes] = await Promise.all([
        api.get('/recipes', { params }),
        api.get('/recipes/summary'),
      ]);
      setRows(listRes.data.data || []);
      setPagination(listRes.data.pagination || { page: p, totalPages: 1, total: 0 });
      setPage(listRes.data.pagination?.page || p);
      setSummary(sumRes.data.data || null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load({ search: '', status: 'all', page: 1 });
    api
      .get('/ingredients', { params: { limit: 100, active: true } })
      .then((res) => setIngredients(res.data.data || []))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load({ page: 1 }), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status]);

  const costingPreview = useMemo(() => {
    const total = (form.ingredients || []).reduce(
      (sum, line) => sum + lineCost(line, ingredients),
      0
    );
    const sell = Number(form.selling_price) || 0;
    const profit = sell - total;
    const margin = sell > 0 ? (profit / sell) * 100 : 0;
    return { total, profit, margin };
  }, [form.ingredients, form.selling_price, ingredients]);

  function closeModal() {
    if (saving) return;
    setOpen(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function openCreate() {
    try {
      const { data } = await api.get('/recipes/available-menu-items');
      setAvailableMenu(data.data || []);
    } catch (err) {
      toast.error(err.message);
      return;
    }
    setEditingId(null);
    setForm({ ...emptyForm, ingredients: [emptyLine()] });
    setOpen(true);
  }

  async function openEdit(row) {
    try {
      const { data } = await api.get(`/recipes/${row.id}`);
      const r = data.data;
      setEditingId(r.id);
      setForm({
        name: r.name || '',
        menu_item_id: r.menu_item_id,
        category_id: r.category_id || '',
        servings: r.servings ?? 1,
        prep_time_minutes: r.prep_time_minutes ?? 0,
        cook_time_minutes: r.cook_time_minutes ?? 0,
        selling_price:
          r.selling_price != null
            ? r.selling_price
            : r.costing?.selling_price ?? r.menu_price ?? '',
        is_active: !!r.is_active,
        is_estimated: !!r.is_estimated,
        instructions: r.instructions || '',
        notes: r.notes || '',
        ingredients: (r.ingredients || []).map((i) => ({
          ingredient_id: i.ingredient_id,
          quantity: i.quantity,
          unit: i.unit,
        })),
        _menu_item_name: r.menu_item_name,
      });
      setAvailableMenu([]);
      setOpen(true);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function openView(row) {
    try {
      const { data } = await api.get(`/recipes/${row.id}`);
      setViewRecipe(data.data);
      setViewOpen(true);
    } catch (err) {
      toast.error(err.message);
    }
  }

  function updateLine(idx, patch) {
    setForm((prev) => {
      const ingredientsLines = [...prev.ingredients];
      ingredientsLines[idx] = { ...ingredientsLines[idx], ...patch };
      return { ...prev, ingredients: ingredientsLines };
    });
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    const lines = (form.ingredients || [])
      .filter((l) => l.ingredient_id && Number(l.quantity) > 0)
      .map((l) => ({
        ingredient_id: l.ingredient_id,
        quantity: Number(l.quantity),
        unit: l.unit,
      }));
    if (!lines.length) {
      toast.error('Add at least one ingredient');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim() || undefined,
        servings: Number(form.servings) || 1,
        prep_time_minutes: Number(form.prep_time_minutes) || 0,
        cook_time_minutes: Number(form.cook_time_minutes) || 0,
        selling_price: form.selling_price === '' ? null : Number(form.selling_price),
        is_active: !!form.is_active,
        is_estimated: !!form.is_estimated,
        instructions: form.instructions || null,
        notes: form.notes || null,
        ingredients: lines,
      };
      if (editingId) {
        await api.put(`/recipes/${editingId}`, payload);
        toast.success('Recipe updated');
      } else {
        if (!form.menu_item_id) {
          toast.error('Select a menu item');
          setSaving(false);
          return;
        }
        await api.post('/recipes', { ...payload, menu_item_id: form.menu_item_id });
        toast.success('Recipe created');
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
    if (!confirm(`Delete recipe "${row.name}"? Menu item will be kept.`)) return;
    try {
      await api.delete(`/recipes/${row.id}`);
      toast.success('Recipe deleted');
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  const cards = [
    { label: 'Total recipes', value: summary?.total_recipes ?? '—' },
    { label: 'Active', value: summary?.active_recipes ?? '—' },
    { label: 'Verified', value: summary?.verified_recipes ?? '—' },
    { label: 'Estimated', value: summary?.estimated_recipes ?? '—' },
    { label: 'Menu with recipe', value: summary?.with_recipe ?? '—' },
    { label: 'Menu without', value: summary?.without_recipe ?? '—' },
  ];

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Recipes</h3>
          <p>Costing, margins and ingredient composition</p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={() => load()}>
            <RefreshCw size={16} /> Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> New Recipe
          </button>
        </div>
      </div>

      <div className="stat-grid">
        {cards.map(({ label, value }) => (
          <div key={label} className="stat-card">
            <div className="stat-icon">
              <ChefHat size={20} />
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
            placeholder="Search recipes or menu items..."
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="verified">Verified</option>
          <option value="estimated">Estimated</option>
        </select>
        <div className="period-tabs" role="tablist">
          <button
            type="button"
            className={`period-tab ${view === 'cards' ? 'active' : ''}`}
            onClick={() => setView('cards')}
          >
            <LayoutGrid size={14} /> Cards
          </button>
          <button
            type="button"
            className={`period-tab ${view === 'list' ? 'active' : ''}`}
            onClick={() => setView('list')}
          >
            <List size={14} /> List
          </button>
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : view === 'cards' ? (
        <div className="card-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
          {rows.map((r) => {
            const margin = r.costing?.margin_percent ?? 0;
            return (
              <div key={r.id} className="panel">
                <div className="panel-head">
                  <h3>{r.name}</h3>
                  <span className={`badge ${r.is_active ? 'ok' : 'off'}`}>
                    {r.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>
                  {r.category_name || '—'} · {r.menu_item_name}
                  {r.is_estimated ? ' · Estimated' : ''}
                </p>
                <div style={{ marginTop: '0.75rem', display: 'grid', gap: '0.25rem' }}>
                  <div>
                    Cost: <strong>{formatPKR(r.costing?.total_cost || 0)}</strong>
                  </div>
                  <div>
                    Sell: <strong>{formatPKR(r.costing?.selling_price || 0)}</strong>
                  </div>
                  <div style={{ color: marginColor(margin) }}>
                    Margin: <strong>{Number(margin).toFixed(1)}%</strong>
                  </div>
                  <div>
                    Ingredients: {r.costing?.ingredient_count ?? r.ingredients?.length ?? 0}
                  </div>
                </div>
                <div className="row-actions" style={{ marginTop: '0.85rem' }}>
                  <button type="button" className="btn btn-ghost" onClick={() => openView(r)}>
                    <Eye size={14} /> View
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => openEdit(r)}>
                    <Pencil size={14} /> Edit
                  </button>
                  <button type="button" className="btn btn-ghost danger-text" onClick={() => remove(r)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
          {!rows.length && <div className="empty-state panel">No recipes found</div>}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Recipe</th>
                <th>Menu item</th>
                <th>Cost</th>
                <th>Sell</th>
                <th>Margin</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const margin = r.costing?.margin_percent ?? 0;
                return (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.name}</strong>
                      {r.is_estimated ? (
                        <div>
                          <small>Estimated</small>
                        </div>
                      ) : null}
                    </td>
                    <td>{r.menu_item_name}</td>
                    <td>{formatPKR(r.costing?.total_cost || 0)}</td>
                    <td>{formatPKR(r.costing?.selling_price || 0)}</td>
                    <td style={{ color: marginColor(margin), fontWeight: 600 }}>
                      {Number(margin).toFixed(1)}%
                    </td>
                    <td>
                      <span className={`badge ${r.is_active ? 'ok' : 'off'}`}>
                        {r.is_active ? 'Active' : 'Off'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn btn-ghost" onClick={() => openView(r)}>
                          View
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={() => openEdit(r)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost danger-text"
                          onClick={() => remove(r)}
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
                  <td colSpan={7} className="empty-state">
                    No recipes found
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
          Page {pagination.page} / {pagination.totalPages} · {pagination.total} recipes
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

      <Modal
        open={open}
        title={editingId ? 'Edit Recipe' : 'Create Recipe'}
        onClose={closeModal}
        wide
      >
        <form className="form-grid two" onSubmit={save}>
          {!editingId ? (
            <label className="full">
              Menu item
              <select
                required
                value={form.menu_item_id}
                onChange={(e) => {
                  const item = availableMenu.find((m) => m.id === e.target.value);
                  setForm({
                    ...form,
                    menu_item_id: e.target.value,
                    name: item?.name || form.name,
                    selling_price: item?.price ?? form.selling_price,
                    category_id: item?.category_id || '',
                  });
                }}
              >
                <option value="">Select menu item without recipe...</option>
                {availableMenu.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.category_name} · {m.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="full">
              Menu item
              <input value={form._menu_item_name || ''} disabled />
            </label>
          )}

          <label>
            Recipe name
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </label>
          <label>
            Selling price (PKR)
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.selling_price}
              onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
            />
          </label>
          <label>
            Servings
            <input
              type="number"
              min="1"
              value={form.servings}
              onChange={(e) => setForm({ ...form, servings: e.target.value })}
            />
          </label>
          <label>
            Prep minutes
            <input
              type="number"
              min="0"
              value={form.prep_time_minutes}
              onChange={(e) => setForm({ ...form, prep_time_minutes: e.target.value })}
            />
          </label>
          <label>
            Cook minutes
            <input
              type="number"
              min="0"
              value={form.cook_time_minutes}
              onChange={(e) => setForm({ ...form, cook_time_minutes: e.target.value })}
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
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.is_estimated}
              onChange={(e) => setForm({ ...form, is_estimated: e.target.checked })}
            />
            Estimated (unverified)
          </label>

          <div className="full panel" style={{ background: 'var(--bg, #faf7f2)' }}>
            <div className="panel-head">
              <h4>Costing (auto)</h4>
            </div>
            <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              <div>
                <p>Ingredient cost</p>
                <strong>{formatPKR(costingPreview.total)}</strong>
              </div>
              <div>
                <p>Profit</p>
                <strong>{formatPKR(costingPreview.profit)}</strong>
              </div>
              <div>
                <p>Margin</p>
                <strong style={{ color: marginColor(costingPreview.margin) }}>
                  {costingPreview.margin.toFixed(1)}%
                </strong>
              </div>
            </div>
          </div>

          <div className="full">
            <div className="panel-head">
              <h4>Ingredients</h4>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  setForm({ ...form, ingredients: [...form.ingredients, emptyLine()] })
                }
              >
                <Plus size={14} /> Line
              </button>
            </div>
            {(form.ingredients || []).map((line, idx) => (
              <div key={idx} className="form-grid two" style={{ marginBottom: '0.65rem' }}>
                <label className="full">
                  Ingredient
                  <select
                    required
                    value={line.ingredient_id}
                    onChange={(e) => {
                      const ing = ingredients.find((i) => i.id === e.target.value);
                      updateLine(idx, {
                        ingredient_id: e.target.value,
                        unit: ing?.unit || line.unit,
                      });
                    }}
                  >
                    <option value="">Select...</option>
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} ({ing.unit}) · {formatPKR(ing.purchase_price)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Qty
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    required
                    value={line.quantity}
                    onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                  />
                </label>
                <label>
                  Unit
                  <select
                    value={line.unit}
                    onChange={(e) => updateLine(idx, { unit: e.target.value })}
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="row-actions full">
                  <small>Line ≈ {formatPKR(lineCost(line, ingredients))}</small>
                  {form.ingredients.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-ghost danger-text"
                      onClick={() =>
                        setForm({
                          ...form,
                          ingredients: form.ingredients.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <label className="full">
            Instructions
            <textarea
              rows={4}
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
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
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Recipe'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={viewOpen}
        title={viewRecipe?.name || 'Recipe'}
        onClose={() => {
          setViewOpen(false);
          setViewRecipe(null);
        }}
        wide
      >
        {viewRecipe && (
          <div className="stack-lg">
            <p style={{ color: 'var(--muted)' }}>
              <BookOpen size={14} style={{ display: 'inline', marginRight: 4 }} />
              {viewRecipe.category_name || '—'} · {viewRecipe.menu_item_name}
            </p>
            <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              <div className="stat-card">
                <p>Cost</p>
                <h3>{formatPKR(viewRecipe.costing?.total_cost || 0)}</h3>
              </div>
              <div className="stat-card">
                <p>Sell</p>
                <h3>{formatPKR(viewRecipe.costing?.selling_price || 0)}</h3>
              </div>
              <div className="stat-card">
                <p>Profit</p>
                <h3>{formatPKR(viewRecipe.costing?.profit || 0)}</h3>
              </div>
              <div className="stat-card">
                <p>Margin</p>
                <h3 style={{ color: marginColor(viewRecipe.costing?.margin_percent) }}>
                  {Number(viewRecipe.costing?.margin_percent || 0).toFixed(1)}%
                </h3>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ingredient</th>
                    <th>Qty</th>
                    <th>Unit</th>
                    <th>Line cost</th>
                  </tr>
                </thead>
                <tbody>
                  {(viewRecipe.ingredients || []).map((i) => (
                    <tr key={i.id || i.ingredient_id}>
                      <td>{i.ingredient_name}</td>
                      <td>{i.quantity}</td>
                      <td>{i.unit}</td>
                      <td>{formatPKR(i.line_cost || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {viewRecipe.instructions && (
              <section className="panel">
                <h4>Instructions</h4>
                <p style={{ whiteSpace: 'pre-wrap' }}>{viewRecipe.instructions}</p>
              </section>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
