const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Heuristic estimated recipes for menu items that do not yet have a recipe.
 * Never overwrites verified (is_estimated=false) recipes or ingredients.
 */
const ESTIMATED_MAP = [
  {
    match: /(espresso|americano|latte|cappuccino|mocha|macchiato|coffee|brew|flat white)/i,
    ingredients: [
      { key: 'Coffee Beans', unit: 'g', qty: 18, purchase_price: 8 },
      { key: 'Milk', unit: 'ml', qty: 150, purchase_price: 0.25 },
    ],
  },
  {
    match: /(tea|chai|green tea|kahwa)/i,
    ingredients: [
      { key: 'Tea Leaves', unit: 'g', qty: 3, purchase_price: 5 },
      { key: 'Milk', unit: 'ml', qty: 120, purchase_price: 0.25 },
      { key: 'Sugar', unit: 'g', qty: 10, purchase_price: 0.2 },
    ],
  },
  {
    match: /(smoothie|juice|shake|frappe|cooler)/i,
    ingredients: [
      { key: 'Fruit Base', unit: 'g', qty: 80, purchase_price: 1.5 },
      { key: 'Milk', unit: 'ml', qty: 100, purchase_price: 0.25 },
      { key: 'Ice', unit: 'g', qty: 50, purchase_price: 0.05 },
    ],
  },
  {
    match: /(cake|pastry|cookie|brownie|muffin|dessert|sweet)/i,
    ingredients: [
      { key: 'Flour', unit: 'g', qty: 40, purchase_price: 0.15 },
      { key: 'Sugar', unit: 'g', qty: 25, purchase_price: 0.2 },
      { key: 'Butter', unit: 'g', qty: 15, purchase_price: 1.2 },
    ],
  },
  {
    match: /(sandwich|burger|wrap|toast|panini)/i,
    ingredients: [
      { key: 'Bread', unit: 'pcs', qty: 1, purchase_price: 40 },
      { key: 'Cheese', unit: 'g', qty: 30, purchase_price: 2 },
      { key: 'Protein Filling', unit: 'g', qty: 60, purchase_price: 3 },
    ],
  },
];

const DEFAULT_INGREDIENTS = [
  { key: 'Base Ingredient', unit: 'pcs', qty: 1, purchase_price: 50 },
];

function estimateForMenuItem(name) {
  for (const rule of ESTIMATED_MAP) {
    if (rule.match.test(name)) return rule.ingredients;
  }
  return DEFAULT_INGREDIENTS.map((ing) => ({
    ...ing,
    key: `${ing.key} — ${name}`.slice(0, 160),
  }));
}

async function findOrCreateEstimatedIngredient(client, spec) {
  const existing = await client.query(
    `SELECT * FROM ingredients WHERE LOWER(TRIM(name)) = LOWER(TRIM($1)) LIMIT 1`,
    [spec.key]
  );
  if (existing.rows[0]) {
    // Never overwrite verified ingredients
    if (existing.rows[0].is_estimated === false) {
      return existing.rows[0];
    }
    return existing.rows[0];
  }

  const inserted = await client.query(
    `INSERT INTO ingredients (
       name, category, unit, quantity, min_stock, purchase_price,
       is_active, is_estimated, price_unverified, notes
     ) VALUES ($1,'Estimated',$2,0,0,$3::numeric,TRUE,TRUE,TRUE,$4)
     RETURNING *`,
    [
      spec.key,
      spec.unit,
      spec.purchase_price,
      'Auto-created estimated ingredient for recipe build',
    ]
  );
  return inserted.rows[0];
}

const buildRecipesFromMenu = asyncHandler(async (req, res) => {
  const forceEstimatedOnly = req.body?.only_missing !== false;

  const menuItems = await pool.query(
    `SELECT m.id, m.name, m.category_id, m.image_url, m.price, c.name AS category_name
     FROM menu_items m
     JOIN categories c ON c.id = m.category_id
     WHERE m.is_active = TRUE
     ORDER BY c.sort_order ASC, m.name ASC`
  );

  const client = await pool.connect();
  const created = [];
  const skipped = [];
  const errors = [];

  try {
    await client.query('BEGIN');

    for (const item of menuItems.rows) {
      const existingRecipe = await client.query(
        `SELECT id, is_estimated FROM recipes WHERE menu_item_id = $1`,
        [item.id]
      );

      if (existingRecipe.rows[0]) {
        if (existingRecipe.rows[0].is_estimated === false) {
          skipped.push({
            menu_item_id: item.id,
            name: item.name,
            reason: 'verified_recipe_exists',
          });
          continue;
        }
        if (forceEstimatedOnly) {
          skipped.push({
            menu_item_id: item.id,
            name: item.name,
            reason: 'estimated_recipe_exists',
          });
          continue;
        }
      }

      try {
        const specs = estimateForMenuItem(item.name);
        const lines = [];
        for (const spec of specs) {
          const ing = await findOrCreateEstimatedIngredient(client, spec);
          lines.push({
            ingredient_id: ing.id,
            quantity: spec.qty,
            unit: spec.unit,
          });
        }

        let recipeId = existingRecipe.rows[0]?.id;
        if (recipeId) {
          await client.query(
            `UPDATE recipes
             SET name=$1, category_id=$2, image_url=$3, is_active=FALSE, is_estimated=TRUE,
                 selling_price=$4, notes=$5, updated_at=NOW()
             WHERE id=$6 AND is_estimated = TRUE`,
            [
              item.name,
              item.category_id,
              item.image_url,
              item.price,
              'Demo / Estimated Data — inactive until verified. Does not deduct POS stock.',
              recipeId,
            ]
          );
          await client.query(`DELETE FROM recipe_ingredients WHERE recipe_id = $1`, [recipeId]);
        } else {
          const inserted = await client.query(
            `INSERT INTO recipes (
               name, menu_item_id, category_id, image_url, is_active, is_estimated,
               servings, selling_price, notes
             ) VALUES ($1,$2,$3,$4,FALSE,TRUE,1,$5,$6)
             RETURNING id`,
            [
              item.name,
              item.id,
              item.category_id,
              item.image_url,
              item.price,
              'Demo / Estimated Data — inactive until verified. Does not deduct POS stock.',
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

        created.push({
          menu_item_id: item.id,
          name: item.name,
          recipe_id: recipeId,
          ingredient_count: lines.length,
        });
      } catch (err) {
        errors.push({ menu_item_id: item.id, name: item.name, error: err.message });
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  res.json({
    success: true,
    data: {
      created_count: created.length,
      skipped_count: skipped.length,
      error_count: errors.length,
      created,
      skipped,
      errors,
    },
    message: `Built ${created.length} estimated recipe(s)`,
  });
});

module.exports = { buildRecipesFromMenu };
