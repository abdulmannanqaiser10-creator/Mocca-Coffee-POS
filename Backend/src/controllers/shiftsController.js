const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');
const { roundMoney: money } = require('../utils/money');
const { notifyOwnerShiftClose } = require('../services/ownerNotify');
const { aggregateDaySales, aggregateDayExpenses } = require('../services/daySales');

async function getOpenShift(cashierId, client = pool) {
  const res = await client.query(
    `SELECT * FROM cash_shifts
     WHERE cashier_id = $1 AND status = 'open'
     ORDER BY opened_at DESC
     LIMIT 1`,
    [cashierId]
  );
  return res.rows[0] || null;
}

function differenceLabel(diff) {
  if (diff == null || Number.isNaN(Number(diff))) return null;
  const n = Number(diff);
  if (n === 0) return 'Balanced';
  return n > 0 ? 'Over' : 'Short';
}

/**
 * Closing sales use the exact same day-sales helper as History → Today's Sales
 * (Pakistan business day, no closed_at cut-off) so totals always match.
 * Open shifts always use "today"; closed shifts use their closed/opened day.
 */
async function computeShiftTotals(shift, client = pool) {
  const isOpen = !shift.closed_at || shift.status === 'open';
  const dayRef = isOpen ? null : shift.closed_at || shift.opened_at;
  const sales = await aggregateDaySales(
    { cashierId: shift.cashier_id, dayRef },
    client
  );
  const totalExpenses = await aggregateDayExpenses(
    { shiftId: shift.id, dayRef },
    client
  );
  const openingCash = money(shift.opening_cash);
  const expectedCash = money(openingCash + sales.cash_sales - totalExpenses);

  return {
    ...sales,
    total_expenses: totalExpenses,
    opening_cash: openingCash,
    expected_cash: expectedCash,
    closing_cash:
      shift.actual_cash != null ? money(Math.round(Number(shift.actual_cash))) : null,
  };
}

async function loadLastClosedShift(cashierId, client = pool) {
  const params = [];
  let where = `WHERE status = 'closed'`;
  if (cashierId) {
    params.push(cashierId);
    where += ` AND cashier_id = $${params.length}`;
  }
  const result = await client.query(
    `SELECT * FROM cash_shifts
     ${where}
     ORDER BY closed_at DESC NULLS LAST, opened_at DESC
     LIMIT 1`,
    params
  );
  const shift = result.rows[0];
  if (!shift) return null;
  const totals = await computeShiftTotals(shift, client);
  return {
    ...shift,
    ...totals,
    closing_cash:
      shift.actual_cash != null ? money(Math.round(Number(shift.actual_cash))) : null,
    difference_label: differenceLabel(shift.cash_difference),
  };
}

function parseOptionalTimestamp(value, label) {
  if (value == null || value === '') return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new AppError(`Invalid ${label}`);
  return d;
}

const todaySales = asyncHandler(async (req, res) => {
  const cashierId = req.user.role === 'cashier' ? req.user.id : null;
  const sales = await aggregateDaySales({ cashierId, dayRef: null }, pool);
  const open = await getOpenShift(req.user.id);
  const lastClosed = await loadLastClosedShift(req.user.id, pool);

  res.json({
    success: true,
    data: {
      date: sales.business_date,
      ...sales,
      active_shift: open || null,
      last_closed_shift: lastClosed,
    },
  });
});

const current = asyncHandler(async (req, res) => {
  const shift = await getOpenShift(req.user.id);
  if (!shift) {
    return res.json({ success: true, data: null, message: 'No open shift' });
  }
  const asOf = parseOptionalTimestamp(req.query.as_of || req.query.closed_at, 'preview closing time');
  if (asOf && asOf < new Date(shift.opened_at)) {
    throw new AppError('Closing time cannot be before opening time');
  }
  // Sales totals ignore as_of so Closing always matches History → Today's Sales.
  const totals = await computeShiftTotals(shift);
  res.json({
    success: true,
    data: {
      ...shift,
      ...totals,
      preview_closed_at: asOf ? asOf.toISOString() : null,
      preview_expected_cash: totals.expected_cash,
    },
  });
});

const openShift = asyncHandler(async (req, res) => {
  const existing = await getOpenShift(req.user.id);
  if (existing) {
    throw new AppError('You already have an open shift. Close it before opening a new one.');
  }

  const openingCash = money(Number(req.body.opening_cash));
  if (Number.isNaN(openingCash) || openingCash < 0) {
    throw new AppError('Opening cash must be a non-negative amount');
  }

  const cashierName = String(req.body.cashier_name || req.user.name || '').trim();
  if (!cashierName) throw new AppError('Cashier name is required');

  const openedAt = parseOptionalTimestamp(req.body.opened_at, 'opening time');

  const result = await pool.query(
    `INSERT INTO cash_shifts (
       branch_id, cashier_id, cashier_name, opening_cash, opened_at, status
     ) VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, CLOCK_TIMESTAMP()), 'open')
     RETURNING *`,
    [
      req.user.branchId || null,
      req.user.id,
      cashierName,
      openingCash,
      openedAt ? openedAt.toISOString() : null,
    ]
  );

  res.status(201).json({
    success: true,
    data: result.rows[0],
    message: 'Shift opened',
  });
});

const closeShift = asyncHandler(async (req, res) => {
  const shift = await getOpenShift(req.user.id);
  if (!shift) {
    throw new AppError('No open shift found. Open a shift before closing.', 400);
  }

  // Actual cash count is stored/compared as whole rupees.
  const actualCash = Math.round(Number(req.body.actual_cash));
  if (Number.isNaN(actualCash) || actualCash < 0) {
    throw new AppError('Actual cash count must be a non-negative whole amount');
  }
  const notes = req.body.notes ? String(req.body.notes).trim() : null;
  const closedAtOverride = parseOptionalTimestamp(req.body.closed_at, 'closing time');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const locked = await client.query(
      `SELECT * FROM cash_shifts WHERE id = $1 AND status = 'open' FOR UPDATE`,
      [shift.id]
    );
    if (!locked.rows[0]) throw new AppError('No open shift found', 400);

    const closedAtRes = await client.query(
      `SELECT COALESCE($1::timestamptz, CLOCK_TIMESTAMP()) AS closed_at`,
      [closedAtOverride ? closedAtOverride.toISOString() : null]
    );
    const closedAt = new Date(closedAtRes.rows[0].closed_at);
    if (closedAt < new Date(locked.rows[0].opened_at)) {
      throw new AppError('Closing time cannot be before opening time');
    }

    const working = { ...locked.rows[0], closed_at: closedAt };
    const totals = await computeShiftTotals(working, client);
    const expectedWhole = Math.round(Number(totals.expected_cash || 0));
    const cashDifference = money(actualCash - expectedWhole);

    const updated = await client.query(
      `UPDATE cash_shifts SET
         status = 'closed',
         closed_at = $1,
         cash_sales = $2,
         card_sales = $3,
         other_sales = $4,
         total_sales = $5,
         total_expenses = $6,
         expected_cash = $7,
         actual_cash = $8,
         cash_difference = $9,
         notes = $10,
         updated_at = NOW()
       WHERE id = $11
       RETURNING *`,
      [
        closedAt.toISOString(),
        totals.cash_sales,
        totals.card_sales,
        totals.other_sales_incl_online ?? totals.other_sales,
        totals.total_sales,
        totals.total_expenses,
        totals.expected_cash,
        actualCash,
        cashDifference,
        notes,
        shift.id,
      ]
    );

    // Attach today's Pakistan-business-day orders/expenses (same set as totals).
    await client.query(
      `UPDATE orders SET shift_id = $1
       WHERE cashier_id = $2
         AND status = 'completed'
         AND (created_at AT TIME ZONE 'Asia/Karachi')::date
             = (NOW() AT TIME ZONE 'Asia/Karachi')::date`,
      [shift.id, locked.rows[0].cashier_id]
    );
    await client.query(
      `UPDATE expenses SET shift_id = $1
       WHERE (
           shift_id IS NULL
           OR shift_id = $1
         )
         AND (created_at AT TIME ZONE 'Asia/Karachi')::date
             = (NOW() AT TIME ZONE 'Asia/Karachi')::date`,
      [shift.id]
    );

    await client.query('COMMIT');

    const report = {
      ...updated.rows[0],
      ...totals,
      notes: notes || updated.rows[0].notes,
      actual_cash: actualCash,
      closing_cash: actualCash,
      cash_difference: cashDifference,
      difference_label: differenceLabel(cashDifference),
    };

    const ownerEmail = await notifyOwnerShiftClose(report).catch((err) => ({
      success: false,
      error: err.message,
    }));

    res.json({
      success: true,
      data: report,
      owner_email: ownerEmail,
      message: 'Shift closed',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const getOne = asyncHandler(async (req, res) => {
  const result = await pool.query(`SELECT * FROM cash_shifts WHERE id = $1`, [req.params.id]);
  if (!result.rows[0]) throw new AppError('Shift not found', 404);
  const shift = result.rows[0];
  if (req.user.role === 'cashier' && shift.cashier_id !== req.user.id) {
    throw new AppError('Not allowed', 403);
  }
  const totals = await computeShiftTotals(shift);
  res.json({
    success: true,
    data: {
      ...shift,
      ...totals,
      closing_cash:
        shift.actual_cash != null ? money(Math.round(Number(shift.actual_cash))) : null,
      difference_label: differenceLabel(shift.cash_difference),
    },
  });
});

const list = asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 30, 100);
  const params = [];
  let where = '';
  if (req.user.role === 'cashier') {
    params.push(req.user.id);
    where = `WHERE cashier_id = $${params.length}`;
  }
  params.push(limit);
  const result = await pool.query(
    `SELECT * FROM cash_shifts
     ${where}
     ORDER BY opened_at DESC
     LIMIT $${params.length}`,
    params
  );
  res.json({ success: true, data: result.rows });
});

module.exports = {
  todaySales,
  current,
  openShift,
  closeShift,
  getOne,
  list,
  getOpenShift,
};
