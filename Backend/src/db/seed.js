const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const bcrypt = require('bcryptjs');
const pool = require('./pool');

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const branchCount = await client.query('SELECT COUNT(*)::int AS c FROM branches');
    if (branchCount.rows[0].c === 0) {
      await client.query(
        `INSERT INTO branches (name, address, phone, email, is_active)
         VALUES ($1, $2, $3, $4, TRUE)`,
        [
          'Mocca Main Branch',
          '123 Culinary Avenue, Food City',
          '+1-555-0100',
          'hello@mocca.restaurant',
        ]
      );
      console.log('Seeded branch');
    }

    const branch = (await client.query('SELECT id FROM branches ORDER BY created_at LIMIT 1')).rows[0];

    const staffCount = await client.query('SELECT COUNT(*)::int AS c FROM staff');
    if (staffCount.rows[0].c === 0) {
      const adminHash = await bcrypt.hash('2468', 10);
      const cashierHash = await bcrypt.hash('1234', 10);

      await client.query(
        `INSERT INTO staff (branch_id, name, email, role, pin_hash, is_active)
         VALUES
           ($1, 'Store Admin', 'admin@mocca.restaurant', 'admin', $2, TRUE),
           ($1, 'Front Cashier', 'cashier@mocca.restaurant', 'cashier', $3, TRUE)`,
        [branch.id, adminHash, cashierHash]
      );
      console.log('Seeded staff (Admin PIN 2468, Cashier PIN 1234)');
    }

    // Menu/categories/inventory are managed only via Admin Panel or `npm run import:menu`.
    // Do not seed demo Burgers/Pizza/Pasta catalog here.

    const printerCount = await client.query('SELECT COUNT(*)::int AS c FROM printer_settings');
    if (printerCount.rows[0].c === 0) {
      await client.query(
        `INSERT INTO printer_settings
          (name, paper_size, printer_name, is_default, show_logo, show_address, show_tax_breakdown, footer_text, auto_print, copies)
         VALUES
           ('Front Counter 80mm', '80mm', 'Browser Default', TRUE, TRUE, TRUE, TRUE, 'Thank you for dining at Mocca!', TRUE, 1),
           ('Kitchen 58mm', '58mm', 'Browser Default', FALSE, FALSE, FALSE, FALSE, 'Kitchen Order', FALSE, 1)`
      );
      console.log('Seeded printer settings');
    }

    const settings = [
      ['restaurant_name', process.env.RESTAURANT_NAME || 'Mocca Restaurant'],
      ['tax_rate', process.env.TAX_RATE || '0.08'],
      ['currency', process.env.CURRENCY || 'PKR'],
      ['currency_symbol', process.env.CURRENCY_SYMBOL || 'Rs.'],
      ['receipt_header', 'Mocca Restaurant'],
      ['receipt_footer', 'Thank you for dining with us!'],
      ['address', '123 Culinary Avenue, Food City'],
      ['phone', '+1-555-0100'],
    ];

    for (const [key, value] of settings) {
      await client.query(
        `INSERT INTO settings (key, value, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [key, value]
      );
    }

    await client.query('COMMIT');
    console.log('Seed complete.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
