const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');
const { applyIngredientMovement } = require('../services/inventoryMove');

const UNITS = new Set(['kg', 'g', 'liter', 'ml', 'pcs']);
const STOCK_OUT_REASONS = new Set(['Stock Out', 'Waste', 'Adjustment']);

function stockStatusExpr(alias = 'i') {
  return `CASE
    WHEN ${alias}.quantity <= 0 THEN 'out'
    WHEN ${alias}.quantity <= ${alias}.min_stock THEN 'low'
    ELSE 'ok'
  END`;
}

function parsePagination(query, defaultLimit = 10) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || defaultLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

function enrichIngredient(row) {
  if (!row) return row;
  const qty = Number(row.quantity);
  const min = Number(row.min_stock);
  let stock_status = 'ok';
  if (qty <= 0) stock_status = 'out';
  else if (qty <= min) stock_status = 'low';
  return {
    ...row,
    quantity: qty,
    min_stock: min,
    purchase_price: Number(row.purchase_price || 0),
    selling_price: row.selling_price != null ? Number(row.selling_price) : null,
    stock_value: qty * Number(row.purchase_price || 0),
    stock_status,
  };
}

const list = asyncHandler(async (req, res) => {
  const search = (req.query.search || '').trim();
  const category = (req.query.category || '').trim();
  const stock = (req.query.stock || req.query.status || '').trim().toLowerCase();
  const sort = (req.query.sort || 'name').trim().toLowerCase();
  const activeOnly = req.query.active !== 'false';
  const { page, limit, offset } = parsePagination(req.query, 10);

  const params = [];
  const clauses = [];

  if (activeOnly) clauses.push('i.is_active = TRUE');

  if (search) {
    params.push(`%${search}%`);
    clauses.push(
      `(i.name ILIKE $${params.length} OR COALESCE(i.sku,'') ILIKE $${params.length} OR COALESCE(i.category,'') ILIKE $${params.length} OR COALESCE(s.name,'') ILIKE $${params.length})`
    );
  }
  if (category) {
    params.push(category);
    clauses.push(`LOWER(TRIM(i.category)) = LOWER(TRIM($${params.length}))`);
  }
  if (stock === 'low') {
    clauses.push('i.quantity > 0 AND i.quantity <= i.min_stock');
  } else if (stock === 'out') {
    clauses.push('i.quantity <= 0');
  } else if (stock === 'ok') {
    clauses.push('i.quantity > i.min_stock');
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  let orderBy = 'i.name ASC';
  if (sort === 'quantity' || sort === 'qty') orderBy = 'i.quantity ASC, i.name ASC';
  else if (sort === 'quantity_desc') orderBy = 'i.quantity DESC, i.name ASC';
  else if (sort === 'value') orderBy = '(i.quantity * i.purchase_price) DESC, i.name ASC';
  else if (sort === 'status') {
    orderBy = `CASE WHEN i.quantity <= 0 THEN 0 WHEN i.quantity <= i.min_stock THEN 1 ELSE 2 END, i.name ASC`;
  } else if (sort === 'updated') orderBy = 'i.updated_at DESC';
  else if (sort === 'expiry') orderBy = 'i.expiry_date ASC NULLS LAST, i.name ASC';

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM ingredients i
     LEFT JOIN suppliers s ON s.id = i.supplier_id
     ${where}`,
    params
  );

  params.push(limit, offset);
  const result = await pool.query(
    `SELECT i.*, s.name AS supplier_name,
            ${stockStatusExpr('i')} AS stock_status,
            (i.quantity * i.purchase_price)::float AS stock_value
     FROM ingredients i
     LEFT JOIN suppliers s ON s.id = i.supplier_id
     ${where}
     ORDER BY ${orderBy}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const total = countResult.rows[0].total;
  res.json({
    success: true,
    data: result.rows.map(enrichIngredient),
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
       COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_count,
       COUNT(*) FILTER (WHERE is_active = TRUE AND quantity > 0 AND quantity <= min_stock)::int AS low_stock,
       COUNT(*) FILTER (WHERE is_active = TRUE AND quantity <= 0)::int AS out_of_stock,
       COUNT(*) FILTER (WHERE is_active = TRUE AND quantity > min_stock)::int AS ok_stock,
       COALESCE(SUM(quantity * purchase_price) FILTER (WHERE is_active = TRUE), 0)::float AS valuation,
       COUNT(*) FILTER (
         WHERE is_active = TRUE
           AND expiry_date IS NOT NULL
           AND expiry_date <= (CURRENT_DATE + INTERVAL '30 days')
           AND expiry_date >= CURRENT_DATE
       )::int AS expiring_soon,
       COUNT(*) FILTER (
         WHERE is_active = TRUE
           AND expiry_date IS NOT NULL
           AND expiry_date < CURRENT_DATE
       )::int AS expired,
       COUNT(*)::int AS total_count
     FROM ingredients`
  );

  const row = result.rows[0];
  res.json({
    success: true,
    data: {
      active_count: row.active_count,
      low: row.low_stock,
      out: row.out_of_stock,
      ok: row.ok_stock,
      valuation: row.valuation,
      expiring_soon: row.expiring_soon,
      expired: row.expired,
      total_count: row.total_count,
      status_counts: {
        ok: row.ok_stock,
        low: row.low_stock,
        out: row.out_of_stock,
      },
    },
  });
});

const getOne = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT i.*, s.name AS supplier_name,
            ${stockStatusExpr('i')} AS stock_status,
            (i.quantity * i.purchase_price)::float AS stock_value
     FROM ingredients i
     LEFT JOIN suppliers s ON s.id = i.supplier_id
     WHERE i.id = $1`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Ingredient not found', 404);

  const movements = await pool.query(
    `SELECT m.*, st.name AS created_by_name
     FROM ingredient_movements m
     LEFT JOIN staff st ON st.id = m.created_by
     WHERE m.ingredient_id = $1
     ORDER BY m.created_at DESC
     LIMIT 20`,
    [req.params.id]
  );

  const recipes = await pool.query(
    `SELECT r.id, r.name, ri.quantity, ri.unit
     FROM recipe_ingredients ri
     JOIN recipes r ON r.id = ri.recipe_id
     WHERE ri.ingredient_id = $1
     ORDER BY r.name ASC`,
    [req.params.id]
  );

  res.json({
    success: true,
    data: {
      ...enrichIngredient(result.rows[0]),
      recent_movements: movements.rows,
      used_in_recipes: recipes.rows,
    },
  });
});

const create = asyncHandler(async (req, res) => {
  const {
    name,
    category = null,
    sku = null,
    unit = 'pcs',
    quantity = 0,
    min_stock = 0,
    purchase_price = 0,
    selling_price = null,
    supplier_id = null,
    expiry_date = null,
    notes = null,
    is_active = true,
    is_estimated = false,
    price_unverified = false,
  } = req.body;

  if (!name?.trim()) throw new AppError('Name is required');
  const u = String(unit || 'pcs').toLowerCase();
  if (!UNITS.has(u)) throw new AppError('Invalid unit');

  const openingQty = Number(quantity || 0);
  const minStock = Number(min_stock || 0);
  const purchase = Number(purchase_price || 0);
  const selling =
    selling_price === undefined || selling_price === null || selling_price === ''
      ? null
      : Number(selling_price);

  if (!Number.isFinite(openingQty) || openingQty < 0) {
    throw new AppError('Quantity must be a non-negative number');
  }
  if (!Number.isFinite(minStock) || minStock < 0) {
    throw new AppError('Minimum stock must be a non-negative number');
  }
  if (!Number.isFinite(purchase) || purchase < 0) {
    throw new AppError('Purchase price must be valid');
  }
  if (selling != null && (!Number.isFinite(selling) || selling < 0)) {
    throw new AppError('Selling price must be valid');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO ingredients (
         name, category, sku, unit, quantity, min_stock, purchase_price, selling_price,
         supplier_id, expiry_date, notes, is_active, is_estimated, price_unverified
       ) VALUES (
         $1, $2, NULLIF(TRIM($3),''), $4, 0, $5::numeric, $6::numeric, $7::numeric,
         $8, $9::date, $10, $11, $12, $13
       )
       RETURNING *`,
      [
        name.trim(),
        category ? String(category).trim() : null,
        sku ? String(sku).trim() : null,
        u,
        minStock,
        purchase,
        selling,
        supplier_id || null,
        expiry_date || null,
        notes || null,
        !!is_active,
        !!is_estimated,
        !!price_unverified,
      ]
    );

    let row = inserted.rows[0];
    if (openingQty > 0) {
      const moved = await applyIngredientMovement(client, {
        ingredientId: row.id,
        movementType: 'Opening',
        quantityChange: openingQty,
        reference: 'opening',
        notes: 'Opening stock',
        createdBy: req.user?.id || null,
      });
      row = { ...row, quantity: moved.quantity_after };
    }

    if (supplier_id) {
      await client.query(
        `INSERT INTO supplier_ingredients (supplier_id, ingredient_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [supplier_id, row.id]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({
      success: true,
      data: enrichIngredient(row),
      message: 'Ingredient created',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      throw new AppError('An ingredient with this name or SKU already exists');
    }
    throw err;
  } finally {
    client.release();
  }
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query('SELECT * FROM ingredients WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Ingredient not found', 404);
  const e = existing.rows[0];

  const {
    name = e.name,
    category = e.category,
    sku = e.sku,
    unit = e.unit,
    min_stock = e.min_stock,
    purchase_price = e.purchase_price,
    selling_price = e.selling_price,
    supplier_id = e.supplier_id,
    expiry_date = e.expiry_date,
    notes = e.notes,
    is_active = e.is_active,
    is_estimated = e.is_estimated,
    price_unverified = e.price_unverified,
  } = req.body;

  // Quantity must only change via movements
  if (req.body.quantity !== undefined && Number(req.body.quantity) !== Number(e.quantity)) {
    throw new AppError('Quantity can only be changed via stock in/out or purchases');
  }

  if (!String(name).trim()) throw new AppError('Name is required');
  const u = String(unit || 'pcs').toLowerCase();
  if (!UNITS.has(u)) throw new AppError('Invalid unit');

  const minStock = Number(min_stock);
  const purchase = Number(purchase_price);
  const selling =
    selling_price === undefined || selling_price === null || selling_price === ''
      ? null
      : Number(selling_price);

  if (!Number.isFinite(minStock) || minStock < 0) {
    throw new AppError('Minimum stock must be a non-negative number');
  }
  if (!Number.isFinite(purchase) || purchase < 0) {
    throw new AppError('Purchase price must be valid');
  }

  try {
    const result = await pool.query(
      `UPDATE ingredients
       SET name=$1, category=$2, sku=NULLIF(TRIM($3),''), unit=$4,
           min_stock=$5::numeric, purchase_price=$6::numeric, selling_price=$7::numeric,
           supplier_id=$8, expiry_date=$9::date, notes=$10,
           is_active=$11, is_estimated=$12, price_unverified=$13, updated_at=NOW()
       WHERE id=$14
       RETURNING *`,
      [
        String(name).trim(),
        category ? String(category).trim() : null,
        sku == null ? '' : String(sku),
        u,
        minStock,
        purchase,
        selling,
        supplier_id || null,
        expiry_date || null,
        notes || null,
        !!is_active,
        !!is_estimated,
        !!price_unverified,
        req.params.id,
      ]
    );

    if (supplier_id) {
      await pool.query(
        `INSERT INTO supplier_ingredients (supplier_id, ingredient_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [supplier_id, req.params.id]
      );
    }

    res.json({
      success: true,
      data: enrichIngredient(result.rows[0]),
      message: 'Ingredient updated',
    });
  } catch (err) {
    if (err.code === '23505') {
      throw new AppError('An ingredient with this name or SKU already exists');
    }
    throw err;
  }
});

const remove = asyncHandler(async (req, res) => {
  const linked = await pool.query(
    `SELECT COUNT(*)::int AS cnt FROM recipe_ingredients WHERE ingredient_id = $1`,
    [req.params.id]
  );
  if (linked.rows[0].cnt > 0) {
    throw new AppError('Cannot delete ingredient linked to a recipe. Deactivate it instead.');
  }

  const purchaseLinks = await pool.query(
    `SELECT COUNT(*)::int AS cnt FROM purchase_items WHERE ingredient_id = $1`,
    [req.params.id]
  );
  if (purchaseLinks.rows[0].cnt > 0) {
    await pool.query(
      `UPDATE ingredients SET is_active = FALSE, updated_at = NOW() WHERE id = $1`,
      [req.params.id]
    );
    return res.json({
      success: true,
      message: 'Ingredient is used in purchases; deactivated instead of deleted',
      deactivated: true,
    });
  }

  const result = await pool.query(`DELETE FROM ingredients WHERE id = $1 RETURNING id`, [
    req.params.id,
  ]);
  if (!result.rows[0]) throw new AppError('Ingredient not found', 404);
  res.json({ success: true, message: 'Ingredient deleted' });
});

const stockIn = asyncHandler(async (req, res) => {
  const qty = Number(req.body.quantity ?? req.body.qty);
  if (!Number.isFinite(qty) || qty <= 0) throw new AppError('Quantity must be a positive number');
  const notes = req.body.notes || req.body.reason || null;
  const reference = req.body.reference || 'stock-in';

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const moved = await applyIngredientMovement(client, {
      ingredientId: req.params.id,
      movementType: 'Stock In',
      quantityChange: qty,
      reference,
      notes,
      createdBy: req.user?.id || null,
    });
    await client.query('COMMIT');
    res.json({
      success: true,
      data: {
        ingredient: enrichIngredient(moved.ingredient),
        movement: moved.movement,
      },
      message: 'Stock added',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const stockOut = asyncHandler(async (req, res) => {
  const qty = Number(req.body.quantity ?? req.body.qty);
  if (!Number.isFinite(qty) || qty <= 0) throw new AppError('Quantity must be a positive number');

  const reason = String(req.body.reason || req.body.movement_type || 'Stock Out').trim();
  if (!STOCK_OUT_REASONS.has(reason)) {
    throw new AppError('Reason must be Stock Out, Waste, or Adjustment');
  }
  const notes = req.body.notes || null;
  const reference = req.body.reference || reason.toLowerCase().replace(/\s+/g, '-');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const moved = await applyIngredientMovement(client, {
      ingredientId: req.params.id,
      movementType: reason,
      quantityChange: -qty,
      reference,
      notes,
      createdBy: req.user?.id || null,
    });
    await client.query('COMMIT');
    res.json({
      success: true,
      data: {
        ingredient: enrichIngredient(moved.ingredient),
        movement: moved.movement,
      },
      message: 'Stock removed',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const movements = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 20);
  const params = [];
  const clauses = [];

  if (req.query.ingredient_id) {
    params.push(req.query.ingredient_id);
    clauses.push(`m.ingredient_id = $${params.length}`);
  }
  if (req.query.movement_type) {
    params.push(req.query.movement_type);
    clauses.push(`m.movement_type = $${params.length}`);
  }
  if (req.query.from) {
    params.push(req.query.from);
    clauses.push(`m.created_at >= $${params.length}::timestamptz`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    clauses.push(`m.created_at < ($${params.length}::date + INTERVAL '1 day')`);
  }
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    clauses.push(
      `(i.name ILIKE $${params.length} OR COALESCE(m.reference,'') ILIKE $${params.length} OR COALESCE(m.notes,'') ILIKE $${params.length})`
    );
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM ingredient_movements m
     JOIN ingredients i ON i.id = m.ingredient_id
     ${where}`,
    params
  );

  params.push(limit, offset);
  const result = await pool.query(
    `SELECT m.*, i.name AS ingredient_name, i.unit AS ingredient_unit, st.name AS created_by_name
     FROM ingredient_movements m
     JOIN ingredients i ON i.id = m.ingredient_id
     LEFT JOIN staff st ON st.id = m.created_by
     ${where}
     ORDER BY m.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const total = countResult.rows[0].total;
  res.json({
    success: true,
    data: result.rows,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

const reports = asyncHandler(async (req, res) => {
  const type = String(req.params.type || req.query.type || 'currentStock').trim();

  if (type === 'currentStock' || type === 'current-stock') {
    const result = await pool.query(
      `SELECT i.name, i.category, i.sku, i.unit, i.quantity::float AS quantity,
              i.min_stock::float AS min_stock, i.purchase_price::float AS unit_cost,
              (i.quantity * i.purchase_price)::float AS stock_value,
              s.name AS supplier,
              ${stockStatusExpr('i')} AS status,
              i.expiry_date
       FROM ingredients i
       LEFT JOIN suppliers s ON s.id = i.supplier_id
       WHERE i.is_active = TRUE
       ORDER BY i.name ASC`
    );
    return res.json({ success: true, data: result.rows, report: 'currentStock' });
  }

  if (type === 'lowStock' || type === 'low-stock') {
    const result = await pool.query(
      `SELECT i.name, i.category, i.sku, i.unit, i.quantity::float AS quantity,
              i.min_stock::float AS min_stock,
              (i.min_stock - i.quantity)::float AS shortage,
              i.purchase_price::float AS unit_cost,
              s.name AS supplier,
              ${stockStatusExpr('i')} AS status
       FROM ingredients i
       LEFT JOIN suppliers s ON s.id = i.supplier_id
       WHERE i.is_active = TRUE AND i.quantity <= i.min_stock
       ORDER BY i.quantity ASC, i.name ASC`
    );
    return res.json({ success: true, data: result.rows, report: 'lowStock' });
  }

  if (type === 'movements') {
    const params = [];
    const clauses = [];
    if (req.query.from) {
      params.push(req.query.from);
      clauses.push(`m.created_at >= $${params.length}::timestamptz`);
    }
    if (req.query.to) {
      params.push(req.query.to);
      clauses.push(`m.created_at < ($${params.length}::date + INTERVAL '1 day')`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT m.created_at, i.name AS ingredient, m.movement_type, m.quantity_change::float AS quantity_change,
              m.quantity_before::float AS quantity_before, m.quantity_after::float AS quantity_after,
              COALESCE(m.unit, i.unit) AS unit, m.reference, m.notes, st.name AS created_by
       FROM ingredient_movements m
       JOIN ingredients i ON i.id = m.ingredient_id
       LEFT JOIN staff st ON st.id = m.created_by
       ${where}
       ORDER BY m.created_at DESC
       LIMIT 5000`,
      params
    );
    return res.json({ success: true, data: result.rows, report: 'movements' });
  }

  if (type === 'valuation') {
    const result = await pool.query(
      `SELECT i.name, i.category, i.sku, i.unit, i.quantity::float AS quantity,
              i.purchase_price::float AS unit_cost,
              (i.quantity * i.purchase_price)::float AS stock_value,
              s.name AS supplier
       FROM ingredients i
       LEFT JOIN suppliers s ON s.id = i.supplier_id
       WHERE i.is_active = TRUE
       ORDER BY (i.quantity * i.purchase_price) DESC, i.name ASC`
    );
    const total = result.rows.reduce((sum, r) => sum + Number(r.stock_value || 0), 0);
    return res.json({
      success: true,
      data: result.rows,
      total_valuation: total,
      report: 'valuation',
    });
  }

  throw new AppError('Unknown report type. Use currentStock, lowStock, movements, or valuation');
});

module.exports = {
  list,
  summary,
  getOne,
  create,
  update,
  remove,
  stockIn,
  stockOut,
  movements,
  reports,
};
