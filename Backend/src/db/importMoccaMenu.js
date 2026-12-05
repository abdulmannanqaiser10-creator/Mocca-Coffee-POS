/**
 * Import complete official Mocca menu from "Mocca Menu Updated Saba.pdf" (5 pages).
 * Upserts by category+name — does not invent prices; deactivates stale catalog rows.
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const pool = require('./pool');

const U = (id) =>
  `https://images.unsplash.com/${id}?w=600&h=400&fit=crop&auto=format&q=80`;

const IMG = {
  brunch: U('photo-1533089860892-a7c6f0a88666', 'brunch'),
  eggs: U('photo-1525351484163-7529414344d8', 'eggs'),
  omelette: U('photo-1525351484163-7529414344d8', 'omelette'),
  frenchToast: U('photo-1482049016687-2d3e1b311543', 'french-toast'),
  waffle: U('photo-1562376552-0d160a2f238d', 'waffle'),
  pancakes: U('photo-1528207776546-365bb710ee93', 'pancakes'),
  fruitYogurt: U('photo-1488477181946-6428a0291777', 'yogurt'),
  chickenSalad: U('photo-1546793665-c74683f339c1', 'chicken-salad'),
  caesar: U('photo-1550304943-4f24f54ddde9', 'caesar'),
  soup: U('photo-1547592166-23ac45744acd', 'soup'),
  fries: U('photo-1573080496219-bb080dd4f877', 'fries'),
  wedges: U('photo-1518013431117-eb1465fa5752', 'wedges'),
  mozzarella: U('photo-1531749668029-2db88e4276c7', 'mozzarella'),
  wings: U('photo-1567620832903-9fc6debc209f', 'wings'),
  shrimp: U('photo-1559737558-2f5a35f4523b', 'shrimp'),
  hummus: U('photo-1626645738196-c2a7c87a8f58', 'hummus'),
  pastaAlfredo: U('photo-1621996346565-e3dbc646d9a9', 'alfredo'),
  pastaArrabiata: U('photo-1563379926898-05f4575a45d8', 'arrabiata'),
  grilledChicken: U('photo-1598103442097-8b74394b95c6', 'grilled-chicken'),
  stuffedChicken: U('photo-1604908176997-125f25cc6f3d', 'stuffed-chicken'),
  club: U('photo-1528735602780-2552fd46c7af', 'club'),
  fish: U('photo-1519708227418-c8fd9a32b7a2', 'fish'),
  fishChips: U('photo-1579208030886-b937da0925dc', 'fish-chips'),
  panini: U('photo-1528735602780-2552fd46c7af', 'panini'),
  burgerChicken: U('photo-1568901346375-23c9450c58cd', 'chicken-burger'),
  burgerBeef: U('photo-1550547660-d9450f859349', 'beef-burger'),
  macaron: U('photo-1558326561-8e43be9909b1', 'macaron'),
  muffin: U('photo-1607958996333-41aef7caefaa', 'muffin'),
  cookie: U('photo-1499636136210-6f4ee915583e', 'cookie'),
  energyBar: U('photo-1606313564200-e75d5e30476c', 'bar'),
  brownie: U('photo-1606313564200-e75d5e30476c', 'brownie'),
  carrotCake: U('photo-1578985545062-69928b1d9587', 'carrot'),
  bananaCake: U('photo-1606890737304-57a1ca8a5b62', 'banana-cake'),
  bananaBread: U('photo-1586444248902-2f64eddc13df', 'banana-bread'),
  chocolateCake: U('photo-1606313564200-e75d5e30476c', 'choc-cake'),
  cheesecake: U('photo-1533134242443-d4fd215305ad', 'cheesecake'),
  tresLeches: U('photo-1464349095431-e9a21285b5f3', 'tres'),
  redVelvet: U('photo-1578985545062-69928b1d9587', 'red-velvet'),
  tiramisu: U('photo-1571877227200-a0d98ea607e9', 'tiramisu'),
  latte: U('photo-1561882468-9110e03e0f78', 'latte'),
  cappuccino: U('photo-1572442388796-11668a67e53d', 'cappuccino'),
  espresso: U('photo-1510590337019-5ef8d3d32116', 'espresso'),
  americano: U('photo-1514432324607-a09d9b4aefdd', 'americano'),
  hotChocolate: U('photo-1542990253-0d0f5be5f0ed', 'hot-choc'),
  icedCoffee: U('photo-1517701604599-bb29b565090c', 'iced'),
  frenchPress: U('photo-1495474472287-4d71bcdd2085', 'press'),
  tea: U('photo-1556679343-c7306c1976bc', 'tea'),
  beans: U('photo-1447933601403-0c6688de566e', 'beans'),
  frappe: U('photo-1572490122747-3968b75cc699', 'frappe'),
  shake: U('photo-1577805947697-89e18249d767', 'shake'),
  lemonade: U('photo-1621263764928-df1444c5e859', 'lemonade'),
  icedTea: U('photo-1556679343-c7306c1976bc', 'iced-tea'),
  water: U('photo-1548839140-29a749e1cf4d', 'water'),
  softDrink: U('photo-1629203851122-3726ecdf080e', 'soda'),
  redBull: U('photo-1629203851122-3726ecdf080e', 'energy'),
  smoothie: U('photo-1623065422902-30a2d94b9d5d', 'smoothie'),
  juice: U('photo-1600271886742-f049cd451bba', 'juice'),
  granita: U('photo-1497534446932-c925b458314e', 'granita'),
};

const RL = (r, l) => [
  { size_name: 'Regular', price: r, sort_order: 1 },
  { size_name: 'Large', price: l, sort_order: 2 },
];
const ONE = (p, name = 'Regular') => [{ size_name: name, price: p, sort_order: 1 }];

const categories = [
  { name: 'All-Day Breakfast', description: 'Paleo-style, skinny or spicy breakfast options', image_url: IMG.brunch, sort_order: 1 },
  { name: 'Waffles, Pancakes, Crêpes & Fruit', description: 'Sweet breakfast classics', image_url: IMG.waffle, sort_order: 2 },
  { name: 'Artisan & Organic Salads', description: 'Premium produce with Mocca vinaigrette', image_url: IMG.caesar, sort_order: 3 },
  { name: 'Soups & Snacks', description: 'Soups, fries and shareable snacks', image_url: IMG.fries, sort_order: 4 },
  { name: 'Classic Comfort Food', description: 'Pasta, grilled mains, fish and club sandwich', image_url: IMG.pastaArrabiata, sort_order: 5 },
  { name: 'Grilled Panini Sandwiches', description: 'Ciabatta or wholewheat with wedges or fries', image_url: IMG.panini, sort_order: 6 },
  { name: 'Burgers', description: 'All burgers served with French fries and coleslaw', image_url: IMG.burgerBeef, sort_order: 7 },
  { name: 'Patisserie & Desserts', description: 'Macarons, muffins, cookies and brownies', image_url: IMG.macaron, sort_order: 8 },
  { name: 'Cakes & Bakes', description: 'House-baked cakes and specialty desserts', image_url: IMG.cheesecake, sort_order: 9 },
  { name: 'Classic Hot Coffee Beverages', description: 'Espresso drinks — Regular | Large', image_url: IMG.latte, sort_order: 10 },
  { name: 'Flavoured Hot Signature Coffees', description: 'Signature flavoured hot coffees', image_url: IMG.cappuccino, sort_order: 11 },
  { name: 'Iced Coffees on the Rocks', description: 'Chilled specialty iced coffees', image_url: IMG.icedCoffee, sort_order: 12 },
  { name: 'Artisan Teas & Hot Chocolate', description: 'Teas and Swiss hot chocolate', image_url: IMG.tea, sort_order: 13 },
  { name: 'Micro-Roasted Single Estate Coffees', description: 'Brewed single-estate coffees', image_url: IMG.beans, sort_order: 14 },
  { name: 'Blended Frappes & Thickshakes', description: 'Blended coffee and dessert frappes', image_url: IMG.frappe, sort_order: 15 },
  { name: 'Lemonade, Ice Tea & Soft Drinks', description: 'Refreshers and bottled drinks', image_url: IMG.lemonade, sort_order: 16 },
  { name: 'Cakeshakes', description: 'Cake blended with ice cream', image_url: IMG.shake, sort_order: 17 },
  { name: 'Fresh Fruit Smoothies & Juices', description: 'Slow juices and dairy smoothies', image_url: IMG.smoothie, sort_order: 18 },
  { name: 'Granita Ice-Blend Smoothies', description: 'Icy fruit granita blends', image_url: IMG.granita, sort_order: 19 },
];

/** [category, name, description, image, stock, sizes[]] — prices from PDF */
const items = [
  // Page 1 — Breakfast
  ['All-Day Breakfast', 'The Mocca Brunch', 'Full platter with latte/cappuccino or Breakfast Detox Smoothie; eggs, mozzarella, wedges, chicken mousse, scone, yogurt & blueberry pancakes', IMG.brunch, 80, ONE(1850)],
  ['All-Day Breakfast', 'Fried Eggs', 'Two eggs to your liking, served with toasted bread', IMG.eggs, 120, ONE(780)],
  ['All-Day Breakfast', 'Scrambled Eggs', 'Fluffy eggs served with toasted bread', IMG.eggs, 120, ONE(780)],
  ['All-Day Breakfast', 'Spicy Huevos Rancheros Omelette', 'Tomatoes, olives, red onion, chili beans, Ranchero sauce, Mozzarella and mature Cheddar', IMG.omelette, 100, ONE(1050)],
  ['All-Day Breakfast', 'The Mocca Omelette', 'Tomatoes, olives, cheese & pesto with fresh and dried herbs', IMG.omelette, 100, ONE(1050)],
  ['All-Day Breakfast', 'Skinny Egg White Omelette', 'Egg whites, tomato, spinach & herbs. No cheese', IMG.omelette, 100, ONE(925)],
  ['All-Day Breakfast', 'Chicken & Mushroom Omelette', 'Grilled chicken strips and marinated mushrooms', IMG.omelette, 100, ONE(950)],
  ['All-Day Breakfast', 'Build Your Own Omelette', 'Customise your omelette', IMG.omelette, 100, ONE(865)],
  ['All-Day Breakfast', 'Nutella French Toast', 'Served with maple syrup', IMG.frenchToast, 90, ONE(1199)],

  ['Waffles, Pancakes, Crêpes & Fruit', 'Waffles, Pancakes & Crêpes Platter', 'Cinnamon-vanilla waffles, blueberry pancakes and Swedish crêpes with Nutella, preserve and maple syrup', IMG.waffle, 90, ONE(1149)],
  ['Waffles, Pancakes, Crêpes & Fruit', 'Waffle with the Works', 'Waffle with banana, Nutella, chocolate and caramel sauces, walnuts', IMG.waffle, 90, [
    { size_name: 'Regular', price: 875, sort_order: 1 },
    { size_name: 'With Vanilla Ice Cream', price: 1195, sort_order: 2 },
  ]],
  ['Waffles, Pancakes, Crêpes & Fruit', 'Pancakes', 'Stack of traditional pancakes with seasonal fruit and maple syrup', IMG.pancakes, 90, ONE(1249)],
  ['Waffles, Pancakes, Crêpes & Fruit', 'Fresh Fruit with Low-Fat Yogurt & Granola', 'Seasonal fruit with granola; optional maple syrup or honey', IMG.fruitYogurt, 100, ONE(825)],

  ['Artisan & Organic Salads', 'Grilled Chicken Salad', 'Grilled chicken strips, bell peppers and Parmesan', IMG.chickenSalad, 100, ONE(1095)],
  ['Artisan & Organic Salads', 'Caesar Salad', 'Crisp lettuce, house dressing, grilled chicken breast and Parmesan', IMG.caesar, 100, ONE(1095)],

  ['Soups & Snacks', 'Cream of Chicken Soup', 'Chicken chunks and mushroom bits in a creamy soup', IMG.soup, 100, ONE(650)],
  ['Soups & Snacks', 'Clear Chicken & Vegetable Soup', 'Thai soup with chicken and fresh vegetables', IMG.soup, 100, ONE(650)],
  ['Soups & Snacks', 'French Fries', 'Served with garlic mayo or French remoulade', IMG.fries, 150, ONE(540)],
  ['Soups & Snacks', 'Potato Wedges', 'Low-fat oven-baked rosemary-paprika potato wedges', IMG.wedges, 120, ONE(650)],
  ['Soups & Snacks', 'Loaded Fries', 'Fries topped with cheese, jalapeños, olives and house dressing', IMG.fries, 100, ONE(925)],
  ['Soups & Snacks', 'Mozzarella Strips', 'Crispy breaded cheese with tangy salsa', IMG.mozzarella, 100, ONE(925)],
  ['Soups & Snacks', 'Buffalo Chicken Wings', 'Chicken wings tossed in hot Buffalo sauce', IMG.wings, 100, ONE(1095)],
  ['Soups & Snacks', 'Dynamite Shrimps', 'Battered shrimp in Dynamite sauce on lettuce', IMG.shrimp, 80, ONE(1495)],
  ['Soups & Snacks', 'Hummus Platter', 'Levantine dip with olive oil, toasted bread and greens', IMG.hummus, 100, ONE(750)],

  // Page 2 — Comfort / Panini / Burgers
  ['Classic Comfort Food', 'Penne Alfredo Pasta', 'Sliced chicken and mushrooms with Alfredo sauce; garlic bread', IMG.pastaAlfredo, 90, ONE(1295)],
  ['Classic Comfort Food', 'Penne Arrabiata Spicy Grilled Pasta', 'Spicy tomato chilli sauce with grilled chicken, semi-dried tomatoes & Mozzarella', IMG.pastaArrabiata, 90, ONE(1175)],
  ['Classic Comfort Food', 'Mocca Grilled Chicken', 'Charcoal grilled chicken with Velouté, vegetables & salad', IMG.grilledChicken, 80, ONE(1425)],
  ['Classic Comfort Food', 'Stuffed Chicken', 'Breaded chicken with Béchamel, mashed potatoes and vegetables', IMG.stuffedChicken, 80, ONE(1649)],
  ['Classic Comfort Food', 'Club Sandwich', 'Grilled chicken & turkey bacon; skinny or spicy options', IMG.club, 100, ONE(1399)],
  ['Classic Comfort Food', 'Creamy Lemon Butter Fish', 'Grilled sole with lemon butter sauce and sautéed vegetables', IMG.fish, 70, ONE(1625)],
  ['Classic Comfort Food', 'Fish and Chips', 'English-style fish and chips with mashed peas', IMG.fishChips, 70, ONE(1625)],

  ['Grilled Panini Sandwiches', 'Grilled Tarragon-Lime Chicken', 'Mozzarella, Edam, basil pesto, semi-dried tomatoes, tarragon-lime chicken', IMG.panini, 90, ONE(1260)],
  ['Grilled Panini Sandwiches', 'Grilled Paprika-Jalapeno Chicken', 'Mozzarella, Edam, sundried tomato pesto, paprika-jalapeño chicken', IMG.panini, 90, ONE(1260)],
  ['Grilled Panini Sandwiches', 'Mexicali Chicken', 'Cheddar, Ranchero sauce, chilli beans, paprika-jalapeño chicken, olives', IMG.panini, 90, ONE(1260)],
  ['Grilled Panini Sandwiches', 'Spicy Tandoori Chicken', 'Mozzarella, Cheddar, sundried tomato pesto, tandoori chicken, red peppers', IMG.panini, 90, ONE(1245)],
  ['Grilled Panini Sandwiches', 'Beef, Onion & Green Chilli', 'Cheddar, sundried tomato pesto, beef shavings, red onion, green chilli', IMG.panini, 90, ONE(1345)],
  ['Grilled Panini Sandwiches', 'Pepperoni Parmesan', 'Mozzarella, Parmesan, sundried tomato pesto, mushrooms, beef pepperoni', IMG.panini, 90, ONE(1315)],

  ['Burgers', 'Crispy Fried Chicken Burger', 'Crumb-fried chicken, garlic mayo, pickles, lettuce and cheese', IMG.burgerChicken, 100, ONE(1149)],
  ['Burgers', 'Grilled BBQ Chicken Burger', 'Grilled chicken, homemade chilli sauce, jalapeño and lettuce', IMG.burgerChicken, 100, ONE(1049)],
  ['Burgers', 'Beef, Cheese & Mushroom Burger', 'Grilled beef patty, sautéed mushrooms, lettuce and cheese', IMG.burgerBeef, 100, ONE(1175)],
  ['Burgers', 'Smokey Beef Burger', 'Grilled beef patty, chilli mince, garlic chilli sauce, lettuce and cheese', IMG.burgerBeef, 100, ONE(1175)],

  // Page 3 — Desserts
  ['Patisserie & Desserts', 'French Macarons', 'Gluten-free; flavours include Chocolate-Hazelnut, Lemon Cheesecake, Dulce de Leche, Pistachio, Strawberries & Cream, Mocca Cappuccino and more', IMG.macaron, 200, [
    { size_name: 'Per Piece', price: 290, sort_order: 1 },
    { size_name: 'Box of 6', price: 1640, sort_order: 2 },
  ]],
  ['Patisserie & Desserts', 'Muffin Triple Chocolate', 'Tall muffin with premium imported ingredients', IMG.muffin, 100, ONE(470)],
  ['Patisserie & Desserts', 'Muffin Chocolate Chip', 'Tall chocolate chip muffin', IMG.muffin, 100, ONE(470)],
  ['Patisserie & Desserts', 'Muffin Vanilla-Blueberry', 'Tall vanilla-blueberry muffin', IMG.muffin, 100, ONE(470)],
  ['Patisserie & Desserts', 'Chewy Cookie Vanilla-Walnut', 'Swiss milk and dark chocolate', IMG.cookie, 120, ONE(500)],
  ['Patisserie & Desserts', 'Chewy Cookie Triple Chocolate', 'Swiss milk, dark & white chocolate', IMG.cookie, 120, ONE(500)],
  ['Patisserie & Desserts', 'Chewy Cookie Nutella & Hazelnut', 'Nutella and hazelnut cookie', IMG.cookie, 120, ONE(500)],
  ['Patisserie & Desserts', 'Paleo NRG Bar', 'Low-fat dark Swiss chocolate-coated bar with figs, dates, oats, cocoa and coconut', IMG.energyBar, 100, ONE(590)],
  ['Patisserie & Desserts', 'Swiss Chocolate Brownie with Walnuts', 'Dark, dense, fudgy and moist', IMG.brownie, 100, ONE(490)],
  ['Patisserie & Desserts', "The Forget-About-Molten-Lava-Cake Brownie Melt", 'Warm Swiss chocolate brownie with ganache, vanilla ice cream, hazelnuts and mint', IMG.brownie, 80, ONE(995)],

  ['Cakes & Bakes', 'Low-Fat Carrot Cake', 'Moist carrot cake with walnuts, Swiss dark chocolate & Philadelphia light cream cheese', IMG.carrotCake, 80, ONE(650)],
  ['Cakes & Bakes', 'Low-Fat Banana Cake', 'Banana cake with hazelnuts, Swiss dark chocolate & cream cheese topping', IMG.bananaCake, 80, ONE(650)],
  ['Cakes & Bakes', 'Banana Bread', 'Buttery sponge with bananas and brown sugar', IMG.bananaBread, 90, ONE(420)],
  ['Cakes & Bakes', 'Chocolate Ganache', 'With marzipan & chocolate ganache, served with vanilla ice cream', IMG.chocolateCake, 80, ONE(695)],
  ['Cakes & Bakes', 'New York Cheesecake', 'Baked, thick and dense with biscuit base', IMG.cheesecake, 80, ONE(750)],
  ['Cakes & Bakes', 'Tres Leches Cake', 'Moist milk cake with delicate chocolate ganache topping', IMG.tresLeches, 80, ONE(790)],
  ['Cakes & Bakes', 'Chocolate Velvet Cake', 'Melting, luscious chocolate cake', IMG.chocolateCake, 80, ONE(790)],
  ['Cakes & Bakes', 'Lotus Butter Cake', 'Buttery sponge with Lotus butter cream layers', IMG.carrotCake, 80, ONE(790)],
  ['Cakes & Bakes', 'Tiramisu Cake', 'Italian tiramisu layered as a cake', IMG.tiramisu, 80, ONE(790)],
  ['Cakes & Bakes', 'Red Velvet Cake', 'Classic red velvet with Philadelphia cream cheese topping', IMG.redVelvet, 80, ONE(790)],

  // Page 4 — Coffee
  ['Classic Hot Coffee Beverages', 'Mocca Dark Roast French Press', 'Smoky dark roast French Press', IMG.frenchPress, 150, ONE(725)],
  ['Classic Hot Coffee Beverages', 'Mocca Dark Roast Hario Drip', 'Smoky dark roast Hario drip', IMG.frenchPress, 150, ONE(725)],
  ['Classic Hot Coffee Beverages', 'Mocca Dark Roast Aeropress', 'Smoky dark roast Aeropress', IMG.frenchPress, 150, ONE(725)],
  ['Classic Hot Coffee Beverages', 'Latte', 'Classic steamed milk espresso latte', IMG.latte, 200, RL(675, 850)],
  ['Classic Hot Coffee Beverages', 'Flavoured Latte Macchiato', 'Latte macchiato with flavour syrup', IMG.latte, 180, RL(675, 850)],
  ['Classic Hot Coffee Beverages', 'Cappuccino', 'Espresso with steamed milk foam', IMG.cappuccino, 200, RL(675, 820)],
  ['Classic Hot Coffee Beverages', 'Espresso', 'Short espresso shot', IMG.espresso, 220, [
    { size_name: 'Single', price: 490, sort_order: 1 },
    { size_name: 'Double', price: 570, sort_order: 2 },
  ]],
  ['Classic Hot Coffee Beverages', 'Espresso Macchiato', 'Espresso marked with milk foam', IMG.espresso, 180, RL(475, 620)],
  ['Classic Hot Coffee Beverages', 'Cortado', 'Espresso cut with steamed milk', IMG.latte, 180, [
    { size_name: 'Single', price: 475, sort_order: 1 },
    { size_name: 'Double', price: 545, sort_order: 2 },
  ]],
  ['Classic Hot Coffee Beverages', 'Americano', 'Espresso diluted with hot water', IMG.americano, 200, RL(570, 650)],
  ['Classic Hot Coffee Beverages', 'Affogato', 'Espresso poured over ice cream', IMG.espresso, 120, RL(600, 690)],

  ['Flavoured Hot Signature Coffees', 'Moccaccino', 'Steamed chocolate milk, espresso, Monin cinnamon syrup', IMG.hotChocolate, 150, RL(650, 720)],
  ['Flavoured Hot Signature Coffees', 'Swiss Chocolate Latte', 'Steamed milk, espresso, Swiss dark/milk/white chocolate', IMG.latte, 150, RL(775, 860)],
  ['Flavoured Hot Signature Coffees', 'Hazel Nocciola', 'Milky coffee with hazelnut and Nocciola drizzle', IMG.latte, 150, RL(775, 860)],
  ['Flavoured Hot Signature Coffees', 'Caramelito', 'Milky coffee with caramel and Dulce de Leche drizzle', IMG.latte, 150, RL(775, 860)],
  ['Flavoured Hot Signature Coffees', 'Skinny & Sugar-Free Vanilla / Hazelnut Cap', 'Skinny sugar-free flavoured cappuccino', IMG.cappuccino, 140, RL(800, 875)],
  ['Flavoured Hot Signature Coffees', 'White / Dark Chocolate Mocca', 'Chocolate mocca latte', IMG.hotChocolate, 150, RL(775, 860)],
  ['Flavoured Hot Signature Coffees', 'Gingerbread Cap', 'Gingerbread flavoured cappuccino', IMG.cappuccino, 140, RL(775, 860)],
  ['Flavoured Hot Signature Coffees', 'Butterscotch Cap', 'Butterscotch flavoured cappuccino', IMG.cappuccino, 140, RL(775, 860)],

  ['Iced Coffees on the Rocks', 'Flavoured Iced Latte Macchiato', 'Iced latte macchiato with flavour', IMG.icedCoffee, 140, RL(775, 899)],
  ['Iced Coffees on the Rocks', 'Iced Moccaccino / Hazelcino', 'Iced chocolate or hazelnut coffee', IMG.icedCoffee, 140, RL(775, 899)],
  ['Iced Coffees on the Rocks', 'Skinny Iced Latte', 'Lighter iced latte', IMG.icedCoffee, 140, RL(775, 899)],
  ['Iced Coffees on the Rocks', 'Skinny Greek-Style Frappé', 'Skinny Greek-style iced frappé', IMG.frappe, 140, RL(775, 899)],
  ['Iced Coffees on the Rocks', 'Skinny Iced Americano', 'Lighter iced americano', IMG.icedCoffee, 150, RL(600, 695)],

  ['Artisan Teas & Hot Chocolate', 'Mighty Leaf Tea with Dry Fruit Sampler', 'Premium tea with dry fruit sampler', IMG.tea, 120, ONE(850)],
  ['Artisan Teas & Hot Chocolate', 'Twinings Tea', 'Classic Twinings tea', IMG.tea, 150, ONE(450)],
  ['Artisan Teas & Hot Chocolate', 'Swiss Hot Chocolate', 'Steamed milk with Swiss dark, milk or white chocolate', IMG.hotChocolate, 150, RL(650, 725)],

  ['Micro-Roasted Single Estate Coffees', 'Single Estate French Press', 'Micro-roasted single estate French Press', IMG.beans, 120, ONE(785)],
  ['Micro-Roasted Single Estate Coffees', 'Single Estate Hario Drip', 'Micro-roasted single estate Hario drip', IMG.beans, 120, ONE(785)],
  ['Micro-Roasted Single Estate Coffees', 'Single Estate Aeropress', 'Micro-roasted single estate Aeropress', IMG.beans, 120, ONE(750)],

  // Page 5 — Cold drinks
  ['Blended Frappes & Thickshakes', 'Espresso Coffee Frappe', 'Espresso & vanilla ice cream, blended thickshake style', IMG.frappe, 120, RL(799, 899)],
  ['Blended Frappes & Thickshakes', 'Mocca Coffee Frappe', 'Espresso & chocolate sauce ice cream blend', IMG.frappe, 120, RL(799, 899)],
  ['Blended Frappes & Thickshakes', 'Caramel Coffee Frappe', 'Espresso & caramel sauce ice cream blend', IMG.frappe, 120, RL(799, 899)],
  ['Blended Frappes & Thickshakes', 'Ferrero Coffee Frappe', 'Espresso & Ferrero Rocher ice cream blend', IMG.frappe, 120, RL(799, 899)],
  ['Blended Frappes & Thickshakes', 'Caramint Frappe', 'No coffee: Dulce de Leche caramel and mint ice cream', IMG.frappe, 120, RL(799, 899)],
  ['Blended Frappes & Thickshakes', 'Berry White Choc Frappe', 'No coffee: berry and white chocolate ice cream', IMG.frappe, 120, RL(799, 899)],

  ['Lemonade, Ice Tea & Soft Drinks', 'Ginger Lime Lemonade', 'Healthy lemonade akin to Ginger Fizz', IMG.lemonade, 150, RL(485, 590)],
  ['Lemonade, Ice Tea & Soft Drinks', 'Iced Tea Lemon', 'Refreshing lemon iced tea', IMG.icedTea, 150, RL(575, 675)],
  ['Lemonade, Ice Tea & Soft Drinks', 'Iced Tea Peach', 'Refreshing peach iced tea', IMG.icedTea, 150, RL(575, 675)],
  ['Lemonade, Ice Tea & Soft Drinks', 'Iced Tea Raspberry', 'Refreshing raspberry iced tea', IMG.icedTea, 150, RL(575, 675)],
  ['Lemonade, Ice Tea & Soft Drinks', 'Nestlé Still Water', '50 cl bottle', IMG.water, 200, ONE(120, '50 cl')],
  ['Lemonade, Ice Tea & Soft Drinks', 'Red Bull', '25 cl can', IMG.redBull, 150, ONE(575, '25 cl')],
  ['Lemonade, Ice Tea & Soft Drinks', 'Assorted Soft Drinks', '33 cl can', IMG.softDrink, 200, ONE(180, '33 cl')],

  ['Cakeshakes', 'Vanilla Chai & Cookies Cakeshake', 'Cookies dipped in Masala Chai blended with vanilla ice cream', IMG.shake, 100, RL(775, 850)],
  ['Cakeshakes', 'Cinnamon Carrot Cakeshake', 'Carrot cake blended with vanilla ice cream', IMG.shake, 100, RL(775, 850)],
  ['Cakeshakes', 'Peanut Butter & Brownie Cakeshake', "Reese's cup inside a brownie inside vanilla ice cream", IMG.shake, 100, RL(795, 850)],
  ['Cakeshakes', 'Lemon Meringue Pie Cakeshake', 'Lemon pie, lemon coulis and vanilla ice cream', IMG.shake, 100, RL(775, 890)],
  ['Cakeshakes', 'Nutella Cakeshake', 'Nutella, cookies and vanilla ice cream', IMG.shake, 100, RL(800, 899)],
  ['Cakeshakes', 'Mars Cakeshake', 'Rich caramel with malty chocolate notes', IMG.shake, 100, RL(775, 825)],
  ['Cakeshakes', 'Snickers Cakeshake', 'Nutty chocolate and caramel', IMG.shake, 100, RL(775, 825)],

  ['Fresh Fruit Smoothies & Juices', 'Fresh Fruit Slow Juice Apple-Mint-Ginger', 'Slow-pressed juice', IMG.juice, 120, RL(625, 750)],
  ['Fresh Fruit Smoothies & Juices', 'Fresh Fruit Slow Juice Carrot-Orange', 'Slow-pressed juice', IMG.juice, 120, RL(625, 750)],
  ['Fresh Fruit Smoothies & Juices', 'Fresh Fruit Slow Juice Grapefruit', 'Slow-pressed juice', IMG.juice, 120, RL(625, 750)],
  ['Fresh Fruit Smoothies & Juices', 'Fresh Fruit Smoothie', 'Blended with banana, juice and ice', IMG.smoothie, 120, RL(700, 790)],
  ['Fresh Fruit Smoothies & Juices', 'Breakfast Detox Dairy Smoothie', 'Skim milk, low-fat yogurt, strawberry, banana and lemon', IMG.smoothie, 100, ONE(800, 'Large')],
  ['Fresh Fruit Smoothies & Juices', 'Berry Blast Dairy Smoothie', 'Skim milk, yogurt, forest berries, banana and cranberry', IMG.smoothie, 120, RL(700, 795)],

  ['Granita Ice-Blend Smoothies', 'Tropical Ice Smoothie', 'Mango, orange, guava and pineapple', IMG.granita, 120, RL(715, 795)],
  ['Granita Ice-Blend Smoothies', 'Citrus Ice Smoothie', 'Orange, lemon, lime and white grape', IMG.granita, 120, RL(695, 790)],
  ['Granita Ice-Blend Smoothies', 'Forest Berry Ice Smoothie', 'Strawberry, blueberry and blackcurrant', IMG.granita, 120, RL(685, 750)],
  ['Granita Ice-Blend Smoothies', 'Ginger Lime Minty Granita', 'Ginger, lime and mint leaves', IMG.granita, 120, RL(655, 725)],
  ['Granita Ice-Blend Smoothies', 'Kiwi Green Meadow Cooler', 'Lemon, lime, kiwi and mint', IMG.granita, 120, RL(675, 715)],
];

async function upsertCategory(client, cat) {
  const existing = await client.query('SELECT id FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1', [
    cat.name,
  ]);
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
       quantity = GREATEST(inventory.quantity, EXCLUDED.quantity),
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
  console.log(`Importing ${categories.length} categories / ${items.length} items from PDF menu…`);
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
      if (!categoryIds[catName]) throw new Error(`Missing category mapping: ${catName}`);
      const id = await upsertItem(client, categoryIds[catName], name, description, imageUrl, stock, sizes);
      keepItemIds.push(id);
    }

    // Soft-deactivate stale catalog (preserve FK history); unlink sizes not in import
    await client.query(
      `UPDATE menu_items SET is_active=FALSE, updated_at=NOW()
       WHERE id <> ALL($1::uuid[])`,
      [keepItemIds]
    );
    await client.query(
      `UPDATE categories SET is_active=FALSE, updated_at=NOW()
       WHERE id <> ALL($1::uuid[])`,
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
    console.log('Mocca PDF menu imported:');
    let totalItems = 0;
    for (const row of summary.rows) {
      totalItems += row.items;
      console.log(` - ${row.category}: ${row.items} items / ${row.sizes} sizes`);
    }
    console.log(`TOTAL active categories: ${summary.rows.length}, items: ${totalItems}`);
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
