const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const list = asyncHandler(async (req, res) => {
  const activeOnly = req.query.active === 'true';
  const search = (req.query.search || '').trim();
  const params = [];
  const clauses = [];
  if (activeOnly) clauses.push('c.is_active = TRUE');
  if (search) {
    params.push(`%${search}%`);
    clauses.push(`(c.name ILIKE $${params.length} OR COALESCE(c.description,'') ILIKE $${params.length})`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT c.*,
            (SELECT COUNT(*)::int FROM menu_items m WHERE m.category_id = c.id) AS item_count
     FROM categories c
     ${where}
     ORDER BY c.sort_order ASC, c.name ASC`,
    params
  );
  res.json({ success: true, data: result.rows });
});

const getOne = asyncHandler(async (req, res) => {
  const result = await pool.query('SELECT * FROM categories WHERE id = $1', [req.params.id]);
  if (!result.rows[0]) throw new AppError('Category not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

const create = asyncHandler(async (req, res) => {
  const { name, description, image_url, sort_order = 0, is_active = true } = req.body;
  if (!name?.trim()) throw new AppError('Name is required');

  const dup = await pool.query(
    `SELECT id FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1`,
    [name.trim()]
  );
  if (dup.rows[0]) throw new AppError('A category with this name already exists');

  const result = await pool.query(
    `INSERT INTO categories (name, description, image_url, sort_order, is_active)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [name.trim(), description || null, image_url || null, sort_order, !!is_active]
  );
  res.status(201).json({ success: true, data: result.rows[0], message: 'Category created' });
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query('SELECT * FROM categories WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Category not found', 404);

  const e = existing.rows[0];
  const {
    name = e.name,
    description = e.description,
    image_url = e.image_url,
    sort_order = e.sort_order,
    is_active = e.is_active,
  } = req.body;

  const nextName = String(name).trim();
  if (!nextName) throw new AppError('Category name is required');
  const nextSort = Math.round(Number(sort_order));
  if (Number.isNaN(nextSort)) throw new AppError('Sort order must be a whole number');

  // Only enforce uniqueness when the name actually changes (allows editing other fields
  // even if a stale duplicate category name exists in the database).
  if (nextName.toLowerCase() !== String(e.name).trim().toLowerCase()) {
    const dup = await pool.query(
      `SELECT id FROM categories WHERE LOWER(name) = LOWER($1) AND id <> $2::uuid LIMIT 1`,
      [nextName, req.params.id]
    );
    if (dup.rows[0]) throw new AppError('A category with this name already exists');
  }

  const result = await pool.query(
    `UPDATE categories
     SET name = $1, description = $2, image_url = $3, sort_order = $4, is_active = $5, updated_at = NOW()
     WHERE id = $6 RETURNING *`,
    [nextName, description, image_url, nextSort, !!is_active, req.params.id]
  );
  res.json({ success: true, data: result.rows[0], message: 'Category updated' });
});

const remove = asyncHandler(async (req, res) => {
  const items = await pool.query(
    'SELECT COUNT(*)::int AS c FROM menu_items WHERE category_id = $1',
    [req.params.id]
  );
  if (items.rows[0].c > 0) {
    const deactivated = await pool.query(
      `UPDATE categories SET is_active = FALSE, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    if (!deactivated.rows[0]) throw new AppError('Category not found', 404);
    return res.json({
      success: true,
      data: deactivated.rows[0],
      message: 'Category has items, so it was deactivated instead of deleted',
    });
  }

  const result = await pool.query('DELETE FROM categories WHERE id = $1 RETURNING id', [
    req.params.id,
  ]);
  if (!result.rows[0]) throw new AppError('Category not found', 404);
  res.json({ success: true, message: 'Category deleted' });
});

module.exports = { list, getOne, create, update, remove };
