const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

async function ensureOffersTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS reward_offers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(120) NOT NULL,
      points_required INTEGER NOT NULL CHECK (points_required > 0),
      discount_percent NUMERIC(6,2) NOT NULL CHECK (discount_percent > 0 AND discount_percent <= 100),
      description TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

const list = asyncHandler(async (req, res) => {
  await ensureOffersTable();
  const activeOnly = String(req.query.active || '') === 'true';
  const result = await pool.query(
    `SELECT * FROM reward_offers
     ${activeOnly ? 'WHERE is_active = TRUE' : ''}
     ORDER BY sort_order ASC, points_required ASC, name ASC`
  );
  res.json({ success: true, data: result.rows });
});

const create = asyncHandler(async (req, res) => {
  await ensureOffersTable();
  const name = String(req.body?.name || '').trim();
  const points = Number(req.body?.points_required ?? req.body?.points);
  const percent = Number(req.body?.discount_percent ?? req.body?.percent);
  const description = req.body?.description ? String(req.body.description).trim() : null;
  const isActive = req.body?.is_active !== false && req.body?.is_active !== 'false';
  if (!name) throw new AppError('Reward name is required');
  if (!Number.isFinite(points) || points <= 0) throw new AppError('Required points must be > 0');
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
    throw new AppError('Discount percent must be between 0 and 100');
  }
  const inserted = await pool.query(
    `INSERT INTO reward_offers (name, points_required, discount_percent, description, is_active)
     VALUES ($1,$2,$3,$4,$5)
     RETURNING *`,
    [name, Math.round(points), percent, description, isActive]
  );
  res.status(201).json({ success: true, data: inserted.rows[0] });
});

const update = asyncHandler(async (req, res) => {
  await ensureOffersTable();
  const existing = await pool.query(`SELECT * FROM reward_offers WHERE id = $1`, [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Reward not found', 404);
  const cur = existing.rows[0];
  const name = req.body?.name != null ? String(req.body.name).trim() : cur.name;
  const points = req.body?.points_required != null || req.body?.points != null
    ? Number(req.body.points_required ?? req.body.points)
    : Number(cur.points_required);
  const percent = req.body?.discount_percent != null || req.body?.percent != null
    ? Number(req.body.discount_percent ?? req.body.percent)
    : Number(cur.discount_percent);
  const description =
    req.body?.description !== undefined
      ? String(req.body.description || '').trim() || null
      : cur.description;
  const isActive =
    req.body?.is_active !== undefined
      ? !(req.body.is_active === false || req.body.is_active === 'false')
      : cur.is_active;
  if (!name) throw new AppError('Reward name is required');
  if (!Number.isFinite(points) || points <= 0) throw new AppError('Required points must be > 0');
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
    throw new AppError('Discount percent must be between 0 and 100');
  }
  const updated = await pool.query(
    `UPDATE reward_offers
     SET name = $1,
         points_required = $2,
         discount_percent = $3,
         description = $4,
         is_active = $5,
         updated_at = NOW()
     WHERE id = $6
     RETURNING *`,
    [name, Math.round(points), percent, description, isActive, req.params.id]
  );
  res.json({ success: true, data: updated.rows[0] });
});

const remove = asyncHandler(async (req, res) => {
  await ensureOffersTable();
  const deleted = await pool.query(
    `DELETE FROM reward_offers WHERE id = $1 RETURNING id`,
    [req.params.id]
  );
  if (!deleted.rows[0]) throw new AppError('Reward not found', 404);
  res.json({ success: true, message: 'Reward deleted' });
});

module.exports = { list, create, update, remove, ensureOffersTable };
