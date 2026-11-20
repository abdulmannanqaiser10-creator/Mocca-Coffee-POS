require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const pool = require('./pool');

const map = {
  'Classic Cheeseburger': 850,
  'BBQ Bacon Burger': 990,
  'Veggie Burger': 750,
  'Margherita Pizza': 1200,
  'Pepperoni Feast': 1450,
  'BBQ Chicken Pizza': 1550,
  'Spaghetti Bolognese': 1100,
  'Creamy Alfredo': 1250,
  'Fresh Lemonade': 250,
  'Iced Coffee': 350,
  'Sparkling Water': 180,
  'Chocolate Lava Cake': 650,
  'New York Cheesecake': 550,
  'Loaded Fries': 450,
  Sides: null,
};

(async () => {
  for (const [name, price] of Object.entries(map)) {
    if (price == null) continue;
    await pool.query('UPDATE menu_items SET price = $1, updated_at = NOW() WHERE name = $2', [
      price,
      name,
    ]);
  }
  await pool.query('UPDATE menu_items SET price = ROUND(price), updated_at = NOW()');
  const r = await pool.query('SELECT name, price FROM menu_items ORDER BY name');
  console.log(r.rows.map((x) => `${x.name}=${x.price}`).join('\n'));
  await pool.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
