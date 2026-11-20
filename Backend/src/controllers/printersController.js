const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const list = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT * FROM printer_settings ORDER BY is_default DESC, name ASC`
  );
  res.json({ success: true, data: result.rows });
});

const create = asyncHandler(async (req, res) => {
  const {
    name,
    paper_size = '80mm',
    printer_name = 'Browser Default',
    is_default = false,
    show_logo = true,
    show_address = true,
    show_tax_breakdown = true,
    footer_text = 'Thank you for dining with us!',
    auto_print = true,
    copies = 1,
    printer_role = 'both',
    device_label = null,
  } = req.body;

  if (!name?.trim()) throw new AppError('Name is required');
  if (!['58mm', '80mm'].includes(paper_size)) throw new AppError('Paper size must be 58mm or 80mm');
  if (!['bill', 'kot', 'both'].includes(printer_role)) {
    throw new AppError('printer_role must be bill, kot, or both');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (is_default) {
      await client.query('UPDATE printer_settings SET is_default = FALSE');
    }
    const result = await client.query(
      `INSERT INTO printer_settings
        (name, paper_size, printer_name, is_default, show_logo, show_address,
         show_tax_breakdown, footer_text, auto_print, copies, printer_role, device_label)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [
        name.trim(),
        paper_size,
        printer_name,
        !!is_default,
        !!show_logo,
        !!show_address,
        !!show_tax_breakdown,
        footer_text,
        !!auto_print,
        copies || 1,
        printer_role,
        device_label,
      ]
    );
    await client.query('COMMIT');
    res.status(201).json({ success: true, data: result.rows[0], message: 'Printer created' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query('SELECT * FROM printer_settings WHERE id = $1', [
    req.params.id,
  ]);
  if (!existing.rows[0]) throw new AppError('Printer setting not found', 404);
  const e = existing.rows[0];

  const {
    name = e.name,
    paper_size = e.paper_size,
    printer_name = e.printer_name,
    is_default = e.is_default,
    show_logo = e.show_logo,
    show_address = e.show_address,
    show_tax_breakdown = e.show_tax_breakdown,
    footer_text = e.footer_text,
    auto_print = e.auto_print,
    copies = e.copies,
    printer_role = e.printer_role || 'both',
    device_label = e.device_label,
  } = req.body;

  if (!['58mm', '80mm'].includes(paper_size)) throw new AppError('Paper size must be 58mm or 80mm');
  if (!['bill', 'kot', 'both'].includes(printer_role)) {
    throw new AppError('printer_role must be bill, kot, or both');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (is_default) {
      await client.query('UPDATE printer_settings SET is_default = FALSE');
    }
    const result = await client.query(
      `UPDATE printer_settings SET
         name=$1, paper_size=$2, printer_name=$3, is_default=$4, show_logo=$5,
         show_address=$6, show_tax_breakdown=$7, footer_text=$8, auto_print=$9,
         copies=$10, printer_role=$11, device_label=$12, updated_at=NOW()
       WHERE id=$13 RETURNING *`,
      [
        name,
        paper_size,
        printer_name,
        !!is_default,
        !!show_logo,
        !!show_address,
        !!show_tax_breakdown,
        footer_text,
        !!auto_print,
        copies,
        printer_role,
        device_label,
        req.params.id,
      ]
    );
    await client.query('COMMIT');
    res.json({ success: true, data: result.rows[0], message: 'Printer updated' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const remove = asyncHandler(async (req, res) => {
  const result = await pool.query(
    'DELETE FROM printer_settings WHERE id = $1 RETURNING id',
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Printer setting not found', 404);
  res.json({ success: true, message: 'Printer deleted' });
});

const testPayload = asyncHandler(async (req, res) => {
  const printerRes = await pool.query(
    `SELECT * FROM printer_settings WHERE id = $1 OR is_default = TRUE ORDER BY CASE WHEN id = $1 THEN 0 ELSE 1 END LIMIT 1`,
    [req.params.id || null]
  );
  const settingsRes = await pool.query('SELECT key, value FROM settings');
  const settings = Object.fromEntries(settingsRes.rows.map((r) => [r.key, r.value]));

  res.json({
    success: true,
    data: {
      printer: printerRes.rows[0] || {
        paper_size: '80mm',
        show_logo: true,
        show_address: true,
        show_tax_breakdown: true,
        footer_text: 'Test print successful',
      },
      restaurant: {
        name: settings.restaurant_name || 'Mocca Restaurant',
        address: settings.address || '',
        phone: settings.phone || '',
      },
      sampleOrder: {
        order_number: 'TEST-0001',
        created_at: new Date().toISOString(),
        cashier_name: req.user.name,
        payment_method: 'cash',
        subtotal: 2050,
        discount_amount: 50,
        tax_amount: 160,
        tax_rate: 0.08,
        total: 2160,
        amount_paid: 2200,
        change_due: 40,
        items: [
          { item_name: 'Classic Cheeseburger', quantity: 1, unit_price: 850, line_total: 850 },
          { item_name: 'Margherita Pizza', quantity: 1, unit_price: 1200, line_total: 1200 },
        ],
      },
    },
    message: 'Test print payload ready',
  });
});

const CONFIG_KEYS = ['bill_printer_id', 'kot_printer_id', 'print_mode', 'owner_email'];

function mapConfig(printersRows, settings) {
  const billId = settings.bill_printer_id || '';
  const kotId = settings.kot_printer_id || '';
  const fallback = printersRows.find((p) => p.is_default) || printersRows[0] || null;
  return {
    printers: printersRows,
    billPrinterId: billId || fallback?.id || '',
    kotPrinterId: kotId || fallback?.id || '',
    printMode: settings.print_mode === 'combined' ? 'combined' : 'separate',
    ownerEmail: settings.owner_email || 'lexcoresolutions@gmail.com',
    billPrinter:
      printersRows.find((p) => p.id === billId) ||
      printersRows.find((p) => p.printer_role === 'bill') ||
      fallback,
    kotPrinter:
      printersRows.find((p) => p.id === kotId) ||
      printersRows.find((p) => p.printer_role === 'kot') ||
      fallback,
  };
}

const getConfig = asyncHandler(async (req, res) => {
  const [printers, settingsRes] = await Promise.all([
    pool.query(`SELECT * FROM printer_settings ORDER BY is_default DESC, name ASC`),
    pool.query(`SELECT key, value FROM settings WHERE key = ANY($1::text[])`, [CONFIG_KEYS]),
  ]);
  const settings = Object.fromEntries(settingsRes.rows.map((r) => [r.key, r.value]));
  res.json({ success: true, data: mapConfig(printers.rows, settings) });
});

const saveConfig = asyncHandler(async (req, res) => {
  const { bill_printer_id, kot_printer_id, print_mode = 'separate' } = req.body;

  if (print_mode && !['separate', 'combined'].includes(print_mode)) {
    throw new AppError('print_mode must be separate or combined');
  }

  const pairs = [
    ['bill_printer_id', bill_printer_id ?? ''],
    ['kot_printer_id', kot_printer_id ?? ''],
    ['print_mode', print_mode || 'separate'],
  ];

  for (const [key, value] of pairs) {
    await pool.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, String(value)]
    );
  }

  const [printers, settingsRes] = await Promise.all([
    pool.query(`SELECT * FROM printer_settings ORDER BY is_default DESC, name ASC`),
    pool.query(`SELECT key, value FROM settings WHERE key = ANY($1::text[])`, [CONFIG_KEYS]),
  ]);
  const settings = Object.fromEntries(settingsRes.rows.map((r) => [r.key, r.value]));
  res.json({
    success: true,
    message: 'Printer configuration saved',
    data: mapConfig(printers.rows, settings),
  });
});

module.exports = { list, create, update, remove, testPayload, getConfig, saveConfig };
