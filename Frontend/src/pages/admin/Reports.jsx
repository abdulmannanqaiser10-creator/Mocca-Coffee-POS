import { useEffect, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loading from '../../components/Loading';
import { formatPKR } from '../../utils/currency';

function toInputDate(d) {
  return d.toISOString().slice(0, 10);
}

function formatTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function capitalize(value) {
  if (!value) return '—';
  return String(value).charAt(0).toUpperCase() + String(value).slice(1);
}

function num(value) {
  return Number(value || 0);
}

export default function Reports() {
  const [from, setFrom] = useState(toInputDate(new Date(Date.now() - 30 * 86400000)));
  const [to, setTo] = useState(toInputDate(new Date()));
  const [data, setData] = useState(null);
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();

  async function load(nextFrom = from, nextTo = to) {
    setLoading(true);
    try {
      const [salesRes, settingsRes] = await Promise.all([
        api.get('/reports/sales', {
          params: {
            from: `${nextFrom}T00:00:00.000Z`,
            to: `${nextTo}T23:59:59.999Z`,
          },
        }),
        api.get('/settings'),
      ]);
      setData(salesRes.data.data);
      setSettings(settingsRes.data.data || {});
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function businessName() {
    return settings.restaurant_name || settings.business_name || 'Mocca Restaurant';
  }

  function orderRows() {
    return data?.orders || data?.recentOrders || [];
  }

  function exportExcel() {
    if (!data) return;
    setExporting(true);
    try {
      const wb = XLSX.utils.book_new();
      const biz = businessName();
      const generated = new Date().toLocaleString('en-PK');

      const summarySheet = XLSX.utils.aoa_to_sheet([
        ['Business', biz],
        ['Report', 'Complete Sales Report'],
        ['From', from],
        ['To', to],
        ['Generated', generated],
        [],
        ['Metric', 'Value (PKR / Count)'],
        ['Total Sales / Revenue (PKR)', num(data.summary.revenue)],
        ['Subtotal (PKR)', num(data.summary.subtotal)],
        ['Tax Collected (PKR)', num(data.summary.tax)],
        ['Discounts (PKR)', num(data.summary.discounts)],
        ['Expenses (PKR)', num(data.summary.expenses)],
        ['Net Revenue (PKR)', num(data.summary.net_revenue)],
        ['Completed Orders', num(data.summary.order_count)],
        ['Average Ticket (PKR)', num(data.summary.avg_ticket)],
        ['Min Ticket (PKR)', num(data.summary.min_ticket)],
        ['Max Ticket (PKR)', num(data.summary.max_ticket)],
        ['Total Orders (all statuses)', num(data.orderStats?.total_orders)],
        ['Cancelled Orders', num(data.orderStats?.cancelled_orders)],
        ['Other Orders', num(data.orderStats?.other_orders)],
        ['Avg Items / Order', Number(data.orderStats?.avg_items_per_order || 0).toFixed(2)],
        ['Expense Records', num(data.summary.expense_count)],
      ]);
      summarySheet['!cols'] = [{ wch: 32 }, { wch: 22 }];
      XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

      const paymentSheet = XLSX.utils.aoa_to_sheet([
        ['Payment Method', 'Orders', 'Revenue (PKR)', 'Tax (PKR)'],
        ...(data.byPayment || []).map((r) => [
          capitalize(r.payment_method),
          num(r.orders),
          num(r.revenue),
          num(r.tax),
        ]),
        [],
        [
          'TOTAL',
          (data.byPayment || []).reduce((s, r) => s + num(r.orders), 0),
          (data.byPayment || []).reduce((s, r) => s + num(r.revenue), 0),
          (data.byPayment || []).reduce((s, r) => s + num(r.tax), 0),
        ],
      ]);
      paymentSheet['!cols'] = [{ wch: 18 }, { wch: 10 }, { wch: 16 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, paymentSheet, 'Payment Methods');

      const dailySheet = XLSX.utils.aoa_to_sheet([
        ['Day', 'Orders', 'Revenue (PKR)', 'Tax (PKR)', 'Avg Ticket (PKR)'],
        ...(data.byDay || []).map((r) => [
          r.day,
          num(r.orders),
          num(r.revenue),
          num(r.tax),
          num(r.avg_ticket),
        ]),
        [],
        [
          'TOTAL',
          num(data.summary.order_count),
          num(data.summary.revenue),
          num(data.summary.tax),
          num(data.summary.avg_ticket),
        ],
      ]);
      dailySheet['!cols'] = [{ wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 14 }, { wch: 16 }];
      XLSX.utils.book_append_sheet(wb, dailySheet, 'Daily Breakdown');

      const itemsSheet = XLSX.utils.aoa_to_sheet([
        ['Item', 'Quantity Sold', 'Orders', 'Revenue (PKR)'],
        ...(data.byItem || []).map((r) => [
          r.item_name,
          num(r.quantity),
          num(r.orders),
          num(r.revenue),
        ]),
        [],
        [
          'TOTAL',
          (data.byItem || []).reduce((s, r) => s + num(r.quantity), 0),
          '',
          (data.byItem || []).reduce((s, r) => s + num(r.revenue), 0),
        ],
      ]);
      itemsSheet['!cols'] = [{ wch: 28 }, { wch: 14 }, { wch: 10 }, { wch: 16 }];
      XLSX.utils.book_append_sheet(wb, itemsSheet, 'Top Selling Items');

      const cashierSheet = XLSX.utils.aoa_to_sheet([
        ['Cashier', 'Orders', 'Revenue (PKR)', 'Avg Ticket (PKR)', 'Tax (PKR)'],
        ...(data.byCashier || []).map((r) => [
          r.cashier_name,
          num(r.orders),
          num(r.revenue),
          num(r.avg_ticket),
          num(r.tax),
        ]),
        [],
        [
          'TOTAL',
          (data.byCashier || []).reduce((s, r) => s + num(r.orders), 0),
          (data.byCashier || []).reduce((s, r) => s + num(r.revenue), 0),
          '',
          (data.byCashier || []).reduce((s, r) => s + num(r.tax), 0),
        ],
      ]);
      cashierSheet['!cols'] = [{ wch: 22 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, cashierSheet, 'Cashier Performance');

      const hourSheet = XLSX.utils.aoa_to_sheet([
        ['Hour', 'Orders', 'Revenue (PKR)'],
        ...(data.byHour || []).map((r) => [r.hour, num(r.orders), num(r.revenue)]),
      ]);
      hourSheet['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 16 }];
      XLSX.utils.book_append_sheet(wb, hourSheet, 'Hourly Stats');

      const recentSheet = XLSX.utils.aoa_to_sheet([
        ['Order', 'Customer', 'Cashier', 'Payment', 'Total', 'Time'],
        ...orderRows().map((r) => [
          r.order_number,
          r.customer_name || 'Walk-in',
          r.cashier_name || '—',
          capitalize(r.payment_method),
          num(r.total),
          formatTime(r.created_at),
        ]),
      ]);
      recentSheet['!cols'] = [
        { wch: 16 },
        { wch: 20 },
        { wch: 18 },
        { wch: 12 },
        { wch: 12 },
        { wch: 22 },
      ];
      XLSX.utils.book_append_sheet(wb, recentSheet, 'Recent Orders');

      const statsSheet = XLSX.utils.aoa_to_sheet([
        ['Order Statistic', 'Value'],
        ['Total Orders', num(data.orderStats?.total_orders)],
        ['Completed Orders', num(data.orderStats?.completed_orders)],
        ['Cancelled Orders', num(data.orderStats?.cancelled_orders)],
        ['Other Orders', num(data.orderStats?.other_orders)],
        ['Completed Revenue (PKR)', num(data.orderStats?.completed_revenue)],
        ['Average Items per Order', Number(data.orderStats?.avg_items_per_order || 0).toFixed(2)],
        ['Expense Total (PKR)', num(data.summary.expenses)],
        ['Expense Count', num(data.summary.expense_count)],
        ['Net Revenue (PKR)', num(data.summary.net_revenue)],
      ]);
      statsSheet['!cols'] = [{ wch: 28 }, { wch: 18 }];
      XLSX.utils.book_append_sheet(wb, statsSheet, 'Order Statistics');

      XLSX.writeFile(wb, `mocca-complete-report-${from}_to_${to}.xlsx`);
      toast.success('Excel report downloaded with all data');
    } catch (err) {
      toast.error(err.message || 'Excel export failed');
    } finally {
      setExporting(false);
    }
  }

  function addPdfSection(doc, title, head, body, startY) {
    const pageHeight = doc.internal.pageSize.getHeight();
    let y = startY;
    if (y > pageHeight - 120) {
      doc.addPage();
      y = 40;
    }
    doc.setFontSize(12);
    doc.setTextColor(60, 40, 28);
    doc.text(title, 40, y);
    autoTable(doc, {
      startY: y + 8,
      head: [head],
      body,
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [107, 70, 50], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 243, 236] },
      margin: { left: 40, right: 40 },
    });
    return doc.lastAutoTable.finalY + 20;
  }

  function exportPdf() {
    if (!data) return;
    setExporting(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const biz = businessName();
      const pageWidth = doc.internal.pageSize.getWidth();

      doc.setFillColor(107, 70, 50);
      doc.rect(0, 0, pageWidth, 72, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18);
      doc.text(biz, 40, 32);
      doc.setFontSize(11);
      doc.text('Complete Sales Report', 40, 50);
      doc.setFontSize(9);
      doc.text(`Period: ${from} to ${to}`, 40, 64);
      doc.text(`Generated: ${new Date().toLocaleString('en-PK')}`, pageWidth - 40, 64, {
        align: 'right',
      });

      let y = 92;
      doc.setTextColor(40, 30, 24);

      y = addPdfSection(
        doc,
        'Total Sales & Revenue',
        ['Metric', 'Value'],
        [
          ['Total Revenue', formatPKR(data.summary.revenue)],
          ['Subtotal', formatPKR(data.summary.subtotal)],
          ['Tax Collected', formatPKR(data.summary.tax)],
          ['Discounts', formatPKR(data.summary.discounts)],
          ['Expenses', formatPKR(data.summary.expenses)],
          ['Net Revenue', formatPKR(data.summary.net_revenue)],
          ['Completed Orders', String(num(data.summary.order_count))],
          ['Average Ticket', formatPKR(data.summary.avg_ticket)],
          ['Min Ticket', formatPKR(data.summary.min_ticket)],
          ['Max Ticket', formatPKR(data.summary.max_ticket)],
        ],
        y
      );

      y = addPdfSection(
        doc,
        'Order Statistics',
        ['Statistic', 'Value'],
        [
          ['Total Orders', String(num(data.orderStats?.total_orders))],
          ['Completed', String(num(data.orderStats?.completed_orders))],
          ['Cancelled', String(num(data.orderStats?.cancelled_orders))],
          ['Other', String(num(data.orderStats?.other_orders))],
          ['Avg Items / Order', Number(data.orderStats?.avg_items_per_order || 0).toFixed(2)],
        ],
        y
      );

      y = addPdfSection(
        doc,
        'Payment Methods',
        ['Payment', 'Orders', 'Revenue', 'Tax'],
        (data.byPayment || []).map((r) => [
          capitalize(r.payment_method),
          String(num(r.orders)),
          formatPKR(r.revenue),
          formatPKR(r.tax),
        ]),
        y
      );

      y = addPdfSection(
        doc,
        'Cashier Performance',
        ['Cashier', 'Orders', 'Revenue', 'Avg Ticket'],
        (data.byCashier || []).map((r) => [
          r.cashier_name,
          String(num(r.orders)),
          formatPKR(r.revenue),
          formatPKR(r.avg_ticket),
        ]),
        y
      );

      y = addPdfSection(
        doc,
        'Top Selling Items',
        ['Item', 'Qty', 'Orders', 'Revenue'],
        (data.byItem || []).map((r) => [
          r.item_name,
          String(num(r.quantity)),
          String(num(r.orders)),
          formatPKR(r.revenue),
        ]),
        y
      );

      y = addPdfSection(
        doc,
        'Daily Breakdown',
        ['Day', 'Orders', 'Revenue', 'Avg Ticket'],
        (data.byDay || []).map((r) => [
          r.day,
          String(num(r.orders)),
          formatPKR(r.revenue),
          formatPKR(r.avg_ticket),
        ]),
        y
      );

      y = addPdfSection(
        doc,
        'Hourly Stats',
        ['Hour', 'Orders', 'Revenue'],
        (data.byHour || []).map((r) => [r.hour, String(num(r.orders)), formatPKR(r.revenue)]),
        y
      );

      addPdfSection(
        doc,
        'Recent Orders',
        ['Order', 'Customer', 'Cashier', 'Payment', 'Total', 'Time'],
        orderRows().map((r) => [
          r.order_number,
          r.customer_name || 'Walk-in',
          r.cashier_name || '—',
          capitalize(r.payment_method),
          formatPKR(r.total),
          formatTime(r.created_at),
        ]),
        y
      );

      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i += 1) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(140, 120, 110);
        doc.text(
          `Powered By Lexcore Solution · Page ${i} of ${pageCount}`,
          pageWidth / 2,
          doc.internal.pageSize.getHeight() - 18,
          { align: 'center' }
        );
      }

      doc.save(`mocca-complete-report-${from}_to_${to}.pdf`);
      toast.success('PDF report downloaded with all data');
    } catch (err) {
      toast.error(err.message || 'PDF export failed');
    } finally {
      setExporting(false);
    }
  }

  const previewOrders = orderRows().slice(0, 25);

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Sales Reports</h3>
          <p>Complete revenue, orders, cashiers and item performance</p>
        </div>
        <div className="filter-row">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          <button type="button" className="btn btn-primary" onClick={() => load()}>
            Apply
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!data || exporting}
            onClick={exportExcel}
          >
            <FileSpreadsheet size={16} /> {exporting ? 'Exporting...' : 'Export Excel'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!data || exporting}
            onClick={exportPdf}
          >
            <FileText size={16} /> {exporting ? 'Exporting...' : 'Export PDF'}
          </button>
        </div>
      </div>

      {loading || !data ? (
        <Loading />
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat-card">
              <div>
                <p>Total Revenue</p>
                <h3>{formatPKR(data.summary.revenue)}</h3>
              </div>
            </div>
            <div className="stat-card">
              <div>
                <p>Completed Orders</p>
                <h3>{data.summary.order_count}</h3>
              </div>
            </div>
            <div className="stat-card">
              <div>
                <p>Avg Ticket</p>
                <h3>{formatPKR(data.summary.avg_ticket)}</h3>
              </div>
            </div>
            <div className="stat-card">
              <div>
                <p>Net Revenue</p>
                <h3>{formatPKR(data.summary.net_revenue)}</h3>
              </div>
            </div>
          </div>

          <div className="two-col">
            <section className="panel">
              <h3>Payment Methods</h3>
              <ul className="simple-list">
                {(data.byPayment || []).map((row) => (
                  <li key={row.payment_method}>
                    <span className="capitalize">{row.payment_method}</span>
                    <strong>
                      {row.orders} · {formatPKR(row.revenue)}
                    </strong>
                  </li>
                ))}
                {!data.byPayment?.length && <li className="empty-state">No data</li>}
              </ul>
            </section>
            <section className="panel">
              <h3>Cashier Performance</h3>
              <ul className="simple-list">
                {(data.byCashier || []).map((row) => (
                  <li key={row.cashier_name}>
                    <span>{row.cashier_name}</span>
                    <strong>
                      {row.orders} · {formatPKR(row.revenue)}
                    </strong>
                  </li>
                ))}
                {!data.byCashier?.length && <li className="empty-state">No data</li>}
              </ul>
            </section>
          </div>

          <div className="two-col">
            <section className="panel">
              <h3>Top Selling Items</h3>
              <ul className="simple-list">
                {(data.byItem || []).slice(0, 12).map((row) => (
                  <li key={row.item_name}>
                    <span>{row.item_name}</span>
                    <strong>
                      {row.quantity} · {formatPKR(row.revenue)}
                    </strong>
                  </li>
                ))}
                {!data.byItem?.length && <li className="empty-state">No data</li>}
              </ul>
            </section>
            <section className="panel">
              <h3>Order Statistics</h3>
              <ul className="simple-list">
                <li>
                  <span>Total Orders</span>
                  <strong>{data.orderStats?.total_orders ?? 0}</strong>
                </li>
                <li>
                  <span>Completed</span>
                  <strong>{data.orderStats?.completed_orders ?? 0}</strong>
                </li>
                <li>
                  <span>Cancelled</span>
                  <strong>{data.orderStats?.cancelled_orders ?? 0}</strong>
                </li>
                <li>
                  <span>Avg Items / Order</span>
                  <strong>{Number(data.orderStats?.avg_items_per_order || 0).toFixed(2)}</strong>
                </li>
                <li>
                  <span>Expenses</span>
                  <strong>{formatPKR(data.summary.expenses)}</strong>
                </li>
              </ul>
            </section>
          </div>

          <section className="panel">
            <div className="row-between" style={{ marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>Recent Orders</h3>
              <small>
                Showing {previewOrders.length} of {orderRows().length} · Full list included in
                Excel/PDF
              </small>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Cashier</th>
                    <th>Payment</th>
                    <th>Total</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {previewOrders.map((row) => (
                    <tr key={`${row.order_number}-${row.created_at}`}>
                      <td>{row.order_number}</td>
                      <td>{row.customer_name || 'Walk-in'}</td>
                      <td>{row.cashier_name || '—'}</td>
                      <td className="capitalize">{row.payment_method}</td>
                      <td>{formatPKR(row.total)}</td>
                      <td>{formatTime(row.created_at)}</td>
                    </tr>
                  ))}
                  {!previewOrders.length && (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        No orders in this range
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <h3>Daily Breakdown</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Orders</th>
                    <th>Revenue</th>
                    <th>Avg Ticket</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.byDay || []).map((row) => (
                    <tr key={row.day}>
                      <td>{row.day}</td>
                      <td>{row.orders}</td>
                      <td>{formatPKR(row.revenue)}</td>
                      <td>{formatPKR(row.avg_ticket)}</td>
                    </tr>
                  ))}
                  {!data.byDay?.length && (
                    <tr>
                      <td colSpan={4} className="empty-state">
                        No sales in this range
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
