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

module.exports = { list, getOne, ensureDefaultTables };
