/**
 * Import official Mocca menu with size variants (from PDF DOC-20261109-WA0049)
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const pool = require('./pool');

const IMG = {
  hot: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&h=400&fit=crop',
  cappuccino: 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?w=600&h=400&fit=crop',
  hotChocolate: 'https://images.unsplash.com/photo-1542990253-0d0f5be5f0ed?w=600&h=400&fit=crop',
  latte: 'https://images.unsplash.com/photo-1561882468-9110e03e0f78?w=600&h=400&fit=crop',
  americano: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=600&h=400&fit=crop',
  macchiato: 'https://images.unsplash.com/photo-1485808191679-5f86510681a2?w=600&h=400&fit=crop',
  espresso: 'https://images.unsplash.com/photo-1510590337019-5ef8d3d32116?w=600&h=400&fit=crop',
  dessert: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=600&h=400&fit=crop',
  macaron: 'https://images.unsplash.com/photo-1569864358642-9d4483892c6f?w=600&h=400&fit=crop',
  muffin: 'https://images.unsplash.com/photo-1607958996333-41aef7caefaa?w=600&h=400&fit=crop',
  cookie: 'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=600&h=400&fit=crop',
  brownie: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600&h=400&fit=crop',
  cake: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=600&h=400&fit=crop',
  food: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&h=400&fit=crop',
  salad: 'https://images.unsplash.com/photo-1546793665-c74683f339c1?w=600&h=400&fit=crop',
  wrap: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&h=400&fit=crop',
  sandwich: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=600&h=400&fit=crop',
  burger: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&h=400&fit=crop',
  frappe: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=600&h=400&fit=crop',
  shake: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=600&h=400&fit=crop',
  boba: 'https://images.unsplash.com/photo-1525385133512-2f3bdd039054?w=600&h=400&fit=crop',
  coldCoffee: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?w=600&h=400&fit=crop',
  icedTea: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=600&h=400&fit=crop',
};

const categories = [
  { name: 'Hot Beverages', description: 'Customize your hot coffee with any flavour of choice (+ PKR 150)', image_url: IMG.hot, sort_order: 1 },
  { name: 'Dessert Menu', description: 'Sweet treats and bakery favorites', image_url: IMG.dessert, sort_order: 2 },
  { name: 'Food Menu', description: 'Fresh salads, wraps, sandwiches and burgers', image_url: IMG.food, sort_order: 3 },
  { name: 'Blended Frappes & Shakes', description: 'Rich blended coffees and signature shakes', image_url: IMG.frappe, sort_order: 4 },
  { name: 'Boba Tea', description: 'Refreshing fruit and milk boba teas', image_url: IMG.boba, sort_order: 5 },
  { name: 'Cold Coffee', description: 'Chilled specialty coffee drinks', image_url: IMG.coldCoffee, sort_order: 6 },
  { name: 'Ice Tea', description: 'Classic iced teas', image_url: IMG.icedTea, sort_order: 7 },
];

/** [category, name, description, image, stock, sizes[]] */
const items = [
  ['Hot Beverages', 'Cappuccino', 'Classic espresso with steamed milk foam', IMG.cappuccino, 200, [
    { size_name: 'Regular', price: 550, sort_order: 1 },
    { size_name: 'Large', price: 650, sort_order: 2 },
  ]],
  ['Hot Beverages', 'Hot Chocolate', 'Rich cocoa topped with steamed milk', IMG.hotChocolate, 180, [
    { size_name: 'Regular', price: 550, sort_order: 1 },
    { size_name: 'Large', price: 650, sort_order: 2 },
  ]],
  ['Hot Beverages', 'Latte', 'Smooth espresso and steamed milk', IMG.latte, 200, [
    { size_name: 'Regular', price: 550, sort_order: 1 },
    { size_name: 'Large', price: 650, sort_order: 2 },
  ]],
  ['Hot Beverages', 'Americano', 'Espresso diluted with hot water', IMG.americano, 200, [
    { size_name: 'Regular', price: 500, sort_order: 1 },
    { size_name: 'Large', price: 600, sort_order: 2 },
  ]],
  ['Hot Beverages', 'Coffee Flavour Latte Macchiato', 'Latte macchiato — choose flavour (+ PKR 150)', IMG.macchiato, 160, [
    { size_name: 'Regular', price: 550, sort_order: 1 },
    { size_name: 'Large', price: 650, sort_order: 2 },
  ]],
  ['Hot Beverages', 'Espresso', 'Short espresso shot', IMG.espresso, 220, [
    { size_name: 'Single Short', price: 450, sort_order: 1 },
    { size_name: 'Double Short', price: 550, sort_order: 2 },
  ]],

  ['Dessert Menu', 'Macaron Strawberry', 'Delicate strawberry macaron', IMG.macaron, 120, [{ size_name: 'Regular', price: 225, sort_order: 1 }]],
  ['Dessert Menu', 'Macaron Chocolate', 'Delicate chocolate macaron', IMG.macaron, 120, [{ size_name: 'Regular', price: 225, sort_order: 1 }]],
  ['Dessert Menu', 'Muffin (Chocolate)', 'Soft chocolate muffin', IMG.muffin, 100, [{ size_name: 'Regular', price: 330, sort_order: 1 }]],
  ['Dessert Menu', 'Muffin (Red Velvet)', 'Soft red velvet muffin', IMG.muffin, 100, [{ size_name: 'Regular', price: 330, sort_order: 1 }]],
  ['Dessert Menu', 'Chocolate Cookie', 'Freshly baked chocolate cookie', IMG.cookie, 140, [{ size_name: 'Regular', price: 300, sort_order: 1 }]],
  ['Dessert Menu', 'Vanilla Cookie', 'Freshly baked vanilla cookie', IMG.cookie, 140, [{ size_name: 'Regular', price: 300, sort_order: 1 }]],
  ['Dessert Menu', 'Brownie', 'Fudgy chocolate brownie', IMG.brownie, 100, [{ size_name: 'Regular', price: 310, sort_order: 1 }]],
  ['Dessert Menu', 'Banana Cake', 'Moist banana cake slice', IMG.cake, 80, [{ size_name: 'Regular', price: 550, sort_order: 1 }]],
  ['Dessert Menu', 'Chocolate Cake', 'Rich chocolate cake slice', IMG.cake, 80, [{ size_name: 'Regular', price: 550, sort_order: 1 }]],
  ['Dessert Menu', 'Carrot Cake', 'Classic carrot cake slice', IMG.cake, 80, [{ size_name: 'Regular', price: 550, sort_order: 1 }]],

  ['Food Menu', 'Caesar Salad', 'Crisp romaine with Caesar dressing', IMG.salad, 90, [{ size_name: 'Regular', price: 400, sort_order: 1 }]],
  ['Food Menu', 'Chicken Salad', 'Fresh salad topped with chicken', IMG.salad, 90, [{ size_name: 'Regular', price: 450, sort_order: 1 }]],
  ['Food Menu', 'Fajita Wrap', 'Grilled fajita wrap', IMG.wrap, 90, [{ size_name: 'Regular', price: 450, sort_order: 1 }]],
  ['Food Menu', 'Cold Sandwich', 'Chilled deli-style sandwich', IMG.sandwich, 90, [{ size_name: 'Regular', price: 375, sort_order: 1 }]],
  ['Food Menu', 'Tikka Sandwich', 'Spiced chicken tikka sandwich', IMG.sandwich, 90, [{ size_name: 'Regular', price: 450, sort_order: 1 }]],
  ['Food Menu', 'Egg Sandwich', 'Classic egg sandwich', IMG.sandwich, 90, [{ size_name: 'Regular', price: 320, sort_order: 1 }]],
  ['Food Menu', 'Panini Sandwich', 'Pressed panini sandwich', IMG.sandwich, 90, [{ size_name: 'Regular', price: 495, sort_order: 1 }]],
  ['Food Menu', 'Club Sandwich', 'Triple-layer club sandwich', IMG.sandwich, 90, [{ size_name: 'Regular', price: 490, sort_order: 1 }]],
  ['Food Menu', 'Chicken Burger', 'Grilled chicken burger', IMG.burger, 100, [{ size_name: 'Regular', price: 550, sort_order: 1 }]],

  ['Blended Frappes & Shakes', 'Espresso Coffee Frappe', 'Blended espresso coffee frappe', IMG.frappe, 120, [{ size_name: 'Regular', price: 750, sort_order: 1 }]],
  ['Blended Frappes & Shakes', 'Caramel Coffee Frappe', 'Blended caramel coffee frappe', IMG.frappe, 120, [{ size_name: 'Regular', price: 750, sort_order: 1 }]],
  ['Blended Frappes & Shakes', 'Mocca Coffee Frappe', 'Signature Mocca blended frappe', IMG.frappe, 120, [{ size_name: 'Regular', price: 750, sort_order: 1 }]],
  ['Blended Frappes & Shakes', 'Ferrero Coffee Frappe', 'Ferrero-style coffee frappe', IMG.frappe, 120, [{ size_name: 'Regular', price: 750, sort_order: 1 }]],
  ['Blended Frappes & Shakes', 'Nutella Shake', 'Creamy Nutella milkshake', IMG.shake, 100, [{ size_name: 'Regular', price: 800, sort_order: 1 }]],
  ['Blended Frappes & Shakes', 'Peanut Butter Brownie Cake Shake', 'Peanut butter brownie cake shake', IMG.shake, 100, [{ size_name: 'Regular', price: 800, sort_order: 1 }]],

  ['Boba Tea', 'Litchi Boba Tea', 'Litchi boba tea', IMG.boba, 150, [
    { size_name: 'Regular', price: 495, sort_order: 1 },
    { size_name: 'Large', price: 595, sort_order: 2 },
  ]],
  ['Boba Tea', 'Litchi Boba Tea Milk', 'Litchi boba tea with milk', IMG.boba, 150, [
    { size_name: 'Regular', price: 595, sort_order: 1 },
  ]],
  ['Boba Tea', 'Mango Boba Tea', 'Mango boba tea', IMG.boba, 150, [
    { size_name: 'Regular', price: 495, sort_order: 1 },
    { size_name: 'Large', price: 595, sort_order: 2 },
  ]],
  ['Boba Tea', 'Mango Boba Tea Milk', 'Mango boba tea with milk', IMG.boba, 150, [
    { size_name: 'Regular', price: 595, sort_order: 1 },
  ]],
  ['Boba Tea', 'Strawberry Boba Tea', 'Strawberry boba tea', IMG.boba, 150, [
    { size_name: 'Regular', price: 495, sort_order: 1 },
    { size_name: 'Large', price: 595, sort_order: 2 },
  ]],
  ['Boba Tea', 'Strawberry Boba Tea Milk', 'Strawberry boba tea with milk', IMG.boba, 150, [
    { size_name: 'Regular', price: 505, sort_order: 1 },
  ]],
  ['Boba Tea', 'Blue Berry Boba Tea', 'Blueberry boba tea', IMG.boba, 150, [
    { size_name: 'Large', price: 595, sort_order: 1 },
  ]],

  ['Cold Coffee', 'Flavored Iced Latte Macchiato', 'Iced latte macchiato with flavour', IMG.coldCoffee, 140, [
    { size_name: 'Regular', price: 650, sort_order: 1 },
    { size_name: 'Large', price: 750, sort_order: 2 },
  ]],
  ['Cold Coffee', 'Skinny Iced Latte', 'Lighter iced latte', IMG.coldCoffee, 140, [
    { size_name: 'Regular', price: 675, sort_order: 1 },
    { size_name: 'Large', price: 799, sort_order: 2 },
  ]],
  ['Cold Coffee', 'Iced Mochaccino / Hazelnut', 'Iced mochaccino or hazelnut', IMG.coldCoffee, 140, [
    { size_name: 'Regular', price: 650, sort_order: 1 },
    { size_name: 'Large', price: 750, sort_order: 2 },
  ]],

  ['Ice Tea', 'Iced Tea Lemon', 'Refreshing lemon iced tea', IMG.icedTea, 160, [
    { size_name: 'Regular', price: 375, sort_order: 1 },
    { size_name: 'Large', price: 475, sort_order: 2 },
  ]],
  ['Ice Tea', 'Iced Tea Raspberry', 'Refreshing raspberry iced tea', IMG.icedTea, 160, [
    { size_name: 'Regular', price: 375, sort_order: 1 },
    { size_name: 'Large', price: 475, sort_order: 2 },
  ]],
];

async function upsertCategory(client, cat) {
  const existing = await client.query('SELECT id FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1', [cat.name]);
  if (existing.rows[0]) {
    const updated = await client.query(
      `UPDATE categories
       SET name=$1, description=$2, image_url=$3, sort_order=$4, is_active=TRUE, updated_at=NOW()
       WHERE id=$5 RETURNING id`,
      [cat.name, cat.description, cat.image_url, cat.sort_order, existing.rows[0].id]
    );
    return updated.rows[0].id;
  }
  const inserted = await client.query(
    `INSERT INTO categories (name, description, image_url, sort_order, is_active)
     VALUES ($1,$2,$3,$4,TRUE) RETURNING id`,
    [cat.name, cat.description, cat.image_url, cat.sort_order]
  );
  return inserted.rows[0].id;
}

async function upsertItem(client, categoryId, name, description, imageUrl, stock, sizes) {
  const basePrice = Math.min(...sizes.map((s) => Number(s.price)));
  const existing = await client.query(
    `SELECT id FROM menu_items WHERE category_id=$1 AND LOWER(name)=LOWER($2) LIMIT 1`,
    [categoryId, name]
  );

  let itemId;
  if (existing.rows[0]) {
    const updated = await client.query(
      `UPDATE menu_items
       SET description=$1, price=$2, image_url=$3, is_active=TRUE, track_inventory=TRUE, updated_at=NOW()
       WHERE id=$4 RETURNING id`,
      [description, basePrice, imageUrl, existing.rows[0].id]
    );
    itemId = updated.rows[0].id;
  } else {
    const inserted = await client.query(
      `INSERT INTO menu_items (category_id, name, description, price, image_url, is_active, track_inventory)
       VALUES ($1,$2,$3,$4,$5,TRUE,TRUE) RETURNING id`,
      [categoryId, name, description, basePrice, imageUrl]
    );
    itemId = inserted.rows[0].id;
  }

  await client.query(
    `INSERT INTO inventory (menu_item_id, quantity, low_stock_threshold, unit)
     VALUES ($1, $2::numeric, 15::numeric, 'pcs')
     ON CONFLICT (menu_item_id) DO UPDATE SET
       quantity = EXCLUDED.quantity,
       low_stock_threshold = EXCLUDED.low_stock_threshold,
       updated_at = NOW()`,
    [itemId, Number(stock) || 0]
  );

  const keepSizeIds = [];
  for (const size of sizes) {
    const sizeExisting = await client.query(
      `SELECT id FROM menu_item_sizes WHERE menu_item_id=$1 AND LOWER(size_name)=LOWER($2) LIMIT 1`,
      [itemId, size.size_name]
    );
    if (sizeExisting.rows[0]) {
      const updated = await client.query(
        `UPDATE menu_item_sizes
         SET size_name=$1, price=$2, sort_order=$3, is_active=TRUE, updated_at=NOW()
         WHERE id=$4 RETURNING id`,
        [size.size_name, size.price, size.sort_order || 0, sizeExisting.rows[0].id]
      );
      keepSizeIds.push(updated.rows[0].id);
    } else {
      const inserted = await client.query(
        `INSERT INTO menu_item_sizes (menu_item_id, size_name, price, sort_order, is_active)
         VALUES ($1,$2,$3,$4,TRUE) RETURNING id`,
        [itemId, size.size_name, size.price, size.sort_order || 0]
      );
      keepSizeIds.push(inserted.rows[0].id);
    }
  }

  if (keepSizeIds.length) {
    await client.query(
      `UPDATE menu_item_sizes SET is_active=FALSE, updated_at=NOW()
       WHERE menu_item_id=$1 AND id <> ALL($2::uuid[])`,
      [itemId, keepSizeIds]
    );
  }

  return itemId;
}

async function main() {
  const client = await pool.connect();
  const keepItemIds = [];
  const keepCategoryIds = [];
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO settings (key, value, updated_at) VALUES
         ('restaurant_name', 'Mocca', NOW()),
         ('receipt_header', 'Mocca', NOW()),
         ('receipt_footer', 'Experience premium taste with every sip. - MOCCA', NOW()),
         ('currency', 'PKR', NOW()),
         ('currency_symbol', 'Rs.', NOW()),
         ('address', 'Lahore · Islamabad · Karachi', NOW()),
         ('phone', 'mocca.pk', NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`
    );

    const categoryIds = {};
    for (const cat of categories) {
      const id = await upsertCategory(client, cat);
      categoryIds[cat.name] = id;
      keepCategoryIds.push(id);
    }

    for (const [catName, name, description, imageUrl, stock, sizes] of items) {
      const id = await upsertItem(client, categoryIds[catName], name, description, imageUrl, stock, sizes);
      keepItemIds.push(id);
    }

    // Permanently remove demo/sample/stale catalog rows so Admin + POS only show official/uploaded menu.
    await client.query(
      `UPDATE order_items
       SET menu_item_id = NULL, size_id = NULL
       WHERE menu_item_id IS NOT NULL AND menu_item_id <> ALL($1::uuid[])`,
      [keepItemIds]
    );
    await client.query(
      `DELETE FROM inventory_transactions
       WHERE menu_item_id IS NOT NULL AND menu_item_id <> ALL($1::uuid[])`,
      [keepItemIds]
    );
    await client.query(
      `DELETE FROM menu_item_sizes WHERE menu_item_id <> ALL($1::uuid[])`,
      [keepItemIds]
    );
    await client.query(
      `DELETE FROM inventory WHERE menu_item_id <> ALL($1::uuid[])`,
      [keepItemIds]
    );
    await client.query(
      `DELETE FROM menu_items WHERE id <> ALL($1::uuid[])`,
      [keepItemIds]
    );
    await client.query(
      `DELETE FROM categories WHERE id <> ALL($1::uuid[])`,
      [keepCategoryIds]
    );

    await client.query('COMMIT');

    const summary = await pool.query(
      `SELECT c.name AS category, COUNT(DISTINCT m.id)::int AS items,
              COUNT(s.id)::int AS sizes
       FROM categories c
       LEFT JOIN menu_items m ON m.category_id=c.id AND m.is_active=TRUE
       LEFT JOIN menu_item_sizes s ON s.menu_item_id=m.id AND s.is_active=TRUE
       WHERE c.is_active=TRUE
       GROUP BY c.name, c.sort_order
       ORDER BY c.sort_order`
    );
    console.log('Mocca sized menu imported:');
    for (const row of summary.rows) {
      console.log(` - ${row.category}: ${row.items} items / ${row.sizes} sizes`);
    }
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Menu import failed:', err);
  process.exit(1);
});
