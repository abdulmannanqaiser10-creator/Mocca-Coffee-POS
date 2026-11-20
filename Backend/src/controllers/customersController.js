const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const list = asyncHandler(async (req, res) => {
  const search = req.query.search;
  const params = [];
  let where = '';
  if (search) {
    params.push(`%${search}%`);
    where = `WHERE name ILIKE $1 OR phone ILIKE $1 OR email ILIKE $1`;
  }
  const result = await pool.query(
    `SELECT * FROM customers ${where} ORDER BY name ASC`,
    params
  );
  res.json({ success: true, data: result.rows });
});

const getOne = asyncHandler(async (req, res) => {
  const result = await pool.query('SELECT * FROM customers WHERE id = $1', [req.params.id]);
  if (!result.rows[0]) throw new AppError('Customer not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

const create = asyncHandler(async (req, res) => {
  const { name, phone, email, address, notes } = req.body;
  if (!name?.trim()) throw new AppError('Name is required');
  const result = await pool.query(
    `INSERT INTO customers (name, phone, email, address, notes)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [name.trim(), phone || null, email || null, address || null, notes || null]
  );
  res.status(201).json({ success: true, data: result.rows[0], message: 'Customer created' });
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query('SELECT * FROM customers WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Customer not found', 404);
  const e = existing.rows[0];
  const {
    name = e.name,
    phone = e.phone,
    email = e.email,
    address = e.address,
    notes = e.notes,
    loyalty_points = e.loyalty_points,
  } = req.body;

  const result = await pool.query(
    `UPDATE customers
     SET name=$1, phone=$2, email=$3, address=$4, notes=$5, loyalty_points=$6, updated_at=NOW()
     WHERE id=$7 RETURNING *`,
    [name, phone, email, address, notes, loyalty_points, req.params.id]
  );
  res.json({ success: true, data: result.rows[0], message: 'Customer updated' });
});

const remove = asyncHandler(async (req, res) => {
  const result = await pool.query('DELETE FROM customers WHERE id = $1 RETURNING id', [
    req.params.id,
  ]);
  if (!result.rows[0]) throw new AppError('Customer not found', 404);
  res.json({ success: true, message: 'Customer deleted' });
});

module.exports = { list, getOne, create, update, remove };
