const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

function periodBounds(period = 'week', nowInput) {
  const now = nowInput ? new Date(nowInput) : new Date();
  const end = new Date(now);
  const start = new Date(now);
  let bucket = 'day';
  let labelFormat = 'YYYY-MM-DD';

  switch (period) {
    case 'day':
      start.setHours(0, 0, 0, 0);
      bucket = 'hour';
      labelFormat = 'HH24:00';
      break;
    case 'month':
      start.setDate(start.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      bucket = 'day';
      labelFormat = 'YYYY-MM-DD';
      break;
    case 'year':
      start.setMonth(start.getMonth() - 11, 1);
      start.setHours(0, 0, 0, 0);
      bucket = 'month';
      labelFormat = 'YYYY-MM';
      break;
    case 'week':
    default:
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      bucket = 'day';
      labelFormat = 'YYYY-MM-DD';
      break;
  }

  return { start, end, bucket, labelFormat, period };
}

async function getDashboardResetAt() {
  const res = await pool.query(
    `SELECT value FROM settings WHERE key = 'dashboard_reset_at' LIMIT 1`
  );
  if (!res.rows[0]?.value) return null;
  const d = new Date(res.rows[0].value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function maxDate(a, b) {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

const dashboard = asyncHandler(async (req, res) => {
  const period = ['day', 'week', 'month', 'year'].includes(req.query.period)
    ? req.query.period
    : 'week';
  // Anchor all dashboard windows to Postgres time so Node clock skew cannot hide sales.
  const dbNowRes = await pool.query('SELECT NOW() AS now');
  const dbNow = new Date(dbNowRes.rows[0].now);
  const { start, end, bucket, labelFormat } = periodBounds(period, dbNow);
  const resetAt = await getDashboardResetAt();
  const endIso = end.toISOString();
  const resetIso = resetAt ? resetAt.toISOString() : null;
  const periodFrom = maxDate(start, resetAt) || start;
  const periodParams = [periodFrom.toISOString()];

  const trendSql =
    bucket === 'hour'
      ? `SELECT TO_CHAR(created_at, 'HH24:00') AS label,
               SUM(total)::float AS revenue,
               COUNT(*)::int AS orders
         FROM orders
         WHERE created_at >= $1 AND created_at <= NOW() AND status = 'completed'
           AND deleted_at IS NULL
         GROUP BY 1 ORDER BY 1 ASC`
      : bucket === 'month'
        ? `SELECT TO_CHAR(created_at, 'YYYY-MM') AS label,
                 SUM(total)::float AS revenue,
                 COUNT(*)::int AS orders
           FROM orders
           WHERE created_at >= $1 AND created_at <= NOW() AND status = 'completed'
             AND deleted_at IS NULL
           GROUP BY 1 ORDER BY 1 ASC`
        : `SELECT TO_CHAR(created_at, 'YYYY-MM-DD') AS label,
                 SUM(total)::float AS revenue,
                 COUNT(*)::int AS orders
           FROM orders
           WHERE created_at >= $1 AND created_at <= NOW() AND status = 'completed'
             AND deleted_at IS NULL
           GROUP BY 1 ORDER BY 1 ASC`;

  const todayClause = resetIso
    ? `created_at::date = CURRENT_DATE AND created_at >= $1::timestamptz AND status = 'completed' AND deleted_at IS NULL`
    : `created_at::date = CURRENT_DATE AND status = 'completed' AND deleted_at IS NULL`;
  const todayParams = resetIso ? [resetIso] : [];

  const recentClause = resetIso
    ? `WHERE o.created_at >= $1::timestamptz AND o.deleted_at IS NULL`
    : `WHERE o.deleted_at IS NULL`;
  const recentParams = resetIso ? [resetIso] : [];

  const customerClause = resetIso
    ? `WHERE created_at >= $1::timestamptz`
    : '';
  const customerParams = resetIso ? [resetIso] : [];

  const expenseClause = resetIso
    ? `WHERE expense_date >= $1::date`
    : '';
  const expenseParams = resetIso ? [resetIso.slice(0, 10)] : [];

  const weekFrom = maxDate(new Date(dbNow.getTime() - 7 * 86400000), resetAt);
  const monthFrom = maxDate(new Date(dbNow.getTime() - 30 * 86400000), resetAt);
  const yearFrom = maxDate(new Date(dbNow.getTime() - 365 * 86400000), resetAt);

  const [
    periodSummary,
    salesToday,
    ordersToday,
    lowStock,
    topItems,
    recentOrders,
    salesTrend,
    paymentMix,
    menuCount,
    customerCount,
    weekSummary,
    monthSummary,
    yearSummary,
    expenseSummary,
  ] = await Promise.all([
    pool.query(
      `SELECT COALESCE(SUM(total),0)::float AS revenue,
              COUNT(*)::int AS orders,
              COALESCE(AVG(total),0)::float AS avg_ticket
       FROM orders
       WHERE created_at >= $1 AND created_at <= NOW() AND status = 'completed'
         AND deleted_at IS NULL`,
      periodParams
    ),
    pool.query(
      `SELECT COALESCE(SUM(total),0)::float AS revenue,
              COUNT(*)::int AS orders
       FROM orders WHERE ${todayClause}`,
      todayParams
    ),
    pool.query(
      `SELECT COUNT(*)::int AS c FROM orders
       WHERE created_at::date = CURRENT_DATE
         AND deleted_at IS NULL
       ${resetIso ? 'AND created_at >= $1::timestamptz' : ''}`,
      todayParams
    ),
    pool.query(
      `SELECT COUNT(*)::int AS c
       FROM inventory i
       JOIN menu_items m ON m.id = i.menu_item_id
       WHERE m.is_active = TRUE AND i.quantity <= i.low_stock_threshold`
    ),
    pool.query(
      `SELECT oi.item_name, SUM(oi.quantity)::float AS qty, SUM(oi.line_total)::float AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.created_at >= $1 AND o.created_at <= NOW() AND o.status = 'completed'
         AND o.deleted_at IS NULL
       GROUP BY oi.item_name
       ORDER BY qty DESC
       LIMIT 8`,
      periodParams
    ),
    pool.query(
      `SELECT o.id, o.order_number, o.total, o.payment_method, o.created_at,
              s.name AS cashier_name,
              COALESCE(NULLIF(o.customer_name, ''), c.name) AS customer_name
       FROM orders o
       LEFT JOIN staff s ON s.id = o.cashier_id
       LEFT JOIN customers c ON c.id = o.customer_id
       ${recentClause}
       ORDER BY o.created_at DESC
       LIMIT 10`,
      recentParams
    ),
    pool.query(trendSql, periodParams),
    pool.query(
      `SELECT payment_method, COUNT(*)::int AS orders, COALESCE(SUM(total),0)::float AS revenue
       FROM orders
       WHERE created_at >= $1 AND created_at <= NOW() AND status = 'completed'
         AND deleted_at IS NULL
       GROUP BY payment_method
       ORDER BY revenue DESC`,
      periodParams
    ),
    pool.query(`SELECT COUNT(*)::int AS c FROM menu_items WHERE is_active = TRUE`),
    pool.query(`SELECT COUNT(*)::int AS c FROM customers ${customerClause}`, customerParams),
    pool.query(
      `SELECT COALESCE(SUM(total),0)::float AS revenue, COUNT(*)::int AS orders
       FROM orders
       WHERE created_at >= $1 AND status = 'completed' AND deleted_at IS NULL`,
      [weekFrom.toISOString()]
    ),
    pool.query(
      `SELECT COALESCE(SUM(total),0)::float AS revenue, COUNT(*)::int AS orders
       FROM orders
       WHERE created_at >= $1 AND status = 'completed' AND deleted_at IS NULL`,
      [monthFrom.toISOString()]
    ),
    pool.query(
      `SELECT COALESCE(SUM(total),0)::float AS revenue, COUNT(*)::int AS orders
       FROM orders
       WHERE created_at >= $1 AND status = 'completed' AND deleted_at IS NULL`,
      [yearFrom.toISOString()]
    ),
    pool.query(
      `SELECT COALESCE(SUM(amount),0)::float AS total
       FROM expenses ${expenseClause}`,
      expenseParams
    ).catch(() => ({ rows: [{ total: 0 }] })),
  ]);

  res.json({
    success: true,
    data: {
      period,
      periodRange: { from: periodFrom.toISOString(), to: end.toISOString(), bucket, labelFormat },
      dashboardResetAt: resetIso,
      todayRevenue: salesToday.rows[0].revenue,
      todayOrders: salesToday.rows[0].orders,
      periodRevenue: periodSummary.rows[0].revenue,
      periodOrders: periodSummary.rows[0].orders,
      periodAvgTicket: periodSummary.rows[0].avg_ticket,
      weekRevenue: weekSummary.rows[0].revenue,
      weekOrders: weekSummary.rows[0].orders,
      monthRevenue: monthSummary.rows[0].revenue,
      monthOrders: monthSummary.rows[0].orders,
      yearRevenue: yearSummary.rows[0].revenue,
      yearOrders: yearSummary.rows[0].orders,
      lowStockCount: lowStock.rows[0].c,
      activeMenuItems: menuCount.rows[0].c,
      customers: customerCount.rows[0].c,
      totalExpenses: expenseSummary.rows[0]?.total || 0,
      topItems: topItems.rows,
      recentOrders: recentOrders.rows,
      salesTrend: salesTrend.rows.map((r) => ({
        label: r.label,
        day: r.label,
        revenue: r.revenue,
        orders: r.orders,
      })),
      paymentMix: paymentMix.rows,
    },
  });
});

const sales = asyncHandler(async (req, res) => {
  const dbNowRes = await pool.query('SELECT NOW() AS now');
  const dbNow = new Date(dbNowRes.rows[0].now);
  let from = req.query.from || new Date(dbNow.getTime() - 30 * 86400000).toISOString();
  const to = req.query.to || dbNow.toISOString();
  const resetAt = await getDashboardResetAt();
  if (resetAt && new Date(from) < resetAt) from = resetAt.toISOString();

  const [
    summary,
    byPayment,
    byDay,
    byItem,
    byCashier,
    orderStats,
    orders,
    expenses,
    hourly,
  ] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*)::int AS order_count,
         COALESCE(SUM(subtotal),0)::float AS subtotal,
         COALESCE(SUM(discount_amount),0)::float AS discounts,
         COALESCE(SUM(tax_amount),0)::float AS tax,
         COALESCE(SUM(total),0)::float AS revenue,
         COALESCE(AVG(total),0)::float AS avg_ticket,
         COALESCE(MIN(total),0)::float AS min_ticket,
         COALESCE(MAX(total),0)::float AS max_ticket
       FROM orders
       WHERE created_at >= $1 AND created_at <= $2 AND status = 'completed'
         AND deleted_at IS NULL`,
      [from, to]
    ),
    pool.query(
      `SELECT payment_method, COUNT(*)::int AS orders, SUM(total)::float AS revenue,
              COALESCE(SUM(tax_amount),0)::float AS tax
       FROM orders
       WHERE created_at >= $1 AND created_at <= $2 AND status = 'completed'
         AND deleted_at IS NULL
       GROUP BY payment_method
       ORDER BY revenue DESC`,
      [from, to]
    ),
    pool.query(
      `SELECT TO_CHAR(created_at, 'YYYY-MM-DD') AS day,
              COUNT(*)::int AS orders,
              SUM(total)::float AS revenue,
              COALESCE(SUM(tax_amount),0)::float AS tax,
              COALESCE(AVG(total),0)::float AS avg_ticket
       FROM orders
       WHERE created_at >= $1 AND created_at <= $2 AND status = 'completed'
         AND deleted_at IS NULL
       GROUP BY 1
       ORDER BY 1 ASC`,
      [from, to]
    ),
    pool.query(
      `SELECT oi.item_name,
              SUM(oi.quantity)::float AS quantity,
              SUM(oi.line_total)::float AS revenue,
              COUNT(DISTINCT oi.order_id)::int AS orders
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status = 'completed'
         AND o.deleted_at IS NULL
       GROUP BY oi.item_name
       ORDER BY quantity DESC, revenue DESC`,
      [from, to]
    ),
    pool.query(
      `SELECT COALESCE(s.name, 'Unassigned') AS cashier_name,
              COUNT(*)::int AS orders,
              COALESCE(SUM(o.total),0)::float AS revenue,
              COALESCE(AVG(o.total),0)::float AS avg_ticket,
              COALESCE(SUM(o.tax_amount),0)::float AS tax
       FROM orders o
       LEFT JOIN staff s ON s.id = o.cashier_id
       WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status = 'completed'
         AND o.deleted_at IS NULL
       GROUP BY COALESCE(s.name, 'Unassigned')
       ORDER BY revenue DESC`,
      [from, to]
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS total_orders,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_orders,
         COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_orders,
         COUNT(*) FILTER (WHERE status NOT IN ('completed', 'cancelled'))::int AS other_orders,
         COALESCE(SUM(total) FILTER (WHERE status = 'completed'),0)::float AS completed_revenue,
         COALESCE(
           (SELECT AVG(item_count)::float
            FROM (
              SELECT COUNT(*)::float AS item_count
              FROM order_items oi
              JOIN orders o2 ON o2.id = oi.order_id
              WHERE o2.created_at >= $1 AND o2.created_at <= $2 AND o2.status = 'completed'
                AND o2.deleted_at IS NULL
              GROUP BY oi.order_id
            ) t),
           0
         )::float AS avg_items_per_order
       FROM orders
       WHERE created_at >= $1 AND created_at <= $2
         AND deleted_at IS NULL`,
      [from, to]
    ),
    pool.query(
      `SELECT o.order_number,
              COALESCE(NULLIF(o.customer_name, ''), c.name, 'Walk-in') AS customer_name,
              COALESCE(s.name, '—') AS cashier_name,
              o.payment_method,
              o.total::float AS total,
              o.created_at,
              o.status,
              o.subtotal::float AS subtotal,
              o.tax_amount::float AS tax_amount,
              o.discount_amount::float AS discount_amount
       FROM orders o
       LEFT JOIN staff s ON s.id = o.cashier_id
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE o.created_at >= $1 AND o.created_at <= $2
         AND o.deleted_at IS NULL
       ORDER BY o.created_at DESC`,
      [from, to]
    ),
    pool.query(
      `SELECT COALESCE(SUM(amount),0)::float AS total,
              COUNT(*)::int AS count
       FROM expenses
       WHERE expense_date >= $1::date AND expense_date <= $2::date`,
      [from.slice(0, 10), to.slice(0, 10)]
    ).catch(() => ({ rows: [{ total: 0, count: 0 }] })),
    pool.query(
      `SELECT TO_CHAR(created_at, 'HH24:00') AS hour,
              COUNT(*)::int AS orders,
              COALESCE(SUM(total),0)::float AS revenue
       FROM orders
       WHERE created_at >= $1 AND created_at <= $2 AND status = 'completed'
         AND deleted_at IS NULL
       GROUP BY 1
       ORDER BY 1 ASC`,
      [from, to]
    ),
  ]);

  const stats = orderStats.rows[0] || {};
  const expenseRow = expenses.rows[0] || { total: 0, count: 0 };
  const completedRevenue = Number(summary.rows[0]?.revenue || 0);
  const expenseTotal = Number(expenseRow.total || 0);

  res.json({
    success: true,
    data: {
      range: { from, to },
      summary: {
        ...summary.rows[0],
        expenses: expenseTotal,
        expense_count: Number(expenseRow.count || 0),
        net_revenue: completedRevenue - expenseTotal,
      },
      orderStats: {
        total_orders: Number(stats.total_orders || 0),
        completed_orders: Number(stats.completed_orders || 0),
        cancelled_orders: Number(stats.cancelled_orders || 0),
        other_orders: Number(stats.other_orders || 0),
        completed_revenue: Number(stats.completed_revenue || 0),
        avg_items_per_order: Number(stats.avg_items_per_order || 0),
      },
      byPayment: byPayment.rows,
      byDay: byDay.rows,
      byItem: byItem.rows,
      byCashier: byCashier.rows,
      byHour: hourly.rows,
      orders: orders.rows,
      recentOrders: orders.rows,
      dashboardResetAt: resetAt ? resetAt.toISOString() : null,
    },
  });
});

const resetDashboard = asyncHandler(async (req, res) => {
  // Persist Postgres CLOCK_TIMESTAMP so reset aligns with order created_at (avoids Node clock skew).
  const stamped = await pool.query(
    `WITH ts AS (SELECT CLOCK_TIMESTAMP() AS t)
     INSERT INTO settings (key, value, updated_at)
     SELECT
       'dashboard_reset_at',
       to_char(t AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
       t
     FROM ts
     ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value,
           updated_at = EXCLUDED.updated_at
     RETURNING value`
  );
  const now = stamped.rows[0].value;
  res.json({
    success: true,
    message: 'Dashboard statistics reset to zero. Historical orders were kept.',
    data: { dashboard_reset_at: now, dashboardResetAt: now },
  });
});

/**
 * Single-day overview for Admin → Reports → Daily Breakdown row click.
 * Day bucketing matches sales.byDay: TO_CHAR(created_at, 'YYYY-MM-DD') + status = 'completed'.
 */
const dailySummary = asyncHandler(async (req, res) => {
  const date = String(req.query.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new AppError('Query param date is required as YYYY-MM-DD', 400);
  }

  const result = await pool.query(
    `SELECT
       COUNT(*)::int AS order_count,
       COUNT(*) FILTER (
         WHERE LOWER(TRIM(payment_method)) = 'cash'
       )::int AS cash_orders,
       COUNT(*) FILTER (
         WHERE LOWER(TRIM(payment_method)) = 'card'
       )::int AS card_orders,
       COUNT(*) FILTER (
         WHERE LOWER(TRIM(COALESCE(payment_method, ''))) NOT IN ('cash', 'card')
       )::int AS other_orders,
       COALESCE(SUM(total) FILTER (
         WHERE LOWER(TRIM(payment_method)) = 'cash'
       ), 0)::float AS cash_total,
       COALESCE(SUM(total) FILTER (
         WHERE LOWER(TRIM(payment_method)) = 'card'
       ), 0)::float AS card_total,
       COALESCE(SUM(total) FILTER (
         WHERE LOWER(TRIM(COALESCE(payment_method, ''))) NOT IN ('cash', 'card')
       ), 0)::float AS other_total,
       COALESCE(SUM(subtotal), 0)::float AS gross_sales,
       COALESCE(SUM(discount_amount), 0)::float AS total_discount,
       COALESCE(SUM(tax_amount), 0)::float AS total_tax,
       COALESCE(SUM(total), 0)::float AS net_revenue,
       COALESCE(AVG(total), 0)::float AS avg_ticket
     FROM orders
     WHERE TO_CHAR(created_at, 'YYYY-MM-DD') = $1
       AND status = 'completed'
       AND deleted_at IS NULL`,
    [date]
  );

  const row = result.rows[0] || {};
  const orderCount = Number(row.order_count || 0);
  const cashOrders = Number(row.cash_orders || 0);
  const cardOrders = Number(row.card_orders || 0);
  const otherOrders = Number(row.other_orders || 0);
  const cashTotal = Number(row.cash_total || 0);
  const cardTotal = Number(row.card_total || 0);
  const otherTotal = Number(row.other_total || 0);
  const grossSales = Number(row.gross_sales || 0);
  const totalDiscount = Number(row.total_discount || 0);
  const totalTax = Number(row.total_tax || 0);
  const netRevenue = Number(row.net_revenue || 0);
  const avgTicket = Number(row.avg_ticket || 0);

  res.json({
    success: true,
    data: {
      date,
      order_count: orderCount,
      cash_orders: cashOrders,
      cash_total: cashTotal,
      card_orders: cardOrders,
      card_total: cardTotal,
      other_orders: otherOrders,
      other_total: otherTotal,
      total_discount: totalDiscount,
      total_tax: totalTax,
      gross_sales: grossSales,
      net_revenue: netRevenue,
      avg_ticket: avgTicket,
    },
  });
});

module.exports = { dashboard, sales, resetDashboard, dailySummary };
