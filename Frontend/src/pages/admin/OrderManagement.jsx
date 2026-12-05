import { useEffect, useRef, useState } from 'react';
import { Search, Eye, Printer, Trash2, RefreshCw } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';
import OrderDocuments from '../../components/OrderDocuments';
import { formatPKR, CURRENCY_SYMBOL } from '../../utils/currency';

const emptyFilters = {
  search: '',
  from: '',
  to: '',
  status: '',
  payment_method: '',
  sort: 'date',
  dir: 'desc',
};

function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function orderTypeLabel(type) {
  const t = String(type || 'takeaway').toLowerCase();
  if (t === 'dine_in') return 'Dine-in';
  if (t === 'delivery') return 'Delivery';
  return 'Takeaway';
}

function manualDiscount(order) {
  return Math.max(
    0,
    Number(order?.discount_amount || 0) - Number(order?.reward_discount_amount || 0)
  );
}

export default function OrderManagement() {
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [settings, setSettings] = useState({});
  const [printConfig, setPrintConfig] = useState(null);
  const docsRef = useRef(null);
  const toast = useToast();
  const symbol = settings.currency_symbol || CURRENCY_SYMBOL;

  async function load(opts = {}) {
    const nextPage = opts.page ?? page;
    const nextFilters = opts.filters ?? filters;
    setLoading(true);
    try {
      const params = {
        page: nextPage,
        limit: 25,
        sort: nextFilters.sort,
        dir: nextFilters.dir,
      };
      if (nextFilters.search.trim()) params.search = nextFilters.search.trim();
      if (nextFilters.from) params.from = new Date(nextFilters.from).toISOString();
      if (nextFilters.to) {
        const end = new Date(nextFilters.to);
        end.setHours(23, 59, 59, 999);
        params.to = end.toISOString();
      }
      if (nextFilters.status) params.status = nextFilters.status;
      if (nextFilters.payment_method) params.payment_method = nextFilters.payment_method;

      const { data } = await api.get('/orders/admin', { params });
      setRows(data.data || []);
      setPage(data.pagination?.page || nextPage);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const [settingsRes, cfgRes] = await Promise.all([
          api.get('/settings'),
          api.get('/printers-config'),
        ]);
        setSettings(settingsRes.data.data || {});
        setPrintConfig(cfgRes.data.data);
      } catch {
        /* printers optional for list view */
      }
      await load({ page: 1 });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load({ page: 1, filters }), 320);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.search]);

  function updateFilter(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function applyFilters(e) {
    e?.preventDefault?.();
    load({ page: 1, filters });
  }

  function resetFilters() {
    setFilters(emptyFilters);
    load({ page: 1, filters: emptyFilters });
  }

  async function openDetail(id) {
    setDetailLoading(true);
    setDetail(null);
    try {
      const { data } = await api.get(`/orders/admin/${id}`);
      setDetail(data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDetailLoading(false);
    }
  }

  function openDelete(row) {
    setDeleteTarget(row);
    setDeleteReason('');
    setDeleteOpen(true);
  }

  function closeDelete(force = false) {
    if (deleting && !force) return;
    setDeleteOpen(false);
    setDeleteTarget(null);
    setDeleteReason('');
  }

  async function confirmDelete(e) {
    e.preventDefault();
    if (deleting || !deleteTarget) return;
    const reason = deleteReason.trim();
    if (!reason) {
      toast.error('Please enter a delete reason');
      return;
    }
    if (
      !confirm(
        `Permanently hide order ${deleteTarget.order_number} from POS and reports?\nStock and rewards will be reversed if the order was completed.`
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await api.delete(`/orders/admin/${deleteTarget.id}`, { data: { reason } });
      toast.success('Order deleted');
      setDetail(null);
      setDeleting(false);
      closeDelete(true);
      await load({ page });
    } catch (err) {
      toast.error(err.message);
      setDeleting(false);
    }
  }

  async function printBill() {
    if (!detail) return;
    try {
      await docsRef.current?.printBill();
      toast.success('Bill sent to printer');
    } catch (err) {
      toast.error(err.message || 'Print failed');
    }
  }

  const restaurant = {
    name: settings.restaurant_name || settings.business_name || 'MOCCA',
    address: settings.address || settings.restaurant_address || '',
    phone: settings.phone || settings.restaurant_phone || '',
  };

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Order Management</h3>
          <p>Search, review and soft-delete sales orders</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => load({ page })}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      <section className="panel">
        <form className="filter-bar" onSubmit={applyFilters}>
          <label className="search-field">
            <Search size={16} />
            <input
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              placeholder="Order #, phone, customer..."
            />
          </label>
          <label>
            From
            <input
              type="date"
              value={filters.from}
              onChange={(e) => updateFilter('from', e.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={filters.to}
              onChange={(e) => updateFilter('to', e.target.value)}
            />
          </label>
          <label>
            Status
            <select
              value={filters.status}
              onChange={(e) => updateFilter('status', e.target.value)}
            >
              <option value="">All</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="void">Void</option>
            </select>
          </label>
          <label>
            Payment
            <select
              value={filters.payment_method}
              onChange={(e) => updateFilter('payment_method', e.target.value)}
            >
              <option value="">All</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
            </select>
          </label>
          <label>
            Sort
            <select
              value={`${filters.sort}:${filters.dir}`}
              onChange={(e) => {
                const [sort, dir] = e.target.value.split(':');
                setFilters((prev) => ({ ...prev, sort, dir }));
              }}
            >
              <option value="date:desc">Newest first</option>
              <option value="date:asc">Oldest first</option>
              <option value="amount:desc">Amount high → low</option>
              <option value="amount:asc">Amount low → high</option>
            </select>
          </label>
          <button type="submit" className="btn btn-primary">
            Apply
          </button>
          <button type="button" className="btn btn-ghost" onClick={resetFilters}>
            Clear
          </button>
        </form>
      </section>

      {loading ? (
        <Loading />
      ) : (
        <section className="panel">
          <div className="panel-head">
            <h3>Orders</h3>
            <small>
              {total} result{total === 1 ? '' : 's'} · Page {page} / {totalPages}
            </small>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Cashier</th>
                  <th>Payment</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Total</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.order_number}</strong>
                    </td>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>
                      {row.customer_name || 'Walk-in'}
                      {row.customer_phone ? (
                        <div>
                          <small>{row.customer_phone}</small>
                        </div>
                      ) : null}
                    </td>
                    <td>{row.cashier_name || '—'}</td>
                    <td className="capitalize">{row.payment_method || '—'}</td>
                    <td>{orderTypeLabel(row.order_type)}</td>
                    <td className="capitalize">{row.status}</td>
                    <td>{formatPKR(row.total, { symbol })}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => openDetail(row.id)}
                          title="View"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost danger-text"
                          onClick={() => openDelete(row)}
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={9} className="empty-state">
                      No orders match these filters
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
              disabled={page <= 1}
              onClick={() => load({ page: page - 1 })}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={page >= totalPages}
              onClick={() => load({ page: page + 1 })}
            >
              Next
            </button>
          </div>
        </section>
      )}

      <Modal
        open={Boolean(detail) || detailLoading}
        title={detail ? `Order ${detail.order_number}` : 'Order detail'}
        onClose={() => {
          if (detailLoading) return;
          setDetail(null);
        }}
        wide
      >
        {detailLoading || !detail ? (
          <Loading label="Loading order..." />
        ) : (
          <div className="stack-lg">
            <div className="form-grid two">
              <div>
                <small>Date</small>
                <div>
                  <strong>{formatDateTime(detail.created_at)}</strong>
                </div>
              </div>
              <div>
                <small>Status</small>
                <div className="capitalize">
                  <strong>{detail.status}</strong>
                </div>
              </div>
              <div>
                <small>Customer</small>
                <div>
                  <strong>{detail.customer_name || 'Walk-in'}</strong>
                  {detail.customer_phone ? (
                    <div>
                      <small>{detail.customer_phone}</small>
                    </div>
                  ) : null}
                </div>
              </div>
              <div>
                <small>Cashier</small>
                <div>
                  <strong>{detail.cashier_name || '—'}</strong>
                </div>
              </div>
              <div>
                <small>Order type</small>
                <div>
                  <strong>{orderTypeLabel(detail.order_type)}</strong>
                  {detail.table_number != null ? (
                    <div>
                      <small>Table {detail.table_number}</small>
                    </div>
                  ) : null}
                </div>
              </div>
              <div>
                <small>Payment</small>
                <div className="capitalize">
                  <strong>{detail.payment_method || '—'}</strong>
                  {detail.payment_status ? (
                    <div>
                      <small className="capitalize">{detail.payment_status}</small>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Size</th>
                    <th>Qty</th>
                    <th>Unit</th>
                    <th>Line</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.items || []).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.item_name}</strong>
                        {item.notes ? (
                          <div>
                            <small>{item.notes}</small>
                          </div>
                        ) : null}
                      </td>
                      <td>{item.size_name || '—'}</td>
                      <td>{item.quantity}</td>
                      <td>{formatPKR(item.unit_price, { symbol })}</td>
                      <td>{formatPKR(item.line_total, { symbol })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="form-grid two">
              <div className="row">
                <span>Subtotal</span>
                <strong>{formatPKR(detail.subtotal, { symbol })}</strong>
              </div>
              <div className="row">
                <span>Discount</span>
                <strong>-{formatPKR(manualDiscount(detail), { symbol })}</strong>
              </div>
              <div className="row">
                <span>Reward discount</span>
                <strong>-{formatPKR(detail.reward_discount_amount || 0, { symbol })}</strong>
              </div>
              <div className="row">
                <span>
                  Tax ({(Number(detail.tax_rate || 0) * 100).toFixed(0)}%)
                </span>
                <strong>{formatPKR(detail.tax_amount, { symbol })}</strong>
              </div>
              <div className="row">
                <span>Total</span>
                <strong>{formatPKR(detail.total, { symbol })}</strong>
              </div>
              <div className="row">
                <span>Paid / Change</span>
                <strong>
                  {formatPKR(detail.amount_paid, { symbol })} /{' '}
                  {formatPKR(detail.change_due, { symbol })}
                </strong>
              </div>
            </div>

            {detail.notes ? (
              <p>
                <small>Notes: {detail.notes}</small>
              </p>
            ) : null}

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>
                Close
              </button>
              <button type="button" className="btn btn-ghost" onClick={printBill}>
                <Printer size={16} /> Print bill
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ background: 'var(--danger)' }}
                onClick={() => openDelete(detail)}
              >
                <Trash2 size={16} /> Delete
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={deleteOpen} title="Delete order" onClose={closeDelete}>
        <form className="form-grid" onSubmit={confirmDelete}>
          <p>
            Soft-delete <strong>{deleteTarget?.order_number}</strong>. The order stays in the
            database for audit but disappears from POS history and reports.
          </p>
          <label>
            Reason (required)
            <textarea
              required
              rows={3}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="e.g. Duplicate sale / wrong payment recorded"
            />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={closeDelete} disabled={deleting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={deleting}>
              {deleting ? 'Deleting...' : 'Confirm delete'}
            </button>
          </div>
        </form>
      </Modal>

      <OrderDocuments
        ref={docsRef}
        order={detail}
        printer={printConfig?.billPrinter || printConfig?.kotPrinter}
        billPrinter={printConfig?.billPrinter}
        restaurant={restaurant}
        symbol={symbol}
      />
    </div>
  );
}
