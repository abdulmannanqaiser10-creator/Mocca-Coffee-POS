import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer, DoorOpen, DoorClosed } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import OrderDocuments from '../../components/OrderDocuments';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';
import { formatPKR, CURRENCY_SYMBOL, roundMoney } from '../../utils/currency';
import { deliverOwnerEmailFallback } from '../../utils/ownerEmail';

const DEFAULT_OPEN_TIME = '00:00:00';

function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

/** Whole-rupee cash display: Rs. 5,000 (no decimals). */
function formatCashWhole(amount, symbol = CURRENCY_SYMBOL) {
  const n = Math.round(Number(amount || 0));
  return formatPKR(n, { withDecimals: false, symbol });
}

function todayWithTime(timeHms) {
  const now = new Date();
  const [hh, mm, ss] = String(timeHms).split(':').map(Number);
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh || 0, mm || 0, ss || 0, 0);
  return d;
}

function toDateTimeLocalValue(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatBusinessDate(value) {
  if (!value) return '—';
  const raw = String(value).slice(0, 10);
  const d = new Date(`${raw}T12:00:00`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-PK', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function methodLabel(method) {
  const m = String(method || 'other').toLowerCase();
  if (m === 'mobile' || m === 'online') return 'Online';
  return m.charAt(0).toUpperCase() + m.slice(1);
}

function buildClosingReportHtml(shift, symbol) {
  const closingCash = Math.round(
    Number(
      shift.closing_cash != null
        ? shift.closing_cash
        : shift.actual_cash != null
          ? shift.actual_cash
          : 0
    )
  );
  const expected = Number(shift.expected_cash || 0);
  const diff = Number(
    shift.cash_difference != null ? shift.cash_difference : closingCash - Math.round(expected)
  );
  const label =
    shift.difference_label || (diff === 0 ? 'Balanced' : diff > 0 ? 'Over' : 'Short');
  const orders = Number(shift.order_count || 0);
  const businessDate = shift.business_date || shift.date || null;
  const breakdown = Array.isArray(shift.payment_breakdown) ? shift.payment_breakdown : [];
  const breakdownRows =
    breakdown.length > 0
      ? breakdown
          .map(
            (row) =>
              `<tr><td>${escapeHtml(methodLabel(row.payment_method))} (${Number(row.orders || 0)})</td><td>${formatPKR(row.sales, { symbol })}</td></tr>`
          )
          .join('')
      : [
          `<tr><td>Cash (${Number(shift.cash_orders || 0)})</td><td>${formatPKR(shift.cash_sales || 0, { symbol })}</td></tr>`,
          `<tr><td>Card (${Number(shift.card_orders || 0)})</td><td>${formatPKR(shift.card_sales || 0, { symbol })}</td></tr>`,
          `<tr><td>Online (${Number(shift.online_orders || 0)})</td><td>${formatPKR(shift.online_sales || 0, { symbol })}</td></tr>`,
          `<tr><td>Other (${Number(shift.other_orders || 0)})</td><td>${formatPKR(shift.other_sales || 0, { symbol })}</td></tr>`,
        ].join('');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>Closing Shift Sales Receipt</title>
<style>
  @page { size: 80mm auto; margin: 3mm; }
  * { box-sizing: border-box; }
  body { font-family: "Courier New", Courier, monospace; padding: 6px 4px; color: #000; width: 72mm; margin: 0 auto; font-size: 12px; }
  .brand { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 8px; }
  .brand h1 { margin: 0; font-size: 18px; letter-spacing: 1px; }
  .brand p { margin: 2px 0 0; font-size: 11px; }
  .meta { margin: 0 0 8px; }
  .meta div { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; font-size: 11px; }
  .rule { border-top: 1px dashed #000; margin: 8px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 5px 0; vertical-align: top; }
  td:last-child { text-align: right; font-weight: 700; white-space: nowrap; }
  tr.section td { padding-top: 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.4px; border-top: 1px dashed #000; }
  tr.total td { border-top: 2px solid #000; border-bottom: 2px solid #000; padding: 7px 0; font-size: 13px; }
  tr.emphasis td { font-size: 13px; }
  .badge { display: inline-block; padding: 1px 5px; border: 1px solid #000; font-size: 10px; margin-left: 4px; }
  .foot { margin-top: 10px; font-size: 10px; text-align: center; line-height: 1.35; }
  .notes { margin-top: 8px; font-size: 11px; }
  .no-print { margin: 10px 0; text-align: center; }
  .no-print button { font-family: inherit; font-size: 13px; font-weight: 700; padding: 8px 14px; cursor: pointer; }
  @media print { .no-print { display: none !important; } }
</style></head><body>
  <div class="no-print"><button type="button" onclick="window.print()">Print Receipt</button></div>
  <div class="brand">
    <h1>MOCCA POS</h1>
    <p>Closing Shift Sales Receipt</p>
  </div>
  <div class="meta">
    <div><span>Today's Date</span><strong>${escapeHtml(formatBusinessDate(businessDate))}</strong></div>
    <div><span>Cashier</span><strong>${escapeHtml(shift.cashier_name || '—')}</strong></div>
    <div><span>Opened</span><strong>${escapeHtml(formatDateTime(shift.opened_at))}</strong></div>
    <div><span>Closed</span><strong>${escapeHtml(formatDateTime(shift.closed_at))}</strong></div>
    <div><span>Total Orders / Transactions</span><strong>${orders}</strong></div>
  </div>
  <div class="rule"></div>
  <table>
    <tr class="section"><td colspan="2">Sales summary</td></tr>
    <tr class="total"><td>Today's Total Sales</td><td>${formatPKR(shift.total_sales || 0, { symbol })}</td></tr>
    <tr><td>Cash Sales (${Number(shift.cash_orders || 0)})</td><td>${formatPKR(shift.cash_sales || 0, { symbol })}</td></tr>
    <tr><td>Card Sales (${Number(shift.card_orders || 0)})</td><td>${formatPKR(shift.card_sales || 0, { symbol })}</td></tr>
    <tr><td>Online Sales (${Number(shift.online_orders || 0)})</td><td>${formatPKR(shift.online_sales || 0, { symbol })}</td></tr>
    <tr><td>Other Sales (${Number(shift.other_orders || 0)})</td><td>${formatPKR(shift.other_sales || 0, { symbol })}</td></tr>
    <tr><td>Discounts</td><td>${formatPKR(shift.total_discounts || 0, { symbol })}</td></tr>
    <tr><td>Refunds (${Number(shift.refund_count || 0)})</td><td>${formatPKR(shift.total_refunds || 0, { symbol })}</td></tr>
    <tr><td>Tax Collected</td><td>${formatPKR(shift.total_tax || 0, { symbol })}</td></tr>
    <tr class="emphasis"><td>Net Sales</td><td>${formatPKR(shift.net_sales || 0, { symbol })}</td></tr>
    <tr class="section"><td colspan="2">Cash drawer</td></tr>
    <tr><td>Opening Cash</td><td>${formatPKR(shift.opening_cash || 0, { symbol })}</td></tr>
    <tr><td>Expected Cash</td><td>${formatPKR(shift.expected_cash || 0, { symbol })}</td></tr>
    <tr class="emphasis"><td>Closing Cash</td><td>${
      shift.actual_cash != null && shift.actual_cash !== ''
        ? formatCashWhole(closingCash, symbol)
        : '—'
    }</td></tr>
    <tr class="emphasis"><td>Actual Cash</td><td>${
      shift.actual_cash != null && shift.actual_cash !== ''
        ? formatCashWhole(closingCash, symbol)
        : '—'
    }</td></tr>
    ${
      shift.actual_cash != null && shift.actual_cash !== ''
        ? `<tr><td>Cash Difference (Over/Short)</td><td>${formatPKR(diff, { symbol })} <span class="badge">${escapeHtml(label)}</span></td></tr>`
        : ''
    }
    <tr><td>Total Expenses</td><td>${formatPKR(shift.total_expenses || 0, { symbol })}</td></tr>
    <tr class="section"><td colspan="2">Payment Method Breakdown</td></tr>
    ${breakdownRows}
  </table>
  <p class="notes"><strong>Note:</strong> ${escapeHtml(shift.notes || '—')}</p>
  <p class="foot">Net Sales = Gross − Discounts − Refunds<br/>Expected Cash = Opening Cash + Cash Sales − Expenses<br/>Thank you</p>
</body></html>`;
}

function printHtmlViaIframe(title, html) {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', title);
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText =
      'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(iframe);
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(safety);
      try {
        iframe.contentWindow?.removeEventListener('afterprint', onAfterPrint);
      } catch {
        /* ignore */
      }
      try {
        iframe.remove();
      } catch {
        /* ignore */
      }
      if (err) reject(err);
      else resolve(true);
    };
    const onAfterPrint = () => finish();
    const safety = setTimeout(() => finish(), 12000);
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        finish(new Error('Failed to prepare closing receipt for printing'));
        return;
      }
      doc.open();
      doc.write(html);
      doc.close();
      iframe.contentWindow.addEventListener('afterprint', onAfterPrint);
      setTimeout(() => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (err) {
          finish(new Error(err.message || 'Failed to print closing receipt'));
        }
      }, 200);
    } catch (err) {
      finish(new Error(err.message || 'Failed to print closing receipt'));
    }
  });
}

export default function OrderHistory() {
  const [orders, setOrders] = useState([]);
  const [settings, setSettings] = useState({});
  const [printConfig, setPrintConfig] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState(null);
  const [shift, setShift] = useState(null);
  const [openOpening, setOpenOpening] = useState(false);
  const [openClosing, setOpenClosing] = useState(false);
  const [openingCash, setOpeningCash] = useState('');
  const [openingAt, setOpeningAt] = useState('');
  const [actualCash, setActualCash] = useState('');
  const [closingAt, setClosingAt] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closingPreview, setClosingPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [lastClosed, setLastClosed] = useState(null);
  const docsRef = useRef(null);
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const symbol = settings.currency_symbol || CURRENCY_SYMBOL;

  async function loadTodayAndShift() {
    const [todayRes, shiftRes] = await Promise.all([
      api.get('/shifts/today-sales'),
      api.get('/shifts/current'),
    ]);
    const todayData = todayRes.data.data;
    setToday(todayData);
    setShift(shiftRes.data.data);
    if (todayData?.last_closed_shift) {
      setLastClosed(todayData.last_closed_shift);
    }
    return shiftRes.data.data;
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [ordersRes, settingsRes, cfgRes] = await Promise.all([
        api.get('/orders', { params: { limit: 100 } }),
        api.get('/settings'),
        api.get('/printers-config'),
        loadTodayAndShift(),
      ]);
      setOrders(ordersRes.data.data || []);
      setSettings(settingsRes.data.data || {});
      setPrintConfig(cfgRes.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadTodayAndShift().catch(() => {});
      }
    }, 15000);
    return () => clearInterval(poll);
  }, []);

  useEffect(() => {
    if (loading) return;
    const action = searchParams.get('action');
    if (!action) return;
    setSearchParams({}, { replace: true });
    if (action === 'opening') {
      if (today?.active_shift) toast.info('A shift is already open');
      else startOpening();
    } else if (action === 'closing') {
      startClosing();
    }
  }, [loading, searchParams, today]);

  async function loadOrder(orderId) {
    const { data } = await api.get(`/orders/${orderId}`);
    setSelected(data.data);
    return data.data;
  }

  async function printAction(orderId, kind) {
    try {
      await loadOrder(orderId);
      setTimeout(async () => {
        try {
          if (kind === 'bill') await docsRef.current?.printBill();
          else if (kind === 'kot') await docsRef.current?.printKot();
          else await docsRef.current?.reprint();
          toast.success(
            kind === 'bill'
              ? 'Bill sent to printer'
              : kind === 'kot'
                ? 'KOT sent to printer'
                : 'KOT and bill reprinted'
          );
        } catch (err) {
          toast.error(err.message || 'Print failed');
        }
      }, 150);
    } catch (err) {
      toast.error(err.message);
    }
  }

  function startOpening() {
    setOpeningCash('');
    setOpeningAt(toDateTimeLocalValue(todayWithTime(DEFAULT_OPEN_TIME)));
    setOpenOpening(true);
  }

  async function fetchClosingPreview(asOfIso) {
    const { data } = await api.get('/shifts/current', {
      params: asOfIso ? { as_of: asOfIso } : undefined,
    });
    return data.data;
  }

  async function startClosing() {
    try {
      const asOf = new Date();
      const preview = await fetchClosingPreview(asOf.toISOString());
      if (!preview) {
        toast.error('Open a shift before closing');
        return;
      }
      setShift(preview);
      setClosingPreview(preview);
      setActualCash(String(Math.round(Number(preview.expected_cash || 0))));
      // Default closing time to now so late orders are not cut off.
      setClosingAt(toDateTimeLocalValue(asOf));
      setCloseNotes('');
      setOpenClosing(true);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function refreshClosingPreview(nextClosingAt) {
    if (!nextClosingAt) return;
    try {
      const asOf = new Date(nextClosingAt);
      if (Number.isNaN(asOf.getTime())) return;
      const preview = await fetchClosingPreview(asOf.toISOString());
      if (!preview) return;
      setClosingPreview(preview);
      setShift(preview);
      setActualCash(String(Math.round(Number(preview.expected_cash || 0))));
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function submitOpening(e) {
    e.preventDefault();
    if (saving) return;
    const amount = roundMoney(openingCash);
    if (Number.isNaN(amount) || amount < 0) {
      toast.error('Enter a valid opening cash amount');
      return;
    }
    if (!openingAt) {
      toast.error('Opening time is required');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('/shifts/open', {
        opening_cash: amount,
        cashier_name: user?.name,
        opened_at: new Date(openingAt).toISOString(),
      });
      setShift(data.data);
      setOpenOpening(false);
      toast.success('Shift opened');
      await loadTodayAndShift();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function submitClosing(e) {
    e.preventDefault();
    if (saving) return;
    const amount = Math.round(Number(actualCash));
    if (Number.isNaN(amount) || amount < 0) {
      toast.error('Enter a valid actual cash count (whole rupees)');
      return;
    }
    if (!closingAt) {
      toast.error('Closing time is required');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('/shifts/close', {
        actual_cash: amount,
        closed_at: new Date(closingAt).toISOString(),
        notes: closeNotes || undefined,
      });
      setLastClosed(data.data);
      setShift(null);
      setClosingPreview(null);
      setOpenClosing(false);
      toast.success('Shift closed');

      const ownerEmail = await deliverOwnerEmailFallback(data.owner_email);
      if (ownerEmail?.success && !ownerEmail?.duplicate) {
        toast.success(ownerEmail.message || 'Closing report emailed to owner');
      } else if (ownerEmail?.duplicate) {
        toast.info(ownerEmail.message || 'Closing email already sent');
      } else if (ownerEmail?.needsActivation) {
        toast.error(ownerEmail.error || ownerEmail.message || 'Activate FormSubmit from Gmail first');
      } else if (ownerEmail?.error) {
        toast.error(`Owner email failed: ${ownerEmail.error}`);
      }

      // Auto-print professional thermal closing summary.
      try {
        const printed = await printClosingReport(data.data, { throwOnBlock: true });
        if (printed) toast.success('Closing summary sent to printer');
      } catch (printErr) {
        toast.error(printErr.message || 'Closing print failed — use Print Report');
      }

      await loadTodayAndShift();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function printClosingReport(report, { throwOnBlock = false } = {}) {
    if (!report) return false;
    try {
      const html = buildClosingReportHtml(report, symbol);
      await printHtmlViaIframe('Closing Shift Sales Receipt', html);
      return true;
    } catch (err) {
      if (throwOnBlock) throw err;
      toast.error(err.message || 'Closing print failed');
      return false;
    }
  }

  function downloadClosingReport(report) {
    if (!report) return;
    const html = buildClosingReportHtml(report, symbol);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mocca-closing-${new Date(report.closed_at || Date.now())
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, '-')}.html`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Closing report downloaded');
  }

  const previewDiff =
    closingPreview && actualCash !== ''
      ? roundMoney(Math.round(Number(actualCash)) - Math.round(Number(closingPreview.expected_cash || 0)))
      : null;

  if (loading) return <Loading label="Loading orders..." />;

  return (
    <div className="page-pad history-page">
      <div className="page-header">
        <div>
          <h2>Order History</h2>
          <p>Review completed sales and manage cashier shifts</p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={startOpening} disabled={!!shift}>
            <DoorOpen size={16} /> Opening
          </button>
          <button type="button" className="btn btn-ghost" onClick={startClosing}>
            <DoorClosed size={16} /> Closing
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/pos')}>
            <ArrowLeft size={16} /> Back to POS
          </button>
        </div>
      </div>

      <div className="stat-grid" style={{ marginBottom: '1rem' }}>
        <div className="stat-card">
          <div>
            <p>Today&apos;s Total Sales</p>
            <h3>{formatPKR(today?.total_sales || 0, { symbol })}</h3>
            <small>
              {today?.order_count || 0} orders · Cash {formatPKR(today?.cash_sales || 0, { symbol })} · Card{' '}
              {formatPKR(today?.card_sales || 0, { symbol })}
              {Number(today?.total_discounts || 0) > 0
                ? ` · Discount ${formatPKR(today.total_discounts, { symbol })}`
                : ''}
            </small>
          </div>
        </div>
        <div className="stat-card">
          <div>
            <p>Shift Status</p>
            <h3>{shift ? 'Open' : 'Closed'}</h3>
            <small>
              {shift
                ? `${shift.cashier_name} · opened ${formatDateTime(shift.opened_at)} · drawer ${formatPKR(shift.opening_cash, { symbol })}`
                : 'Open a shift before closing'}
            </small>
          </div>
        </div>
      </div>

      {lastClosed && (
        <section className="panel" style={{ marginBottom: '1rem' }}>
          <div className="row-between">
            <div>
              <h3>Last closing report</h3>
              <p className="muted-copy">
                Actual cash {formatCashWhole(lastClosed.actual_cash, symbol)} · Diff{' '}
                {formatPKR(lastClosed.cash_difference, { symbol })} (
                {Number(lastClosed.cash_difference) === 0
                  ? 'Balanced'
                  : Number(lastClosed.cash_difference) > 0
                    ? 'Extra'
                    : 'Short'}
                )
              </p>
              <small>
                Opened {formatDateTime(lastClosed.opened_at)} · Closed{' '}
                {formatDateTime(lastClosed.closed_at)}
              </small>
            </div>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={async () => {
                  const printed = await printClosingReport(lastClosed);
                  if (printed) toast.success('Closing receipt sent to printer');
                }}
              >
                Print Report
              </button>
              <button type="button" className="btn btn-primary" onClick={() => downloadClosingReport(lastClosed)}>
                Download Report
              </button>
            </div>
          </div>
        </section>
      )}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order #</th>
              <th>Customer</th>
              <th>Date</th>
              <th>Payment</th>
              <th>Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>{o.order_number}</td>
                <td>{o.customer_name || 'Walk-in'}</td>
                <td>{new Date(o.created_at).toLocaleString()}</td>
                <td className="capitalize">{o.payment_method}</td>
                <td>{formatPKR(o.total, { symbol })}</td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="btn btn-ghost" onClick={() => printAction(o.id, 'bill')}>
                      <Printer size={14} /> Bill
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => printAction(o.id, 'kot')}>
                      <Printer size={14} /> KOT
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => printAction(o.id, 'both')}>
                      Both
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!orders.length && <div className="empty-state">No orders yet</div>}
      </div>

      <Modal open={openOpening} title="Opening Shift" onClose={() => !saving && setOpenOpening(false)}>
        <form className="form-grid" onSubmit={submitOpening}>
          <label>
            Cashier name
            <input value={user?.name || ''} disabled />
          </label>
          <label>
            Opening date & time
            <input
              type="datetime-local"
              step="1"
              required
              value={openingAt}
              onChange={(e) => setOpeningAt(e.target.value)}
            />
          </label>
          <label>
            Opening cash ({symbol})
            <input
              type="number"
              min="0"
              step="1"
              required
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              placeholder="0"
            />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => setOpenOpening(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Opening...' : 'Open Shift'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={openClosing}
        title="Closing Shift"
        onClose={() => !saving && setOpenClosing(false)}
        wide
      >
        <form className="closing-shift-form" onSubmit={submitClosing}>
          <section className="closing-section">
            <h4 className="closing-section-title">Shift details</h4>
            <div className="closing-meta-grid">
              <div className="closing-meta-card">
                <span>Cashier</span>
                <strong>{closingPreview?.cashier_name || user?.name}</strong>
              </div>
              <div className="closing-meta-card">
                <span>Opening time</span>
                <strong>{formatDateTime(closingPreview?.opened_at)}</strong>
              </div>
              <label className="closing-field closing-meta-card closing-field-card">
                <span>Closing date & time</span>
                <input
                  type="datetime-local"
                  step="1"
                  required
                  value={closingAt}
                  onChange={(e) => {
                    const value = e.target.value;
                    setClosingAt(value);
                    refreshClosingPreview(value);
                  }}
                />
              </label>
            </div>
          </section>

          <section className="closing-section">
            <h4 className="closing-section-title">Sales summary</h4>
            <div className="closing-summary-list">
              <div className="summary-row closing-row">
                <span>Opening cash</span>
                <strong>{formatPKR(closingPreview?.opening_cash || 0, { symbol })}</strong>
              </div>
              <div className="summary-row closing-row">
                <span>
                  Cash sales
                  <em>{closingPreview?.cash_orders ?? 0} orders</em>
                </span>
                <strong>{formatPKR(closingPreview?.cash_sales || 0, { symbol })}</strong>
              </div>
              <div className="summary-row closing-row">
                <span>
                  Card sales
                  <em>{closingPreview?.card_orders ?? 0} orders</em>
                </span>
                <strong>{formatPKR(closingPreview?.card_sales || 0, { symbol })}</strong>
              </div>
              <div className="summary-row closing-row">
                <span>
                  Other sales
                  <em>{closingPreview?.other_orders ?? 0} orders</em>
                </span>
                <strong>{formatPKR(closingPreview?.other_sales || 0, { symbol })}</strong>
              </div>
              <div className="summary-row closing-row closing-row-emphasis">
                <span>
                  Total sales
                  <em>{closingPreview?.order_count ?? 0} orders</em>
                </span>
                <strong>{formatPKR(closingPreview?.total_sales || 0, { symbol })}</strong>
              </div>
              <div className="summary-row closing-row">
                <span>Total discount</span>
                <strong>{formatPKR(closingPreview?.total_discounts || 0, { symbol })}</strong>
              </div>
              <div className="summary-row closing-row">
                <span>Total expenses</span>
                <strong>{formatPKR(closingPreview?.total_expenses || 0, { symbol })}</strong>
              </div>
              <div className="summary-row closing-row total">
                <span>Expected cash</span>
                <strong>{formatPKR(closingPreview?.expected_cash || 0, { symbol })}</strong>
              </div>
            </div>
          </section>

          <section className="closing-section closing-reconcile">
            <h4 className="closing-section-title">Cash count</h4>
            <div className="closing-reconcile-grid">
              <label className="closing-field">
                <span>Actual cash count ({symbol})</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value.replace(/\..*$/, ''))}
                  placeholder="e.g. 5000"
                />
                <small className="field-hint">
                  Whole rupees only — displays as {formatCashWhole(actualCash || 5000, symbol)}
                </small>
              </label>
              <div className="closing-result-stack">
                <div className="summary-row closing-row closing-result-card">
                  <span>Actual cash count</span>
                  <strong>{actualCash === '' ? '—' : formatCashWhole(actualCash, symbol)}</strong>
                </div>
                <div
                  className={`summary-row closing-row closing-result-card ${
                    previewDiff == null
                      ? ''
                      : previewDiff === 0
                        ? 'is-balanced'
                        : previewDiff > 0
                          ? 'is-extra'
                          : 'is-short'
                  }`}
                >
                  <span>Cash difference</span>
                  <strong>
                    {previewDiff == null
                      ? '—'
                      : `${formatPKR(previewDiff, { symbol })} (${
                          previewDiff === 0 ? 'Balanced' : previewDiff > 0 ? 'Extra' : 'Short'
                        })`}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          <section className="closing-section">
            <label className="closing-field">
              <span>Notes</span>
              <textarea
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                rows={2}
                placeholder="Optional closing notes"
              />
            </label>
          </section>

          <div className="modal-actions closing-actions">
            <button
              type="button"
              className="btn btn-ghost closing-btn"
              disabled={saving}
              onClick={() => setOpenClosing(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-ghost closing-btn"
              disabled={saving || !closingPreview}
              onClick={async () => {
                try {
                  const closingCashAmount =
                    actualCash === ''
                      ? closingPreview?.actual_cash
                      : Math.round(Number(actualCash));
                  const cashDifference =
                    actualCash === ''
                      ? closingPreview?.cash_difference
                      : roundMoney(
                          Math.round(Number(actualCash)) -
                            Math.round(Number(closingPreview?.expected_cash || 0))
                        );
                  const report = {
                    ...closingPreview,
                    notes: closeNotes || closingPreview?.notes || '',
                    closed_at: closingAt ? new Date(closingAt).toISOString() : closingPreview?.closed_at,
                    actual_cash: closingCashAmount,
                    closing_cash: closingCashAmount,
                    cash_difference: cashDifference,
                    difference_label:
                      cashDifference == null
                        ? null
                        : Number(cashDifference) === 0
                          ? 'Balanced'
                          : Number(cashDifference) > 0
                            ? 'Over'
                            : 'Short',
                  };
                  const printed = await printClosingReport(report, { throwOnBlock: true });
                  if (printed) toast.success('Closing receipt sent to printer');
                } catch (err) {
                  toast.error(err.message || 'Print failed');
                }
              }}
            >
              <Printer size={16} /> Print
            </button>
            <button type="submit" className="btn btn-primary closing-btn" disabled={saving}>
              {saving ? 'Closing...' : 'Close Shift'}
            </button>
          </div>
        </form>
      </Modal>

      <OrderDocuments
        ref={docsRef}
        order={selected}
        printer={printConfig?.billPrinter || printConfig?.kotPrinter}
        billPrinter={printConfig?.billPrinter}
        kotPrinter={printConfig?.kotPrinter}
        printMode={printConfig?.printMode || 'separate'}
        restaurant={{
          name: settings.restaurant_name,
          address: settings.address,
          phone: settings.phone,
          receipt_footer: settings.receipt_footer,
        }}
        symbol={symbol}
      />
    </div>
  );
}
