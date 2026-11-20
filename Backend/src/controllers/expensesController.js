const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const list = asyncHandler(async (req, res) => {
  const search = (req.query.search || '').trim();
  const params = [];
  let where = '';
  if (search) {
    params.push(`%${search}%`);
    where = `WHERE (title ILIKE $1 OR COALESCE(category,'') ILIKE $1 OR COALESCE(notes,'') ILIKE $1)`;
  }
  const result = await pool.query(
    `SELECT e.*, s.name AS created_by_name
     FROM expenses e
     LEFT JOIN staff s ON s.id = e.created_by
     ${where}
     ORDER BY e.expense_date DESC, e.created_at DESC`,
    params
  );
  res.json({ success: true, data: result.rows });
});

const create = asyncHandler(async (req, res) => {
  const {
    title,
    category = 'general',
    amount,
    notes = null,
    expense_date,
    payment_method = 'cash',
    receipt_url = null,
  } = req.body;
  if (!title?.trim()) throw new AppError('Title is required');
  const amt = Number(amount);
  if (Number.isNaN(amt) || amt < 0) throw new AppError('Valid amount is required');

  let shiftId = req.body.shift_id || null;
  if (!shiftId) {
    const open = await pool.query(
      `SELECT id FROM cash_shifts
       WHERE cashier_id = $1 AND status = 'open'
       ORDER BY opened_at DESC LIMIT 1`,
      [req.user.id]
    );
    shiftId = open.rows[0]?.id || null;
  }

  const result = await pool.query(
    `INSERT INTO expenses
      (title, category, amount, notes, expense_date, created_by, shift_id, payment_method, receipt_url)
     VALUES ($1,$2,$3,$4,COALESCE($5::date, CURRENT_DATE),$6,$7,$8,$9)
     RETURNING *`,
    [
      title.trim(),
      category || 'general',
      amt,
      notes,
      expense_date || null,
      req.user.id,
      shiftId,
      payment_method || 'cash',
      receipt_url || null,
    ]
  );
  res.status(201).json({ success: true, data: result.rows[0], message: 'Expense created' });
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query('SELECT * FROM expenses WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Expense not found', 404);
  const e = existing.rows[0];
  const {
    title = e.title,
    category = e.category,
    amount = e.amount,
    notes = e.notes,
    expense_date = e.expense_date,
    payment_method = e.payment_method || 'cash',
    receipt_url = e.receipt_url,
  } = req.body;
  const amt = Number(amount);
  if (!String(title).trim()) throw new AppError('Title is required');
  if (Number.isNaN(amt) || amt < 0) throw new AppError('Valid amount is required');

  const result = await pool.query(
    `UPDATE expenses
     SET title=$1, category=$2, amount=$3, notes=$4, expense_date=$5,
         payment_method=$6, receipt_url=$7, updated_at=NOW()
     WHERE id=$8 RETURNING *`,
    [
      String(title).trim(),
      category,
      amt,
      notes,
      expense_date,
      payment_method || 'cash',
      receipt_url || null,
      req.params.id,
    ]
  );
  res.json({ success: true, data: result.rows[0], message: 'Expense updated' });
});

const remove = asyncHandler(async (req, res) => {
  const result = await pool.query('DELETE FROM expenses WHERE id = $1 RETURNING id', [
    req.params.id,
  ]);
  if (!result.rows[0]) throw new AppError('Expense not found', 404);
  res.json({ success: true, message: 'Expense deleted' });
});

module.exports = { list, create, update, remove };
