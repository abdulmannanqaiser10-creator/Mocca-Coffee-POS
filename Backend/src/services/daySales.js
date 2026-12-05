const { roundMoney: money } = require('../utils/money');

const ONLINE_METHODS = `('mobile', 'online')`;
const CASH_CARD_ONLINE = `('cash', 'card', 'mobile', 'online')`;
const REFUND_STATUSES = `('refunded', 'cancelled', 'void', 'refund')`;

/**
 * Shared Pakistan-business-day sales aggregation used by History → Today's Sales
 * and Closing Shift so both screens always share the same source logic.
 */
async function aggregateDaySales({ cashierId = null, dayRef = null } = {}, client) {
  const params = [];
  let cashierClause = '';
  if (cashierId) {
    params.push(cashierId);
    cashierClause = `AND cashier_id = $${params.length}`;
  }

  params.push(dayRef ? new Date(dayRef).toISOString() : null);
  const dayIdx = params.length;

  const result = await client.query(
    `SELECT
       COALESCE(SUM(total) FILTER (
         WHERE status = 'completed' AND LOWER(TRIM(payment_method)) = 'cash'
       ), 0)::float AS cash_sales,
       COALESCE(SUM(total) FILTER (
         WHERE status = 'completed' AND LOWER(TRIM(payment_method)) = 'card'
       ), 0)::float AS card_sales,
       COALESCE(SUM(total) FILTER (
         WHERE status = 'completed'
           AND LOWER(TRIM(payment_method)) IN ${ONLINE_METHODS}
       ), 0)::float AS online_sales,
       COALESCE(SUM(total) FILTER (
         WHERE status = 'completed'
           AND LOWER(TRIM(payment_method)) NOT IN ${CASH_CARD_ONLINE}
       ), 0)::float AS other_sales,
       COALESCE(SUM(total) FILTER (WHERE status = 'completed'), 0)::float AS total_sales,
       COALESCE(SUM(subtotal) FILTER (WHERE status = 'completed'), 0)::float AS gross_sales,
       COALESCE(SUM(discount_amount) FILTER (WHERE status = 'completed'), 0)::float AS total_discounts,
       COALESCE(SUM(tax_amount) FILTER (WHERE status = 'completed'), 0)::float AS total_tax,
       COALESCE(SUM(total) FILTER (
         WHERE LOWER(TRIM(status)) IN ${REFUND_STATUSES}
       ), 0)::float AS total_refunds,
       COUNT(*) FILTER (WHERE status = 'completed')::int AS order_count,
       COUNT(*) FILTER (
         WHERE status = 'completed' AND LOWER(TRIM(payment_method)) = 'cash'
       )::int AS cash_orders,
       COUNT(*) FILTER (
         WHERE status = 'completed' AND LOWER(TRIM(payment_method)) = 'card'
       )::int AS card_orders,
       COUNT(*) FILTER (
         WHERE status = 'completed'
           AND LOWER(TRIM(payment_method)) IN ${ONLINE_METHODS}
       )::int AS online_orders,
       COUNT(*) FILTER (
         WHERE status = 'completed'
           AND LOWER(TRIM(payment_method)) NOT IN ${CASH_CARD_ONLINE}
       )::int AS other_orders,
       COUNT(*) FILTER (
         WHERE LOWER(TRIM(status)) IN ${REFUND_STATUSES}
       )::int AS refund_count,
       to_char(
         (COALESCE($${dayIdx}::timestamptz, NOW()) AT TIME ZONE 'Asia/Karachi')::date,
         'YYYY-MM-DD'
       ) AS business_date
     FROM orders
     WHERE (created_at AT TIME ZONE 'Asia/Karachi')::date
           = (COALESCE($${dayIdx}::timestamptz, NOW()) AT TIME ZONE 'Asia/Karachi')::date
       AND deleted_at IS NULL
       ${cashierClause}`,
    params
  );

  const breakdownParams = [dayRef ? new Date(dayRef).toISOString() : null];
  let breakdownCashier = '';
  if (cashierId) {
    breakdownParams.push(cashierId);
    breakdownCashier = `AND cashier_id = $${breakdownParams.length}`;
  }

  const breakdownResult = await client.query(
    `SELECT
       LOWER(TRIM(payment_method)) AS payment_method,
       COUNT(*)::int AS orders,
       COALESCE(SUM(total), 0)::float AS sales
     FROM orders
     WHERE status = 'completed'
       AND deleted_at IS NULL
       AND (created_at AT TIME ZONE 'Asia/Karachi')::date
           = (COALESCE($1::timestamptz, NOW()) AT TIME ZONE 'Asia/Karachi')::date
       ${breakdownCashier}
     GROUP BY LOWER(TRIM(payment_method))
     ORDER BY sales DESC, payment_method ASC`,
    breakdownParams
  );

  const row = result.rows[0] || {};
  const cashSales = money(row.cash_sales);
  const cardSales = money(row.card_sales);
  const onlineSales = money(row.online_sales);
  const otherSales = money(row.other_sales);
  const totalSales = money(cashSales + cardSales + onlineSales + otherSales);
  const grossSales = money(row.gross_sales);
  const totalDiscounts = money(row.total_discounts);
  const totalTax = money(row.total_tax);
  const totalRefunds = money(row.total_refunds);
  const netSales = money(grossSales - totalDiscounts - totalRefunds);

  return {
    business_date: row.business_date ? String(row.business_date).slice(0, 10) : null,
    cash_sales: cashSales,
    card_sales: cardSales,
    online_sales: onlineSales,
    other_sales: otherSales,
    other_sales_incl_online: money(onlineSales + otherSales),
    total_sales: totalSales || money(row.total_sales),
    gross_sales: grossSales,
    total_discounts: totalDiscounts,
    total_tax: totalTax,
    total_refunds: totalRefunds,
    net_sales: netSales,
    order_count: Number(row.order_count || 0),
    cash_orders: Number(row.cash_orders || 0),
    card_orders: Number(row.card_orders || 0),
    online_orders: Number(row.online_orders || 0),
    other_orders: Number(row.other_orders || 0),
    refund_count: Number(row.refund_count || 0),
    payment_breakdown: breakdownResult.rows.map((r) => ({
      payment_method: r.payment_method || 'other',
      orders: Number(r.orders || 0),
      sales: money(r.sales),
    })),
  };
}

async function aggregateDayExpenses({ shiftId = null, dayRef = null } = {}, client) {
  const params = [];
  const parts = [];

  if (shiftId) {
    params.push(shiftId);
    parts.push(`shift_id = $${params.length}`);
  }

  params.push(dayRef ? new Date(dayRef).toISOString() : null);
  const dayIdx = params.length;
  parts.push(`(
    shift_id IS NULL
    AND (created_at AT TIME ZONE 'Asia/Karachi')::date
        = (COALESCE($${dayIdx}::timestamptz, NOW()) AT TIME ZONE 'Asia/Karachi')::date
  )`);

  const result = await client.query(
    `SELECT COALESCE(SUM(amount), 0)::float AS total_expenses
     FROM expenses
     WHERE (${parts.join(' OR ')})`,
    params
  );

  return money(result.rows[0]?.total_expenses);
}

module.exports = {
  aggregateDaySales,
  aggregateDayExpenses,
};
