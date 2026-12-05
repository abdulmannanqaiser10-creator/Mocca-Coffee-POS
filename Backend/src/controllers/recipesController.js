const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');
const { convertQuantity, compatible } = require('../utils/units');
const { roundMoney } = require('../utils/money');

const UNITS = new Set(['kg', 'g', 'liter', 'ml', 'pcs']);

async function menuSellingPrice(menuItemId, client = pool) {
  const sizes = await client.query(
    `SELECT MIN(price)::float AS min_price
     FROM menu_item_sizes
     WHERE menu_item_id = $1 AND is_active = TRUE`,
    [menuItemId]
  );
  if (sizes.rows[0]?.min_price != null) return Number(sizes.rows[0].min_price);
  const menu = await client.query(`SELECT price FROM menu_items WHERE id = $1`, [menuItemId]);
  return Number(menu.rows[0]?.price || 0);
}

function computeMargin(selling, totalCost) {
  const sell = Number(selling || 0);
  const cost = Number(totalCost || 0);
  const profit = roundMoney(sell - cost);
  const margin_percent = sell > 0 ? Number(((profit / sell) * 100).toFixed(2)) : 0;
  return { profit, margin_percent, selling_price: sell, total_cost: roundMoney(cost) };
}

async function loadRecipeIngredients(recipeId, client = pool) {
  const result = await client.query(
    `SELECT ri.*, i.name AS ingredient_name, i.unit AS storage_unit,
            i.purchase_price, i.quantity AS stock_qty, i.is_estimated AS ingredient_estimated
     FROM recipe_ingredients ri
     JOIN ingredients i ON i.id = ri.ingredient_id
     WHERE ri.recipe_id = $1
     ORDER BY i.name ASC`,
    [recipeId]
  );

  let totalCost = 0;
  const ingredients = result.rows.map((row) => {
    let qtyStorage = 0;
    let lineCost = 0;
    let unit_ok = true;
    try {
      qtyStorage = convertQuantity(row.quantity, row.unit, row.storage_unit);
      lineCost = qtyStorage * Number(row.purchase_price || 0);
      totalCost += lineCost;
    } catch {
      unit_ok = false;
    }
    return {
      ...row,
      quantity: Number(row.quantity),
      purchase_price: Number(row.purchase_price || 0),
      qty_in_storage: qtyStorage,
      line_cost: roundMoney(lineCost),
      unit_compatible: unit_ok,
    };
  });

  return { ingredients, totalCost: roundMoney(totalCost) };
}

async function attachCosting(recipe, client = pool) {
  const { ingredients, totalCost } = await loadRecipeIngredients(recipe.id, client);
  const menuSell = await menuSellingPrice(recipe.menu_item_id, client);
  const selling =
    recipe.selling_price != null && recipe.selling_price !== ''
      ? Number(recipe.selling_price)
      : menuSell;
  const margin = computeMargin(selling, totalCost);
  return {
    ...recipe,
    ingredients,
    costing: {
      ...margin,
      menu_selling_price: menuSell,
      recipe_selling_price:
        recipe.selling_price != null ? Number(recipe.selling_price) : null,
      ingredient_count: ingredients.length,
    },
  };
}

function normalizeIngredients(list) {
  if (!Array.isArray(list) || !list.length) {
    throw new AppError('At least one ingredient with quantity > 0 is required');
  }
  const seen = new Set();
  const out = [];
  for (const row of list) {
    const ingredientId = row.ingredient_id || row.ingredientId;
    if (!ingredientId) throw new AppError('ingredient_id is required on each line');
    if (seen.has(ingredientId)) {
      throw new AppError('Duplicate ingredients are not allowed in a recipe');
    }
    seen.add(ingredientId);
    const quantity = Number(row.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new AppError('Each ingredient quantity must be greater than 0');
    }
    const unit = String(row.unit || 'pcs').toLowerCase();
    if (!UNITS.has(unit)) throw new AppError(`Invalid unit: ${unit}`);
    out.push({ ingredient_id: ingredientId, quantity, unit });
  }
  return out;
}

async function validateIngredientUnits(client, lines) {
  for (const line of lines) {
    const ing = await client.query(`SELECT id, name, unit FROM ingredients WHERE id = $1`, [
      line.ingredient_id,
    ]);
    if (!ing.rows[0]) throw new AppError(`Ingredient not found: ${line.ingredient_id}`, 404);
    if (!compatible(line.unit, ing.rows[0].unit)) {
      throw new AppError(
        `Unit ${line.unit} is incompatible with ${ing.rows[0].name} storage unit ${ing.rows[0].unit}`
      );
    }
  }
}

async function replaceIngredients(client, recipeId, lines) {
  await client.query(`DELETE FROM recipe_ingredients WHERE recipe_id = $1`, [recipeId]);
  for (const line of lines) {
    await client.query(
      `INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity, unit)
       VALUES ($1,$2,$3::numeric,$4)`,
      [recipeId, line.ingredient_id, line.quantity, line.unit]
    );
  }
}

const list = asyncHandler(async (req, res) => {
  const search = (req.query.search || '').trim();
  const status = (req.query.status || '').trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 6));
  const offset = (page - 1) * limit;

  const params = [];
  const clauses = [];

  if (search) {
    params.push(`%${search}%`);
    clauses.push(
      `(r.name ILIKE $${params.length} OR m.name ILIKE $${params.length} OR COALESCE(c.name,'') ILIKE $${params.length})`
    );
  }
  if (status === 'active') clauses.push('r.is_active = TRUE');
  else if (status === 'inactive') clauses.push('r.is_active = FALSE');
  else if (status === 'estimated') clauses.push('r.is_estimated = TRUE');
  else if (status === 'verified') clauses.push('r.is_estimated = FALSE');

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM recipes r
     JOIN menu_items m ON m.id = r.menu_item_id
     LEFT JOIN categories c ON c.id = COALESCE(r.category_id, m.category_id)
     ${where}`,
    params
  );

  params.push(limit, offset);
  const result = await pool.query(
    `SELECT r.*, m.name AS menu_item_name, m.price AS menu_price, m.image_url AS menu_image_url,
            c.name AS category_name
     FROM recipes r
     JOIN menu_items m ON m.id = r.menu_item_id
     LEFT JOIN categories c ON c.id = COALESCE(r.category_id, m.category_id)
     ${where}
     ORDER BY r.updated_at DESC, r.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const data = [];
  for (const row of result.rows) {
    data.push(await attachCosting(row));
  }

  const total = countResult.rows[0].total;
  res.json({
    success: true,
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

const summary = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT
       COUNT(*)::int AS total_recipes,
       COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_recipes,
       COUNT(*) FILTER (WHERE is_estimated = TRUE)::int AS estimated_recipes,
       COUNT(*) FILTER (WHERE is_estimated = FALSE)::int AS verified_recipes
     FROM recipes`
  );

  const menuCoverage = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE m.is_active = TRUE)::int AS active_menu_items,
       COUNT(*) FILTER (WHERE m.is_active = TRUE AND r.id IS NOT NULL)::int AS with_recipe,
       COUNT(*) FILTER (WHERE m.is_active = TRUE AND r.id IS NULL)::int AS without_recipe
     FROM menu_items m
     LEFT JOIN recipes r ON r.menu_item_id = m.id`
  );

  res.json({
    success: true,
    data: {
      ...result.rows[0],
      ...menuCoverage.rows[0],
    },
  });
});

const availableMenuItems = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT m.id, m.name, m.sku, m.price, m.image_url, c.id AS category_id, c.name AS category_name
     FROM menu_items m
     JOIN categories c ON c.id = m.category_id
     LEFT JOIN recipes r ON r.menu_item_id = m.id
     WHERE r.id IS NULL AND m.is_active = TRUE
     ORDER BY c.sort_order ASC, m.name ASC`
  );
  res.json({ success: true, data: result.rows });
});

const getOne = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT r.*, m.name AS menu_item_name, m.price AS menu_price, m.image_url AS menu_image_url,
            c.name AS category_name
     FROM recipes r
     JOIN menu_items m ON m.id = r.menu_item_id
     LEFT JOIN categories c ON c.id = COALESCE(r.category_id, m.category_id)
     WHERE r.id = $1`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Recipe not found', 404);
  res.json({ success: true, data: await attachCosting(result.rows[0]) });
});

const create = asyncHandler(async (req, res) => {
  const {
    name,
    menu_item_id,
    category_id = null,
    image_url = null,
    is_active = true,
    is_estimated = false,
    servings = 1,
    prep_time_minutes = 0,
    cook_time_minutes = 0,
    selling_price = null,
    instructions = null,
    notes = null,
    ingredients,
  } = req.body;

  if (!menu_item_id) throw new AppError('menu_item_id is required');
  const lines = normalizeIngredients(ingredients || []);

  const menu = await pool.query(`SELECT id, name, category_id, image_url FROM menu_items WHERE id = $1`, [
    menu_item_id,
  ]);
  if (!menu.rows[0]) throw new AppError('Menu item not found', 404);

  const existing = await pool.query(`SELECT id FROM recipes WHERE menu_item_id = $1`, [menu_item_id]);
  if (existing.rows[0]) {
    throw new AppError('A recipe already exists for this menu item');
  }

  const recipeName = (name && String(name).trim()) || menu.rows[0].name;
  const sell =
    selling_price === undefined || selling_price === null || selling_price === ''
      ? null
      : Number(selling_price);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await validateIngredientUnits(client, lines);
    const inserted = await client.query(
      `INSERT INTO recipes (
         name, menu_item_id, category_id, image_url, is_active, is_estimated,
         servings, prep_time_minutes, cook_time_minutes, selling_price, instructions, notes
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING *`,
      [
        recipeName,
        menu_item_id,
        category_id || menu.rows[0].category_id,
        image_url || menu.rows[0].image_url || null,
        !!is_active,
        !!is_estimated,
        Math.max(1, Number(servings) || 1),
        Math.max(0, Number(prep_time_minutes) || 0),
        Math.max(0, Number(cook_time_minutes) || 0),
        sell,
        instructions || null,
        notes || null,
      ]
    );
    await replaceIngredients(client, inserted.rows[0].id, lines);
    await client.query('COMMIT');
    const full = await pool.query(
      `SELECT r.*, m.name AS menu_item_name, m.price AS menu_price, m.image_url AS menu_image_url,
              c.name AS category_name
       FROM recipes r
       JOIN menu_items m ON m.id = r.menu_item_id
       LEFT JOIN categories c ON c.id = COALESCE(r.category_id, m.category_id)
       WHERE r.id = $1`,
      [inserted.rows[0].id]
    );
    res.status(201).json({
      success: true,
      data: await attachCosting(full.rows[0]),
      message: 'Recipe created',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') throw new AppError('A recipe already exists for this menu item');
    throw err;
  } finally {
    client.release();
  }
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query(`SELECT * FROM recipes WHERE id = $1`, [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Recipe not found', 404);
  const e = existing.rows[0];

  const {
    name = e.name,
    category_id = e.category_id,
    image_url = e.image_url,
    is_active = e.is_active,
    is_estimated = e.is_estimated,
    servings = e.servings,
    prep_time_minutes = e.prep_time_minutes,
    cook_time_minutes = e.cook_time_minutes,
    selling_price = e.selling_price,
    instructions = e.instructions,
    notes = e.notes,
    ingredients,
    menu_item_id,
  } = req.body;

  if (menu_item_id && menu_item_id !== e.menu_item_id) {
    throw new AppError('Cannot change the menu item linked to a recipe');
  }

  const sell =
    selling_price === undefined || selling_price === null || selling_price === ''
      ? null
      : Number(selling_price);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE recipes
       SET name=$1, category_id=$2, image_url=$3, is_active=$4, is_estimated=$5,
           servings=$6, prep_time_minutes=$7, cook_time_minutes=$8, selling_price=$9,
           instructions=$10, notes=$11, updated_at=NOW()
       WHERE id=$12`,
      [
        String(name).trim(),
        category_id || null,
        image_url || null,
        !!is_active,
        !!is_estimated,
        Math.max(1, Number(servings) || 1),
        Math.max(0, Number(prep_time_minutes) || 0),
        Math.max(0, Number(cook_time_minutes) || 0),
        sell,
        instructions || null,
        notes || null,
        req.params.id,
      ]
    );

    if (ingredients !== undefined) {
      const lines = normalizeIngredients(ingredients);
      await validateIngredientUnits(client, lines);
      await replaceIngredients(client, req.params.id, lines);
    }

    await client.query('COMMIT');
    const full = await pool.query(
      `SELECT r.*, m.name AS menu_item_name, m.price AS menu_price, m.image_url AS menu_image_url,
              c.name AS category_name
       FROM recipes r
       JOIN menu_items m ON m.id = r.menu_item_id
       LEFT JOIN categories c ON c.id = COALESCE(r.category_id, m.category_id)
       WHERE r.id = $1`,
      [req.params.id]
    );
    res.json({
      success: true,
      data: await attachCosting(full.rows[0]),
      message: 'Recipe updated',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const remove = asyncHandler(async (req, res) => {
  const result = await pool.query(`DELETE FROM recipes WHERE id = $1 RETURNING id, menu_item_id`, [
    req.params.id,
  ]);
  if (!result.rows[0]) throw new AppError('Recipe not found', 404);
  res.json({
    success: true,
    message: 'Recipe deleted (menu item kept)',
    menu_item_id: result.rows[0].menu_item_id,
  });
});

module.exports = {
  list,
  summary,
  availableMenuItems,
  getOne,
  create,
  update,
  remove,
};
