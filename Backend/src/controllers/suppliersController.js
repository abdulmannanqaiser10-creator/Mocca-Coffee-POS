const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const list = asyncHandler(async (req, res) => {
  const search = (req.query.search || '').trim();
  const activeOnly = req.query.active !== 'false';
  const params = [];
  const clauses = [];

  if (activeOnly) clauses.push('s.is_active = TRUE');
  if (search) {
    params.push(`%${search}%`);
    clauses.push(
      `(s.name ILIKE $${params.length} OR COALESCE(s.contact_name,'') ILIKE $${params.length} OR COALESCE(s.phone,'') ILIKE $${params.length} OR COALESCE(s.email,'') ILIKE $${params.length})`
    );
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  const result = await pool.query(
    `SELECT s.*,
            (SELECT COUNT(*)::int FROM ingredients i WHERE i.supplier_id = s.id) AS ingredient_count,
            (SELECT COUNT(*)::int FROM purchases p WHERE p.supplier_id = s.id) AS purchase_count
     FROM suppliers s
     ${where}
     ORDER BY s.name ASC`,
    params
  );
  res.json({ success: true, data: result.rows });
});

const getOne = asyncHandler(async (req, res) => {
  const result = await pool.query(`SELECT * FROM suppliers WHERE id = $1`, [req.params.id]);
  if (!result.rows[0]) throw new AppError('Supplier not found', 404);

  const items = await pool.query(
    `SELECT i.id, i.name, i.sku, i.unit, i.quantity, i.min_stock, i.purchase_price,
            i.is_active, i.category
     FROM ingredients i
     WHERE i.supplier_id = $1
        OR i.id IN (
          SELECT si.ingredient_id FROM supplier_ingredients si WHERE si.supplier_id = $1
        )
     ORDER BY i.name ASC`,
    [req.params.id]
  );

  res.json({
    success: true,
    data: {
      ...result.rows[0],
      items_supplied: items.rows,
    },
  });
});

const create = asyncHandler(async (req, res) => {
  const {
    name,
    contact_name = null,
    phone = null,
    email = null,
    payment_terms = null,
    address = null,
    notes = null,
    is_active = true,
  } = req.body;

  if (!name?.trim()) throw new AppError('Name is required');

  try {
    const result = await pool.query(
      `INSERT INTO suppliers
        (name, contact_name, phone, email, payment_terms, address, notes, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        name.trim(),
        contact_name ? String(contact_name).trim() : null,
        phone || null,
        email || null,
        payment_terms || null,
        address || null,
        notes || null,
        !!is_active,
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0], message: 'Supplier created' });
  } catch (err) {
    if (err.code === '23505') throw new AppError('A supplier with this name already exists');
    throw err;
  }
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query(`SELECT * FROM suppliers WHERE id = $1`, [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Supplier not found', 404);
  const e = existing.rows[0];

  const {
    name = e.name,
    contact_name = e.contact_name,
    phone = e.phone,
    email = e.email,
    payment_terms = e.payment_terms,
    address = e.address,
    notes = e.notes,
    is_active = e.is_active,
  } = req.body;

  if (!String(name).trim()) throw new AppError('Name is required');

  try {
    const result = await pool.query(
      `UPDATE suppliers
       SET name=$1, contact_name=$2, phone=$3, email=$4, payment_terms=$5,
           address=$6, notes=$7, is_active=$8, updated_at=NOW()
       WHERE id=$9
       RETURNING *`,
      [
        String(name).trim(),
        contact_name ? String(contact_name).trim() : null,
        phone || null,
        email || null,
        payment_terms || null,
        address || null,
        notes || null,
        !!is_active,
        req.params.id,
      ]
    );
    res.json({ success: true, data: result.rows[0], message: 'Supplier updated' });
  } catch (err) {
    if (err.code === '23505') throw new AppError('A supplier with this name already exists');
    throw err;
  }
});

const deactivate = asyncHandler(async (req, res) => {
  const existing = await pool.query(`SELECT * FROM suppliers WHERE id = $1`, [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Supplier not found', 404);

  const linked = await pool.query(
    `SELECT COUNT(*)::int AS cnt FROM ingredients WHERE supplier_id = $1`,
    [req.params.id]
  );

  if (req.method === 'DELETE' && linked.rows[0].cnt === 0) {
    const purchaseLinks = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM purchases WHERE supplier_id = $1`,
      [req.params.id]
    );
    if (purchaseLinks.rows[0].cnt === 0) {
      await pool.query(`DELETE FROM suppliers WHERE id = $1`, [req.params.id]);
      return res.json({ success: true, message: 'Supplier deleted' });
    }
  }

  const result = await pool.query(
    `UPDATE suppliers SET is_active = FALSE, updated_at = NOW() WHERE id = $1 RETURNING *`,
    [req.params.id]
  );
  res.json({
    success: true,
    data: result.rows[0],
    message:
      linked.rows[0].cnt > 0
        ? 'Supplier is linked to ingredients; deactivated instead of deleted'
        : 'Supplier deactivated',
    deactivated: true,
  });
});

module.exports = { list, getOne, create, update, deactivate };
