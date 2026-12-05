const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const DEFAULT_BASE = 'https://mocca-pos-lahore.vercel.app';

async function getDigitalMenuBaseUrl() {
  const result = await pool.query(
    `SELECT value FROM settings WHERE key = 'digital_menu_base_url' LIMIT 1`
  );
  const raw = result.rows[0]?.value;
  if (!raw) return DEFAULT_BASE;
  return String(raw).replace(/\/$/, '') || DEFAULT_BASE;
}

async function ensureDefaultTables() {
  const base = await getDigitalMenuBaseUrl();
  for (const n of [1, 2, 3, 4]) {
    const publicPath = `/Digitalmenu/t/${n}`;
    const publicUrl = `${base}${publicPath}`;
    await pool.query(
      `INSERT INTO dining_tables (table_number, name, public_path, public_url)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (table_number) DO UPDATE
       SET name = EXCLUDED.name,
           public_path = EXCLUDED.public_path,
           public_url = EXCLUDED.public_url,
           is_active = TRUE,
           updated_at = NOW()`,
      [n, `Table ${n}`, publicPath, publicUrl]
    );
  }
}

const list = asyncHandler(async (req, res) => {
  await ensureDefaultTables();
  const result = await pool.query(
    `SELECT * FROM dining_tables
     ORDER BY table_number ASC`
  );
  res.json({ success: true, data: result.rows });
});

const getOne = asyncHandler(async (req, res) => {
  await ensureDefaultTables();
  const tableNumber = Number(req.params.tableNumber || req.params.id);
  if (!Number.isFinite(tableNumber)) throw new AppError('Invalid table number');

  const result = await pool.query(
    `SELECT * FROM dining_tables WHERE table_number = $1`,
    [tableNumber]
  );
  if (!result.rows[0]) throw new AppError('Table not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

const create = asyncHandler(async (req, res) => {
  await ensureDefaultTables();
  const tableNumber = Number(req.body?.table_number ?? req.body?.number);
  if (!Number.isFinite(tableNumber) || tableNumber <= 0 || !Number.isInteger(tableNumber)) {
    throw new AppError('Enter a valid table number');
  }
  const existing = await pool.query(
    `SELECT id FROM dining_tables WHERE table_number = $1`,
    [tableNumber]
  );
  if (existing.rows[0]) throw new AppError('Table number already exists', 409);

  const base = await getDigitalMenuBaseUrl();
  const publicPath = `/Digitalmenu/t/${tableNumber}`;
  const publicUrl = `${base}${publicPath}`;
  const name =
    req.body?.name && String(req.body.name).trim()
      ? String(req.body.name).trim()
      : `Table ${tableNumber}`;

  const inserted = await pool.query(
    `INSERT INTO dining_tables (table_number, name, public_path, public_url, is_active)
     VALUES ($1,$2,$3,$4,TRUE)
     RETURNING *`,
    [tableNumber, name, publicPath, publicUrl]
  );
  res.status(201).json({ success: true, data: inserted.rows[0] });
});

/** Latest unconverted digital-menu order for a table (for View Order) */
const activeDigitalOrder = asyncHandler(async (req, res) => {
  const tableNumber = Number(req.params.tableNumber || req.params.id);
  if (!Number.isFinite(tableNumber)) throw new AppError('Invalid table number');
  const { ensureDigitalMenuSchema } = require('./digitalMenuController');
  await ensureDigitalMenuSchema();
  const result = await pool.query(
    `SELECT * FROM digital_menu_orders
     WHERE table_number = $1
       AND dining_type = 'dine-in'
       AND pos_order_id IS NULL
       AND status IN ('pending', 'seen')
     ORDER BY created_at DESC
     LIMIT 1`,
    [tableNumber]
  );
  if (!result.rows[0]) {
    return res.json({ success: true, data: null, message: 'No active digital order for this table' });
  }
  const row = result.rows[0];
  if (typeof row.items_json === 'string') {
    try {
      row.items_json = JSON.parse(row.items_json);
    } catch {
      row.items_json = [];
    }
  }
  res.json({ success: true, data: row });
});

module.exports = { list, getOne, create, ensureDefaultTables, activeDigitalOrder };
