const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');

const SECRET_KEYS = new Set(['smtp_pass', 'srb_pos_pass', 'srb_pos_key']);

function publicSettingsMap(rows) {
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  if (map.smtp_pass) {
    map.smtp_pass_set = 'true';
    map.smtp_pass = '';
  } else {
    map.smtp_pass_set = map.smtp_pass_set || 'false';
  }
  // Never expose SRB secrets via generic settings endpoints.
  if (map.srb_pos_pass) {
    map.srb_pos_pass_set = 'true';
    map.srb_pos_pass = '';
  } else {
    map.srb_pos_pass_set = map.srb_pos_pass_set || 'false';
  }
  if (map.srb_pos_key) {
    map.srb_pos_key_set = 'true';
    map.srb_pos_key = '';
  } else {
    map.srb_pos_key_set = map.srb_pos_key_set || 'false';
  }
  return map;
}

const getAll = asyncHandler(async (req, res) => {
  const result = await pool.query('SELECT key, value, updated_at FROM settings ORDER BY key');
  const map = publicSettingsMap(result.rows);
  res.json({ success: true, data: map, rows: result.rows.filter((r) => !SECRET_KEYS.has(r.key)) });
});

const update = asyncHandler(async (req, res) => {
  const entries = Object.entries(req.body || {});
  for (const [key, value] of entries) {
    if (key === 'smtp_pass_set' || key === 'srb_pos_pass_set' || key === 'srb_pos_key_set') {
      continue;
    }
    // Empty password field means "keep existing secret".
    if (key === 'smtp_pass' && (!value || !String(value).trim())) continue;
    if (key === 'srb_pos_pass' && (!value || !String(value).trim())) continue;
    if (key === 'srb_pos_key' && (!value || !String(value).trim())) continue;
    // SRB secrets are managed via /api/srb/config (encrypted). Skip raw writes here.
    if (key === 'srb_pos_pass' || key === 'srb_pos_key') continue;
    await pool.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, String(value)]
    );
  }
  const result = await pool.query('SELECT key, value FROM settings ORDER BY key');
  const map = publicSettingsMap(result.rows);
  res.json({ success: true, data: map, message: 'Settings saved' });
});

module.exports = { getAll, update };
