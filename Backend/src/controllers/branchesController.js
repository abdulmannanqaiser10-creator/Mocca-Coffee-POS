const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const list = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT b.*,
            (SELECT COUNT(*)::int FROM staff s WHERE s.branch_id = b.id AND s.is_active = TRUE) AS staff_count
     FROM branches b
     ORDER BY b.name ASC`
  );
  res.json({ success: true, data: result.rows });
});

const create = asyncHandler(async (req, res) => {
  const { name, address, phone, email, is_active = true } = req.body;
  if (!name?.trim()) throw new AppError('Name is required');
  const result = await pool.query(
    `INSERT INTO branches (name, address, phone, email, is_active)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [name.trim(), address || null, phone || null, email || null, !!is_active]
  );
  res.status(201).json({ success: true, data: result.rows[0], message: 'Branch created' });
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query('SELECT * FROM branches WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Branch not found', 404);
  const e = existing.rows[0];
  const {
    name = e.name,
    address = e.address,
    phone = e.phone,
    email = e.email,
    is_active = e.is_active,
  } = req.body;

  const result = await pool.query(
    `UPDATE branches
     SET name=$1, address=$2, phone=$3, email=$4, is_active=$5, updated_at=NOW()
     WHERE id=$6 RETURNING *`,
    [name, address, phone, email, !!is_active, req.params.id]
  );
  res.json({ success: true, data: result.rows[0], message: 'Branch updated' });
});

const remove = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `UPDATE branches SET is_active = FALSE, updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Branch not found', 404);
  res.json({ success: true, data: result.rows[0], message: 'Branch deactivated' });
});

module.exports = { list, create, update, remove };
