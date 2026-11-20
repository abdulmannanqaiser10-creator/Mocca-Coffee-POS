require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const pool = require('./pool');

(async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Keep oldest active category per name; deactivate extras
    await client.query(`
      UPDATE categories c
      SET is_active = FALSE, updated_at = NOW()
      WHERE c.id IN (
        SELECT id FROM (
          SELECT id,
                 ROW_NUMBER() OVER (PARTITION BY LOWER(name) ORDER BY created_at ASC) AS rn
          FROM categories
        ) d
        WHERE d.rn > 1
      )
    `);

    // Move items from inactive duplicate categories onto the canonical active category
    await client.query(`
      UPDATE menu_items m
      SET category_id = keep.id, updated_at = NOW()
      FROM categories dead
      JOIN categories keep
        ON LOWER(keep.name) = LOWER(dead.name)
       AND keep.is_active = TRUE
      WHERE m.category_id = dead.id
        AND dead.is_active = FALSE
    `);

    // Deactivate duplicate menu items in same category (keep oldest)
    await client.query(`
      UPDATE menu_items m
      SET is_active = FALSE, updated_at = NOW()
      WHERE m.id IN (
        SELECT id FROM (
          SELECT id,
                 ROW_NUMBER() OVER (
                   PARTITION BY category_id, LOWER(name)
                   ORDER BY created_at ASC
                 ) AS rn
          FROM menu_items
        ) d
        WHERE d.rn > 1
      )
    `);

    await client.query('COMMIT');

    const cats = await pool.query(
      `SELECT name, COUNT(*)::int AS c FROM categories WHERE is_active = TRUE GROUP BY name ORDER BY name`
    );
    const items = await pool.query(`SELECT COUNT(*)::int AS c FROM menu_items WHERE is_active = TRUE`);
    console.log('Active categories:', cats.rows);
    console.log('Active items:', items.rows[0].c);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
