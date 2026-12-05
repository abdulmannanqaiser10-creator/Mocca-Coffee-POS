/**
 * Idempotent DEMO / ESTIMATED inventory + recipes seed.
 *
 * - Uses real menu items from the database (never invents products).
 * - Marks suppliers, ingredients, and recipes as Demo / Estimated.
 * - Recipes are inactive by default so POS sales do NOT deduct ingredient stock.
 * - Never overwrites verified (is_estimated=false) recipes or ingredients.
 * - Does not create purchases, POs, or stock-movement transactions.
 *
 * Run: node src/db/seedDemoInventoryRecipes.js
 */
const pool = require('./pool');

const DEMO_NOTE =
  'Demo / Estimated Data — sample only. Verify quantities & costs before activating.';

const SUPPLIERS = [
  {
    name: 'Lahore Fresh Produce Co. (Demo)',
    contact_name: 'Demo Purchasing',
    phone: '0300-0000001',
    email: 'demo-produce@example.com',
    payment_terms: 'Net 15 (Demo)',
    address: 'Lahore — Demo supplier',
    notes: DEMO_NOTE,
  },
  {
    name: 'Mocca Dairy & Bakery Supply (Demo)',
    contact_name: 'Demo Dairy Desk',
    phone: '0300-0000002',
    email: 'demo-dairy@example.com',
    payment_terms: 'Net 7 (Demo)',
    address: 'Lahore — Demo supplier',
    notes: DEMO_NOTE,
  },
  {
    name: 'Highland Coffee Roasters (Demo)',
    contact_name: 'Demo Roast Desk',
    phone: '0300-0000003',
    email: 'demo-coffee@example.com',
    payment_terms: 'COD (Demo)',
    address: 'Lahore — Demo supplier',
    notes: DEMO_NOTE,
  },
  {
    name: 'City Dry Goods & Sauces (Demo)',
    contact_name: 'Demo Dry Goods',
    phone: '0300-0000004',
    email: 'demo-drygoods@example.com',
    payment_terms: 'Net 30 (Demo)',
    address: 'Lahore — Demo supplier',
    notes: DEMO_NOTE,
  },
];

/** Shared ingredient catalogue — purchase_price is PKR per unit (kg/g/liter/ml/pcs). */
const INGREDIENTS = [
  // Proteins
  { name: 'Chicken Breast', category: 'Proteins', unit: 'kg', quantity: 18, min_stock: 4, purchase_price: 780, supplier: 0, sku: 'DEMO-CHICKEN' },
  { name: 'Beef Patty Mix', category: 'Proteins', unit: 'kg', quantity: 12, min_stock: 3, purchase_price: 1450, supplier: 0, sku: 'DEMO-BEEF' },
  { name: 'Turkey Bacon', category: 'Proteins', unit: 'kg', quantity: 4, min_stock: 1, purchase_price: 2200, supplier: 0, sku: 'DEMO-TURKEY' },
  { name: 'Eggs', category: 'Proteins', unit: 'pcs', quantity: 240, min_stock: 48, purchase_price: 35, supplier: 1, sku: 'DEMO-EGGS' },
  { name: 'Fish Fillet', category: 'Proteins', unit: 'kg', quantity: 6, min_stock: 1.5, purchase_price: 1800, supplier: 0, sku: 'DEMO-FISH' },

  // Dairy
  { name: 'Fresh Milk', category: 'Dairy', unit: 'liter', quantity: 60, min_stock: 12, purchase_price: 220, supplier: 1, sku: 'DEMO-MILK' },
  { name: 'Butter', category: 'Dairy', unit: 'kg', quantity: 8, min_stock: 2, purchase_price: 1450, supplier: 1, sku: 'DEMO-BUTTER' },
  { name: 'Mozzarella Cheese', category: 'Dairy', unit: 'kg', quantity: 7, min_stock: 2, purchase_price: 1650, supplier: 1, sku: 'DEMO-MOZZ' },
  { name: 'Cheddar Cheese', category: 'Dairy', unit: 'kg', quantity: 5, min_stock: 1.5, purchase_price: 1750, supplier: 1, sku: 'DEMO-CHEDDAR' },
  { name: 'Cream Cheese', category: 'Dairy', unit: 'kg', quantity: 4, min_stock: 1, purchase_price: 1900, supplier: 1, sku: 'DEMO-CREAMCH' },
  { name: 'Vanilla Ice Cream', category: 'Dairy', unit: 'liter', quantity: 20, min_stock: 4, purchase_price: 650, supplier: 1, sku: 'DEMO-ICECREAM' },
  { name: 'Greek Yogurt', category: 'Dairy', unit: 'kg', quantity: 6, min_stock: 1.5, purchase_price: 480, supplier: 1, sku: 'DEMO-YOGURT' },

  // Dry / bakery
  { name: 'All-Purpose Flour', category: 'Dry Goods', unit: 'kg', quantity: 25, min_stock: 5, purchase_price: 160, supplier: 3, sku: 'DEMO-FLOUR' },
  { name: 'Sugar', category: 'Dry Goods', unit: 'kg', quantity: 20, min_stock: 4, purchase_price: 190, supplier: 3, sku: 'DEMO-SUGAR' },
  { name: 'Burger Buns', category: 'Bakery', unit: 'pcs', quantity: 120, min_stock: 24, purchase_price: 45, supplier: 1, sku: 'DEMO-BUNS' },
  { name: 'Ciabatta Bread', category: 'Bakery', unit: 'pcs', quantity: 80, min_stock: 16, purchase_price: 70, supplier: 1, sku: 'DEMO-CIABATTA' },
  { name: 'Sliced Toast Bread', category: 'Bakery', unit: 'pcs', quantity: 60, min_stock: 12, purchase_price: 25, supplier: 1, sku: 'DEMO-TOAST' },
  { name: 'Pasta', category: 'Dry Goods', unit: 'kg', quantity: 10, min_stock: 2, purchase_price: 320, supplier: 3, sku: 'DEMO-PASTA' },
  { name: 'Pizza Dough Balls', category: 'Bakery', unit: 'pcs', quantity: 40, min_stock: 10, purchase_price: 90, supplier: 1, sku: 'DEMO-DOUGH' },

  // Produce
  { name: 'Potatoes', category: 'Produce', unit: 'kg', quantity: 40, min_stock: 8, purchase_price: 120, supplier: 0, sku: 'DEMO-POTATO' },
  { name: 'Mixed Salad Greens', category: 'Produce', unit: 'kg', quantity: 8, min_stock: 2, purchase_price: 450, supplier: 0, sku: 'DEMO-GREENS' },
  { name: 'Tomatoes', category: 'Produce', unit: 'kg', quantity: 12, min_stock: 3, purchase_price: 180, supplier: 0, sku: 'DEMO-TOMATO' },
  { name: 'Onions', category: 'Produce', unit: 'kg', quantity: 15, min_stock: 3, purchase_price: 110, supplier: 0, sku: 'DEMO-ONION' },
  { name: 'Mushrooms', category: 'Produce', unit: 'kg', quantity: 5, min_stock: 1.2, purchase_price: 520, supplier: 0, sku: 'DEMO-MUSHROOM' },
  { name: 'Spinach', category: 'Produce', unit: 'kg', quantity: 4, min_stock: 1, purchase_price: 280, supplier: 0, sku: 'DEMO-SPINACH' },
  { name: 'Avocado', category: 'Produce', unit: 'pcs', quantity: 36, min_stock: 8, purchase_price: 180, supplier: 0, sku: 'DEMO-AVOCADO' },
  { name: 'Fresh Fruit Mix', category: 'Produce', unit: 'kg', quantity: 10, min_stock: 2.5, purchase_price: 420, supplier: 0, sku: 'DEMO-FRUIT' },
  { name: 'Lemons', category: 'Produce', unit: 'kg', quantity: 6, min_stock: 1.5, purchase_price: 200, supplier: 0, sku: 'DEMO-LEMON' },

  // Coffee / beverage
  { name: 'Coffee Beans', category: 'Coffee', unit: 'kg', quantity: 15, min_stock: 3, purchase_price: 3200, supplier: 2, sku: 'DEMO-BEANS' },
  { name: 'Single Estate Coffee Beans', category: 'Coffee', unit: 'kg', quantity: 6, min_stock: 1.5, purchase_price: 4800, supplier: 2, sku: 'DEMO-ESTATE' },
  { name: 'Tea Leaves', category: 'Beverages', unit: 'kg', quantity: 3, min_stock: 0.8, purchase_price: 1800, supplier: 3, sku: 'DEMO-TEA' },
  { name: 'Cocoa Powder', category: 'Beverages', unit: 'kg', quantity: 4, min_stock: 1, purchase_price: 1400, supplier: 3, sku: 'DEMO-COCOA' },
  { name: 'Flavour Syrup', category: 'Beverages', unit: 'liter', quantity: 8, min_stock: 2, purchase_price: 950, supplier: 3, sku: 'DEMO-SYRUP' },
  { name: 'Ice Cubes', category: 'Beverages', unit: 'kg', quantity: 30, min_stock: 6, purchase_price: 40, supplier: 3, sku: 'DEMO-ICE' },
  { name: 'Soft Drink Cans', category: 'Beverages', unit: 'pcs', quantity: 96, min_stock: 24, purchase_price: 95, supplier: 3, sku: 'DEMO-SODA' },
  { name: 'Bottled Water', category: 'Beverages', unit: 'pcs', quantity: 120, min_stock: 24, purchase_price: 50, supplier: 3, sku: 'DEMO-WATER' },
  { name: 'Energy Drink Cans', category: 'Beverages', unit: 'pcs', quantity: 48, min_stock: 12, purchase_price: 220, supplier: 3, sku: 'DEMO-ENERGY' },

  // Sauces / pantry
  { name: 'Olive Oil', category: 'Sauces & Oils', unit: 'liter', quantity: 8, min_stock: 2, purchase_price: 1100, supplier: 3, sku: 'DEMO-OIL' },
  { name: 'Tomato Sauce', category: 'Sauces & Oils', unit: 'liter', quantity: 10, min_stock: 2, purchase_price: 380, supplier: 3, sku: 'DEMO-TOMSAUCE' },
  { name: 'Mayonnaise', category: 'Sauces & Oils', unit: 'kg', quantity: 5, min_stock: 1, purchase_price: 520, supplier: 3, sku: 'DEMO-MAYO' },
  { name: 'BBQ Sauce', category: 'Sauces & Oils', unit: 'liter', quantity: 4, min_stock: 1, purchase_price: 480, supplier: 3, sku: 'DEMO-BBQ' },
  { name: 'Pesto Sauce', category: 'Sauces & Oils', unit: 'kg', quantity: 2.5, min_stock: 0.6, purchase_price: 1600, supplier: 3, sku: 'DEMO-PESTO' },
  { name: 'Chocolate Sauce', category: 'Sauces & Oils', unit: 'liter', quantity: 5, min_stock: 1, purchase_price: 720, supplier: 3, sku: 'DEMO-CHOCS' },
  { name: 'Maple Syrup', category: 'Sauces & Oils', unit: 'liter', quantity: 3, min_stock: 0.8, purchase_price: 2100, supplier: 3, sku: 'DEMO-MAPLE' },
  { name: 'Dark Chocolate', category: 'Dry Goods', unit: 'kg', quantity: 5, min_stock: 1.2, purchase_price: 2400, supplier: 3, sku: 'DEMO-CHOC' },
  { name: 'Hazelnuts', category: 'Dry Goods', unit: 'kg', quantity: 3, min_stock: 0.8, purchase_price: 2800, supplier: 3, sku: 'DEMO-HAZEL' },
  { name: 'Lettuce', category: 'Produce', unit: 'kg', quantity: 6, min_stock: 1.5, purchase_price: 220, supplier: 0, sku: 'DEMO-LETTUCE' },
  { name: 'Pickles', category: 'Sauces & Oils', unit: 'kg', quantity: 3, min_stock: 0.8, purchase_price: 450, supplier: 3, sku: 'DEMO-PICKLE' },
];

function L(...parts) {
  return parts;
}

function recipeTemplate(item) {
  const cat = String(item.category_name || '');
  const name = String(item.name || '');
  const n = name.toLowerCase();

  // Soft drinks / bottled
  if (/soft drink|still water|red bull|lemonade|ice tea/i.test(n) || /Lemonade, Ice Tea/i.test(cat)) {
    if (/water/i.test(n)) return { prep: 1, cook: 0, lines: L(['Bottled Water', 1, 'pcs']), instructions: 'Chill and serve.' };
    if (/red bull|energy/i.test(n)) return { prep: 1, cook: 0, lines: L(['Energy Drink Cans', 1, 'pcs']), instructions: 'Chill and serve cold.' };
    if (/soft drink|cola|sprite|fanta/i.test(n)) return { prep: 1, cook: 0, lines: L(['Soft Drink Cans', 1, 'pcs'], ['Ice Cubes', 0.05, 'kg']), instructions: 'Serve chilled with ice if requested.' };
    return { prep: 3, cook: 0, lines: L(['Lemons', 0.08, 'kg'], ['Sugar', 0.02, 'kg'], ['Ice Cubes', 0.12, 'kg']), instructions: 'Mix lemonade/iced tea base, chill, serve over ice.' };
  }

  // Coffee hot / iced / estate / flavoured
  if (/Coffee|Espresso|Latte|Cappuccino|Americano|Mocca|Frappe|Aeropress|French Press|Hario|Cortado|Affogato|Macchiato/i.test(cat + ' ' + name)) {
    const beans = /single estate|micro-roasted/i.test(cat + ' ' + name) ? 'Single Estate Coffee Beans' : 'Coffee Beans';
    if (/affogato/i.test(n)) {
      return { prep: 3, cook: 1, lines: L([beans, 0.018, 'kg'], ['Vanilla Ice Cream', 0.09, 'liter']), instructions: 'Pull espresso and pour over a scoop of vanilla ice cream.' };
    }
    if (/frappe|thickshake|cakeshake/i.test(n) || /Frappe|Cakeshake/i.test(cat)) {
      return {
        prep: 4,
        cook: 0,
        lines: L([beans, 0.016, 'kg'], ['Fresh Milk', 0.12, 'liter'], ['Vanilla Ice Cream', 0.08, 'liter'], ['Ice Cubes', 0.1, 'kg'], ['Chocolate Sauce', 0.02, 'liter']),
        instructions: 'Blend espresso/coffee base with milk, ice cream and ice until thick. Finish with sauce drizzle.',
      };
    }
    if (/iced|on the rocks|frapp/i.test(n) || /Iced Coffees/i.test(cat)) {
      return {
        prep: 3,
        cook: 1,
        lines: L([beans, 0.018, 'kg'], ['Fresh Milk', 0.16, 'liter'], ['Ice Cubes', 0.12, 'kg'], ['Flavour Syrup', 0.015, 'liter']),
        instructions: 'Brew espresso, cool over ice, add milk and optional flavour syrup.',
      };
    }
    if (/french press|hario|aeropress|americano|espresso/i.test(n) && !/latte|cappuccino|macchiato|mocca/i.test(n)) {
      return {
        prep: 2,
        cook: 3,
        lines: L([beans, 0.02, 'kg']),
        instructions: 'Grind fresh and brew using the listed method. Serve immediately.',
      };
    }
    return {
      prep: 2,
      cook: 3,
      lines: L([beans, 0.018, 'kg'], ['Fresh Milk', 0.18, 'liter'], ['Flavour Syrup', 0.012, 'liter']),
      instructions: 'Pull espresso, steam milk to texture, combine. Add flavour syrup for signature drinks.',
    };
  }

  // Tea / hot chocolate
  if (/Tea|Hot Chocolate|Chocolate/i.test(cat) || /tea|hot chocolate|kahwa/i.test(n)) {
    if (/chocolate/i.test(n)) {
      return { prep: 2, cook: 4, lines: L(['Cocoa Powder', 0.025, 'kg'], ['Fresh Milk', 0.22, 'liter'], ['Sugar', 0.015, 'kg'], ['Dark Chocolate', 0.015, 'kg']), instructions: 'Whisk cocoa and chocolate into steamed milk. Sweeten to taste.' };
    }
    return { prep: 2, cook: 4, lines: L(['Tea Leaves', 0.004, 'kg'], ['Fresh Milk', 0.12, 'liter'], ['Sugar', 0.01, 'kg']), instructions: 'Steep tea, optionally steam with milk, sweeten and serve.' };
  }

  // Smoothies / juices / granita
  if (/Smoothie|Juice|Granita/i.test(cat) || /smoothie|juice|granita/i.test(n)) {
    return {
      prep: 5,
      cook: 0,
      lines: L(['Fresh Fruit Mix', 0.18, 'kg'], ['Fresh Milk', 0.1, 'liter'], ['Greek Yogurt', 0.04, 'kg'], ['Ice Cubes', 0.1, 'kg'], ['Sugar', 0.01, 'kg']),
      instructions: 'Blend fruit with yogurt/milk and ice. Adjust sweetness. Serve immediately.',
    };
  }

  // Burgers
  if (/Burgers/i.test(cat) || /burger/i.test(n)) {
    const protein = /beef/i.test(n) ? ['Beef Patty Mix', 0.15, 'kg'] : ['Chicken Breast', 0.14, 'kg'];
    return {
      prep: 8,
      cook: 10,
      lines: L(protein, ['Burger Buns', 1, 'pcs'], ['Cheddar Cheese', 0.03, 'kg'], ['Lettuce', 0.03, 'kg'], ['Tomatoes', 0.04, 'kg'], ['Mayonnaise', 0.02, 'kg'], ['BBQ Sauce', 0.015, 'liter'], ['Potatoes', 0.18, 'kg']),
      instructions: 'Cook patty/chicken, toast bun, assemble with cheese, greens and sauces. Serve with fries.',
    };
  }

  // Panini
  if (/Panini/i.test(cat) || /panini/i.test(n)) {
    return {
      prep: 7,
      cook: 6,
      lines: L(['Ciabatta Bread', 1, 'pcs'], ['Chicken Breast', 0.1, 'kg'], ['Mozzarella Cheese', 0.04, 'kg'], ['Cheddar Cheese', 0.02, 'kg'], ['Pesto Sauce', 0.015, 'kg'], ['Tomatoes', 0.03, 'kg'], ['Olive Oil', 0.01, 'liter']),
      instructions: 'Layer fillings on ciabatta, press until cheese melts and bread is crisp. Serve with wedges/fries.',
    };
  }

  // Omelettes / eggs / brunch
  if (/Omelette|Eggs|Brunch|French Toast|Breakfast/i.test(cat + ' ' + name) || /omelette|egg|brunch|french toast/i.test(n)) {
    if (/french toast/i.test(n)) {
      return {
        prep: 6,
        cook: 6,
        lines: L(['Sliced Toast Bread', 2, 'pcs'], ['Eggs', 2, 'pcs'], ['Fresh Milk', 0.06, 'liter'], ['Butter', 0.02, 'kg'], ['Maple Syrup', 0.03, 'liter'], ['Sugar', 0.01, 'kg']),
        instructions: 'Dip bread in egg-milk batter, pan-fry in butter, finish with maple syrup.',
      };
    }
    if (/brunch/i.test(n)) {
      return {
        prep: 12,
        cook: 15,
        lines: L(
          ['Eggs', 2, 'pcs'],
          ['Chicken Breast', 0.08, 'kg'],
          ['Mozzarella Cheese', 0.04, 'kg'],
          ['Potatoes', 0.15, 'kg'],
          ['Greek Yogurt', 0.06, 'kg'],
          ['Fresh Fruit Mix', 0.06, 'kg'],
          ['Sliced Toast Bread', 1, 'pcs'],
          ['Butter', 0.015, 'kg']
        ),
        instructions: 'Assemble brunch platter components: eggs, chicken mousse/strips, wedges, yogurt and pancakes/scone elements.',
      };
    }
    return {
      prep: 5,
      cook: 6,
      lines: L(
        ['Eggs', 3, 'pcs'],
        ['Butter', 0.015, 'kg'],
        ['Mozzarella Cheese', 0.04, 'kg'],
        ['Tomatoes', 0.04, 'kg'],
        ['Mushrooms', 0.04, 'kg'],
        ['Spinach', 0.03, 'kg'],
        ['Chicken Breast', /chicken/i.test(n) ? 0.07 : 0.02, 'kg'],
        ['Sliced Toast Bread', 1, 'pcs']
      ),
      instructions: 'Whisk eggs, cook omelette/eggs with selected fillings, fold and serve with toast.',
    };
  }

  // Waffles / pancakes / crepes
  if (/Waffle|Pancake|Crêpe|Crepe|Fruit/i.test(cat) || /waffle|pancake|crepe|crêpe/i.test(n)) {
    return {
      prep: 8,
      cook: 8,
      lines: L(
        ['All-Purpose Flour', 0.08, 'kg'],
        ['Eggs', 1, 'pcs'],
        ['Fresh Milk', 0.12, 'liter'],
        ['Butter', 0.025, 'kg'],
        ['Sugar', 0.02, 'kg'],
        ['Maple Syrup', 0.03, 'liter'],
        ['Fresh Fruit Mix', 0.08, 'kg'],
        ['Vanilla Ice Cream', /ice cream/i.test(n) ? 0.08 : 0.02, 'liter']
      ),
      instructions: 'Prepare batter, cook waffle/pancake/crêpe, top with fruit, syrup and optional ice cream.',
    };
  }

  // Salads
  if (/Salad/i.test(cat) || /salad/i.test(n)) {
    return {
      prep: 10,
      cook: 0,
      lines: L(
        ['Mixed Salad Greens', 0.12, 'kg'],
        ['Tomatoes', 0.06, 'kg'],
        ['Chicken Breast', /chicken|caesar/i.test(n) ? 0.1 : 0.03, 'kg'],
        ['Avocado', /avocado/i.test(n) ? 1 : 0.3, 'pcs'],
        ['Olive Oil', 0.02, 'liter'],
        ['Lemons', 0.04, 'kg'],
        ['Mozzarella Cheese', 0.03, 'kg']
      ),
      instructions: 'Wash and plate greens, add toppings, dress with vinaigrette/olive oil and lemon.',
    };
  }

  // Soups & snacks / fries
  if (/Soup|Snack|Fries|Wedges/i.test(cat + ' ' + name) || /soup|fries|wedges|nacho/i.test(n)) {
    if (/fries|wedges|potato/i.test(n)) {
      return { prep: 5, cook: 8, lines: L(['Potatoes', 0.25, 'kg'], ['Olive Oil', 0.02, 'liter']), instructions: 'Cut potatoes, fry/bake until crisp, season and serve.' };
    }
    return {
      prep: 10,
      cook: 20,
      lines: L(['Chicken Breast', 0.08, 'kg'], ['Onions', 0.05, 'kg'], ['Tomatoes', 0.08, 'kg'], ['Olive Oil', 0.015, 'liter'], ['Butter', 0.01, 'kg']),
      instructions: 'Simmer soup base with aromatics; finish and serve hot.',
    };
  }

  // Comfort / pasta / sandwich
  if (/Comfort|Pasta|Sandwich|Fish|Grill/i.test(cat + ' ' + name) || /pasta|sandwich|club|fish|grilled/i.test(n)) {
    if (/club sandwich|sandwich/i.test(n)) {
      return {
        prep: 8,
        cook: 8,
        lines: L(
          ['Sliced Toast Bread', 3, 'pcs'],
          ['Chicken Breast', 0.1, 'kg'],
          ['Turkey Bacon', 0.04, 'kg'],
          ['Lettuce', 0.03, 'kg'],
          ['Tomatoes', 0.04, 'kg'],
          ['Mayonnaise', 0.025, 'kg'],
          ['Cheddar Cheese', 0.02, 'kg']
        ),
        instructions: 'Grill chicken and bacon, assemble club layers, cut and serve.',
      };
    }
    if (/pasta|arrabiata|alfredo|penne/i.test(n)) {
      return {
        prep: 8,
        cook: 12,
        lines: L(['Pasta', 0.12, 'kg'], ['Tomato Sauce', 0.12, 'liter'], ['Olive Oil', 0.015, 'liter'], ['Chicken Breast', 0.08, 'kg'], ['Mozzarella Cheese', 0.03, 'kg']),
        instructions: 'Cook pasta al dente, toss with sauce and protein, finish with cheese.',
      };
    }
    if (/fish/i.test(n)) {
      return {
        prep: 8,
        cook: 12,
        lines: L(['Fish Fillet', 0.18, 'kg'], ['Olive Oil', 0.015, 'liter'], ['Lemons', 0.05, 'kg'], ['Potatoes', 0.15, 'kg'], ['Butter', 0.015, 'kg']),
        instructions: 'Season and grill/pan-sear fish, finish with lemon butter, serve with sides.',
      };
    }
    return {
      prep: 10,
      cook: 15,
      lines: L(['Chicken Breast', 0.16, 'kg'], ['Olive Oil', 0.015, 'liter'], ['Potatoes', 0.15, 'kg'], ['Mixed Salad Greens', 0.05, 'kg'], ['Butter', 0.01, 'kg']),
      instructions: 'Cook main protein, prepare sides, plate with sauce and garnish.',
    };
  }

  // Cakes / desserts / patisserie
  if (/Cake|Bake|Patisserie|Dessert|Brownie|Macaron|Cookie|Muffin|Cheesecake|Tiramisu|Velvet/i.test(cat + ' ' + name)) {
    return {
      prep: 15,
      cook: 35,
      lines: L(
        ['All-Purpose Flour', 0.06, 'kg'],
        ['Sugar', 0.05, 'kg'],
        ['Butter', 0.04, 'kg'],
        ['Eggs', 1, 'pcs'],
        ['Dark Chocolate', 0.04, 'kg'],
        ['Cream Cheese', 0.05, 'kg'],
        ['Hazelnuts', 0.015, 'kg'],
        ['Vanilla Ice Cream', /ice cream|melt|brownie/i.test(n) ? 0.08 : 0.02, 'liter']
      ),
      instructions: 'Use estimated bake recipe for costing. Portion plated dessert; add ice cream/toppings where listed on menu.',
    };
  }

  // Pizza-like / dough leftovers
  if (/pizza/i.test(n)) {
    return {
      prep: 10,
      cook: 12,
      lines: L(['Pizza Dough Balls', 1, 'pcs'], ['Tomato Sauce', 0.08, 'liter'], ['Mozzarella Cheese', 0.1, 'kg'], ['Olive Oil', 0.01, 'liter'], ['Mushrooms', 0.04, 'kg']),
      instructions: 'Stretch dough, sauce, cheese and toppings; bake until golden.',
    };
  }

  // Default generic cafe plate
  return {
    prep: 8,
    cook: 8,
    lines: L(['Chicken Breast', 0.08, 'kg'], ['Fresh Milk', 0.05, 'liter'], ['Butter', 0.01, 'kg'], ['Mixed Salad Greens', 0.04, 'kg']),
    instructions: 'Estimated demo recipe for costing only. Replace with verified kitchen recipe before activating.',
  };
}

async function upsertSupplier(client, spec) {
  const existing = await client.query(
    `SELECT * FROM suppliers WHERE LOWER(TRIM(name)) = LOWER(TRIM($1)) LIMIT 1`,
    [spec.name]
  );
  if (existing.rows[0]) {
    await client.query(
      `UPDATE suppliers
       SET contact_name=$2, phone=$3, email=$4, payment_terms=$5, address=$6,
           notes=$7, is_active=TRUE, updated_at=NOW()
       WHERE id=$1`,
      [
        existing.rows[0].id,
        spec.contact_name,
        spec.phone,
        spec.email,
        spec.payment_terms,
        spec.address,
        DEMO_NOTE,
      ]
    );
    return existing.rows[0].id;
  }
  const inserted = await client.query(
    `INSERT INTO suppliers (
       name, contact_name, phone, email, payment_terms, address, notes, is_active
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)
     RETURNING id`,
    [
      spec.name,
      spec.contact_name,
      spec.phone,
      spec.email,
      spec.payment_terms,
      spec.address,
      DEMO_NOTE,
    ]
  );
  return inserted.rows[0].id;
}

async function upsertDemoIngredient(client, spec, supplierId) {
  const existing = await client.query(
    `SELECT * FROM ingredients WHERE LOWER(TRIM(name)) = LOWER(TRIM($1)) LIMIT 1`,
    [spec.name]
  );

  if (existing.rows[0]) {
    // Never overwrite verified inventory records.
    if (existing.rows[0].is_estimated === false) {
      return { id: existing.rows[0].id, created: false, skippedVerified: true };
    }
    await client.query(
      `UPDATE ingredients
       SET category=$2, sku=COALESCE(NULLIF(sku,''), $3), unit=$4,
           quantity=$5::numeric, min_stock=$6::numeric, purchase_price=$7::numeric,
           supplier_id=$8, notes=$9, is_active=TRUE, is_estimated=TRUE,
           price_unverified=TRUE, updated_at=NOW()
       WHERE id=$1 AND is_estimated = TRUE`,
      [
        existing.rows[0].id,
        spec.category,
        spec.sku,
        spec.unit,
        spec.quantity,
        spec.min_stock,
        spec.purchase_price,
        supplierId,
        DEMO_NOTE,
      ]
    );
    return { id: existing.rows[0].id, created: false, skippedVerified: false };
  }

  const inserted = await client.query(
    `INSERT INTO ingredients (
       name, category, sku, unit, quantity, min_stock, purchase_price,
       supplier_id, notes, is_active, is_estimated, price_unverified
     ) VALUES ($1,$2,$3,$4,$5::numeric,$6::numeric,$7::numeric,$8,$9,TRUE,TRUE,TRUE)
     RETURNING id`,
    [
      spec.name,
      spec.category,
      spec.sku,
      spec.unit,
      spec.quantity,
      spec.min_stock,
      spec.purchase_price,
      supplierId,
      DEMO_NOTE,
    ]
  );
  return { id: inserted.rows[0].id, created: true, skippedVerified: false };
}

async function upsertDemoRecipe(client, item, ingredientIds) {
  const existing = await client.query(
    `SELECT id, is_estimated, is_active FROM recipes WHERE menu_item_id = $1 LIMIT 1`,
    [item.id]
  );

  if (existing.rows[0] && existing.rows[0].is_estimated === false) {
    return { status: 'skipped_verified', recipeId: existing.rows[0].id };
  }

  const tpl = recipeTemplate(item);
  const lines = tpl.lines
    .map(([ingName, qty, unit]) => {
      const id = ingredientIds.get(ingName.toLowerCase());
      if (!id || !(Number(qty) > 0)) return null;
      return { ingredient_id: id, quantity: qty, unit };
    })
    .filter(Boolean);

  if (!lines.length) {
    return { status: 'skipped_no_ingredients' };
  }

  let recipeId = existing.rows[0]?.id || null;
  if (recipeId) {
    await client.query(
      `UPDATE recipes
       SET name=$1, category_id=$2, image_url=$3, is_active=FALSE, is_estimated=TRUE,
           servings=1, prep_time_minutes=$4, cook_time_minutes=$5,
           selling_price=$6::numeric, instructions=$7, notes=$8, updated_at=NOW()
       WHERE id=$9 AND is_estimated = TRUE`,
      [
        item.name,
        item.category_id,
        item.image_url,
        tpl.prep,
        tpl.cook,
        item.price,
        tpl.instructions,
        DEMO_NOTE,
        recipeId,
      ]
    );
    await client.query(`DELETE FROM recipe_ingredients WHERE recipe_id = $1`, [recipeId]);
  } else {
    const inserted = await client.query(
      `INSERT INTO recipes (
         name, menu_item_id, category_id, image_url, is_active, is_estimated,
         servings, prep_time_minutes, cook_time_minutes, selling_price, instructions, notes
       ) VALUES ($1,$2,$3,$4,FALSE,TRUE,1,$5,$6,$7::numeric,$8,$9)
       RETURNING id`,
      [
        item.name,
        item.id,
        item.category_id,
        item.image_url,
        tpl.prep,
        tpl.cook,
        item.price,
        tpl.instructions,
        DEMO_NOTE,
      ]
    );
    recipeId = inserted.rows[0].id;
  }

  for (const line of lines) {
    await client.query(
      `INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity, unit)
       VALUES ($1,$2,$3::numeric,$4)
       ON CONFLICT (recipe_id, ingredient_id) DO UPDATE
       SET quantity = EXCLUDED.quantity, unit = EXCLUDED.unit`,
      [recipeId, line.ingredient_id, line.quantity, line.unit]
    );
  }

  return {
    status: existing.rows[0] ? 'updated' : 'created',
    recipeId,
    ingredientCount: lines.length,
  };
}

async function main() {
  const client = await pool.connect();
  const summary = {
    suppliers: 0,
    ingredientsCreated: 0,
    ingredientsUpdated: 0,
    ingredientsSkippedVerified: 0,
    recipesCreated: 0,
    recipesUpdated: 0,
    recipesSkippedVerified: 0,
    recipesSkippedOther: 0,
  };

  try {
    await client.query('BEGIN');

    const supplierIds = [];
    for (const s of SUPPLIERS) {
      const id = await upsertSupplier(client, s);
      supplierIds.push(id);
      summary.suppliers += 1;
    }

    const ingredientIds = new Map();
    for (const ing of INGREDIENTS) {
      const supplierId = supplierIds[ing.supplier] || null;
      const result = await upsertDemoIngredient(client, ing, supplierId);
      ingredientIds.set(ing.name.toLowerCase(), result.id);
      if (result.skippedVerified) summary.ingredientsSkippedVerified += 1;
      else if (result.created) summary.ingredientsCreated += 1;
      else summary.ingredientsUpdated += 1;

      if (supplierId) {
        await client.query(
          `INSERT INTO supplier_ingredients (supplier_id, ingredient_id)
           VALUES ($1,$2)
           ON CONFLICT DO NOTHING`,
          [supplierId, result.id]
        );
      }
    }

    const menu = await client.query(
      `SELECT m.id, m.name, m.category_id, m.image_url, m.price, m.is_active,
              c.name AS category_name
       FROM menu_items m
       JOIN categories c ON c.id = m.category_id
       WHERE m.is_active = TRUE
       ORDER BY c.sort_order ASC, m.name ASC`
    );

    for (const item of menu.rows) {
      const result = await upsertDemoRecipe(client, item, ingredientIds);
      if (result.status === 'created') summary.recipesCreated += 1;
      else if (result.status === 'updated') summary.recipesUpdated += 1;
      else if (result.status === 'skipped_verified') summary.recipesSkippedVerified += 1;
      else summary.recipesSkippedOther += 1;
    }

    await client.query('COMMIT');
    console.log('Demo inventory & recipes seed complete:');
    console.log(JSON.stringify(summary, null, 2));
    console.log(`Menu items processed: ${menu.rows.length}`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seed failed:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
