const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const list = asyncHandler(async (req, res) => {
  const lowOnly = req.query.low === 'true';
  const search = (req.query.search || '').trim();
  const params = [];
  const clauses = [];

  if (lowOnly) clauses.push('i.quantity <= i.low_stock_threshold');
  if (search) {
    params.push(`%${search}%`);
    clauses.push(
      `(m.name ILIKE $${params.length} OR c.name ILIKE $${params.length} OR COALESCE(m.sku,'') ILIKE $${params.length} OR COALESCE(i.supplier,'') ILIKE $${params.length})`
    );
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT i.*, m.name AS item_name, m.sku, c.name AS category_name, c.id AS category_id,
            m.is_active, m.image_url
     FROM inventory i
     JOIN menu_items m ON m.id = i.menu_item_id
     JOIN categories c ON c.id = m.category_id
     ${where}
     ORDER BY
       CASE WHEN i.quantity <= i.low_stock_threshold THEN 0 ELSE 1 END,
       m.name ASC`,
    params
  );

  const summary = await pool.query(
    `SELECT
       COUNT(*)::int AS total_skus,
       COUNT(*) FILTER (WHERE i.quantity <= i.low_stock_threshold)::int AS low_stock,
       COUNT(*) FILTER (WHERE i.quantity <= 0)::int AS out_of_stock,
       COALESCE(SUM(i.quantity),0)::float AS total_units
     FROM inventory i
     JOIN menu_items m ON m.id = i.menu_item_id
     WHERE m.is_active = TRUE`
  );

  res.json({ success: true, data: result.rows, summary: summary.rows[0] });
});

const availableMenuItems = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT m.id, m.name, m.sku, c.name AS category_name, c.id AS category_id,
            (i.id IS NOT NULL) AS has_inventory
     FROM menu_items m
     JOIN categories c ON c.id = m.category_id
     LEFT JOIN inventory i ON i.menu_item_id = m.id
     WHERE m.is_active = TRUE
     ORDER BY c.sort_order ASC, m.name ASC`
  );
  res.json({ success: true, data: result.rows });
});

const create = asyncHandler(async (req, res) => {
  const {
    menu_item_id,
    quantity = 0,
    low_stock_threshold = 10,
    unit = 'pcs',
    purchase_price = 0,
    supplier = null,
    expiry_date = null,
  } = req.body;
  if (!menu_item_id) throw new AppError('Product / menu item is required');

  const qty = Number(quantity);
  const threshold = Number(low_stock_threshold);
  const purchase = Number(purchase_price || 0);
  if (Number.isNaN(qty) || qty < 0) throw new AppError('Quantity must be a non-negative number');
  if (Number.isNaN(threshold) || threshold < 0) {
    throw new AppError('Minimum stock level must be a non-negative number');
  }
  if (Number.isNaN(purchase) || purchase < 0) throw new AppError('Purchase price must be valid');

  const menu = await pool.query(`SELECT id, name FROM menu_items WHERE id = $1`, [menu_item_id]);
  if (!menu.rows[0]) throw new AppError('Menu item not found', 404);

  const existing = await pool.query(`SELECT id FROM inventory WHERE menu_item_id = $1`, [
    menu_item_id,
  ]);
  if (existing.rows[0]) {
    throw new AppError('Inventory already exists for this item. Use Edit instead.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO inventory
        (menu_item_id, quantity, low_stock_threshold, unit, purchase_price, supplier, expiry_date)
       VALUES ($1, $2::numeric, $3::numeric, COALESCE(NULLIF($4,''),'pcs'), $5::numeric, $6, $7::date)
       RETURNING *`,
      [
        menu_item_id,
        qty,
        threshold,
        unit || 'pcs',
        purchase,
        supplier ? String(supplier).trim() : null,
        expiry_date || null,
      ]
    );
    await client.query(
      `UPDATE menu_items SET track_inventory = TRUE, updated_at = NOW() WHERE id = $1`,
      [menu_item_id]
    );
    await client.query(
      `INSERT INTO inventory_transactions (menu_item_id, change_qty, reason, created_by)
       VALUES ($1, $2::numeric, 'initial_stock', $3)`,
      [menu_item_id, qty, req.user.id]
    );
    await client.query('COMMIT');
    res.status(201).json({
      success: true,
      data: { ...inserted.rows[0], item_name: menu.rows[0].name },
      message: 'Inventory record created',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const adjust = asyncHandler(async (req, res) => {
  const {
    menu_item_id,
    quantity,
    reason = 'adjustment',
    low_stock_threshold,
    unit,
    purchase_price,
    supplier,
    expiry_date,
    delta,
  } = req.body;
  if (!menu_item_id) throw new AppError('menu_item_id is required');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const inv = await client.query(
      `SELECT * FROM inventory WHERE menu_item_id = $1 FOR UPDATE`,
      [menu_item_id]
    );
    if (!inv.rows[0]) throw new AppError('Inventory record not found', 404);

    let newQty;
    let change;
    if (delta !== undefined && delta !== null && delta !== '') {
      change = Number(delta);
      if (Number.isNaN(change)) throw new AppError('Invalid stock change amount');
      newQty = Number(inv.rows[0].quantity) + change;
      if (newQty < 0) throw new AppError('Stock cannot go below zero');
    } else {
      if (quantity === undefined) throw new AppError('quantity or delta is required');
      newQty = Number(quantity);
      if (Number.isNaN(newQty) || newQty < 0) throw new AppError('Quantity cannot be negative');
      change = newQty - Number(inv.rows[0].quantity);
    }

    const nextThreshold =
      low_stock_threshold === undefined || low_stock_threshold === null || low_stock_threshold === ''
        ? null
        : Number(low_stock_threshold);
    const nextPurchase =
      purchase_price === undefined || purchase_price === null || purchase_price === ''
        ? null
        : Number(purchase_price);

    const updated = await client.query(
      `UPDATE inventory
       SET quantity = $1::numeric,
           low_stock_threshold = COALESCE($2::numeric, low_stock_threshold),
           unit = COALESCE(NULLIF($3, ''), unit),
           purchase_price = COALESCE($4::numeric, purchase_price),
           supplier = COALESCE($5, supplier),
           expiry_date = COALESCE($6::date, expiry_date),
           updated_at = NOW()
       WHERE menu_item_id = $7
       RETURNING *`,
      [
        newQty,
        nextThreshold,
        unit || null,
        nextPurchase,
        supplier === undefined ? null : supplier ? String(supplier).trim() : null,
        expiry_date || null,
        menu_item_id,
      ]
    );

    await client.query(
      `INSERT INTO inventory_transactions (menu_item_id, change_qty, reason, created_by)
       VALUES ($1, $2, $3, $4)`,
      [menu_item_id, change, reason || 'manual_adjustment', req.user.id]
    );

    await client.query('COMMIT');
    res.json({ success: true, data: updated.rows[0], message: 'Inventory updated' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const updateThreshold = asyncHandler(async (req, res) => {
  const {
    low_stock_threshold,
    unit,
    quantity,
    purchase_price,
    supplier,
    expiry_date,
  } = req.body;
  const menuItemId = req.params.menuItemId;

  const nextThreshold =
    low_stock_threshold === undefined || low_stock_threshold === null || low_stock_threshold === ''
      ? null
      : Number(low_stock_threshold);
  const nextQty =
    quantity === undefined || quantity === null || quantity === '' ? null : Number(quantity);
  const nextPurchase =
    purchase_price === undefined || purchase_price === null || purchase_price === ''
      ? null
      : Number(purchase_price);

  if (nextThreshold !== null && (Number.isNaN(nextThreshold) || nextThreshold < 0)) {
    throw new AppError('Minimum stock must be a non-negative number');
  }
  if (nextQty !== null && (Number.isNaN(nextQty) || nextQty < 0)) {
    throw new AppError('Quantity must be a non-negative number');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT * FROM inventory WHERE menu_item_id = $1 FOR UPDATE`,
      [menuItemId]
    );
    if (!current.rows[0]) throw new AppError('Inventory record not found', 404);

    const result = await client.query(
      `UPDATE inventory
       SET quantity = COALESCE($1::numeric, quantity),
           low_stock_threshold = COALESCE($2::numeric, low_stock_threshold),
           unit = COALESCE(NULLIF($3, ''), unit),
           purchase_price = COALESCE($4::numeric, purchase_price),
           supplier = COALESCE($5, supplier),
           expiry_date = COALESCE($6::date, expiry_date),
           updated_at = NOW()
       WHERE menu_item_id = $7
       RETURNING *`,
      [
        nextQty,
        nextThreshold,
        unit || null,
        nextPurchase,
        supplier === undefined ? null : supplier ? String(supplier).trim() : null,
        expiry_date || null,
        menuItemId,
      ]
    );

    if (nextQty !== null && nextQty !== Number(current.rows[0].quantity)) {
      await client.query(
        `INSERT INTO inventory_transactions (menu_item_id, change_qty, reason, created_by)
         VALUES ($1, $2, 'edit', $3)`,
        [menuItemId, nextQty - Number(current.rows[0].quantity), req.user.id]
      );
    }

    await client.query('COMMIT');
    res.json({ success: true, data: result.rows[0], message: 'Inventory updated' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const remove = asyncHandler(async (req, res) => {
  const menuItemId = req.params.menuItemId;
  const result = await pool.query(
    `DELETE FROM inventory WHERE menu_item_id = $1 RETURNING id`,
    [menuItemId]
  );
  if (!result.rows[0]) throw new AppError('Inventory record not found', 404);
  await pool.query(
    `UPDATE menu_items SET track_inventory = FALSE, updated_at = NOW() WHERE id = $1`,
    [menuItemId]
  );
  res.json({ success: true, message: 'Inventory record deleted' });
});

module.exports = {
  list,
  availableMenuItems,
  create,
  adjust,
  updateThreshold,
  remove,
};
