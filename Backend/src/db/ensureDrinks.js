/**
 * Ensure Soft Drink and Water exist at Rs. 110 (no duplicates).
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const pool = require('./pool');

async function ensureCategory(client, name, description, sortOrder) {
  const existing = await client.query(
    `SELECT id FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows[0]) {
    await client.query(
      `UPDATE categories SET is_active=TRUE, description=$1, updated_at=NOW() WHERE id=$2`,
      [description, existing.rows[0].id]
    );
    return existing.rows[0].id;
  }
  const inserted = await client.query(
    `INSERT INTO categories (name, description, sort_order, is_active)
     VALUES ($1,$2,$3,TRUE) RETURNING id`,
    [name, description, sortOrder]
  );
  return inserted.rows[0].id;
}

async function ensureItem(client, categoryId, name, price) {
  const existing = await client.query(
    `SELECT id FROM menu_items WHERE LOWER(name)=LOWER($1) LIMIT 1`,
    [name]
  );
  let itemId;
  if (existing.rows[0]) {
    itemId = existing.rows[0].id;
    await client.query(
      `UPDATE menu_items
       SET category_id=$1, price=$2, is_active=TRUE, track_inventory=TRUE, updated_at=NOW()
       WHERE id=$3`,
      [categoryId, price, itemId]
    );
  } else {
    const inserted = await client.query(
      `INSERT INTO menu_items (category_id, name, description, price, is_active, track_inventory)
       VALUES ($1,$2,$3,$4,TRUE,TRUE) RETURNING id`,
      [categoryId, name, `${name} · PKR ${price}`, price]
    );
    itemId = inserted.rows[0].id;
  }

  const size = await client.query(
    `SELECT id FROM menu_item_sizes WHERE menu_item_id=$1 AND LOWER(size_name)='regular' LIMIT 1`,
    [itemId]
  );
  if (size.rows[0]) {
    await client.query(
      `UPDATE menu_item_sizes SET price=$1, is_active=TRUE, updated_at=NOW() WHERE id=$2`,
      [price, size.rows[0].id]
    );
  } else {
    await client.query(
      `INSERT INTO menu_item_sizes (menu_item_id, size_name, price, sort_order, is_active)
       VALUES ($1,'Regular',$2,1,TRUE)`,
      [itemId, price]
    );
  }

  await client.query(
    `INSERT INTO inventory (menu_item_id, quantity, low_stock_threshold, unit, purchase_price)
     VALUES ($1, 100, 15, 'pcs', $2)
     ON CONFLICT (menu_item_id) DO UPDATE SET
       unit = COALESCE(inventory.unit, 'pcs'),
       updated_at = NOW()`,
    [itemId, price]
  );

  return itemId;
}

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const drinksId = await ensureCategory(client, 'Drinks', 'Soft drinks and bottled water', 8);
    await ensureItem(client, drinksId, 'Soft Drink', 110);
    await ensureItem(client, drinksId, 'Water', 110);
    await client.query('COMMIT');
    console.log('Ensured Soft Drink and Water at Rs. 110 under Drinks');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
