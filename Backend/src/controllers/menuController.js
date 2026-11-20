const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

async function attachSizes(rows) {
  if (!rows.length) return rows;
  const ids = rows.map((r) => r.id);
  const sizes = await pool.query(
    `SELECT * FROM menu_item_sizes
     WHERE menu_item_id = ANY($1::uuid[]) AND is_active = TRUE
     ORDER BY sort_order ASC, price ASC`,
    [ids]
  );
  const byItem = {};
  for (const s of sizes.rows) {
    if (!byItem[s.menu_item_id]) byItem[s.menu_item_id] = [];
    byItem[s.menu_item_id].push(s);
  }
  return rows.map((r) => {
    const itemSizes = byItem[r.id] || [];
    const minPrice = itemSizes.length
      ? Math.min(...itemSizes.map((s) => Number(s.price)))
      : Number(r.price);
    return {
      ...r,
      sizes: itemSizes,
      has_sizes: itemSizes.length > 0,
      display_price: minPrice,
      price_label:
        itemSizes.length > 1
          ? `from ${minPrice}`
          : String(itemSizes[0]?.price ?? r.price),
    };
  });
}

async function syncSizes(client, menuItemId, sizes) {
  if (!Array.isArray(sizes)) return;
  const keep = [];
  for (let i = 0; i < sizes.length; i += 1) {
    const s = sizes[i];
    const sizeName = String(s.size_name || s.name || '').trim();
    const price = Number(s.price);
    if (!sizeName) continue;
    if (Number.isNaN(price) || price < 0) {
      throw new AppError(`Invalid price for size ${sizeName}`);
    }
    const sortOrder = Math.max(0, Math.round(Number(s.sort_order ?? i + 1)) || i + 1);
    if (s.id) {
      const updated = await client.query(
        `UPDATE menu_item_sizes
         SET size_name=$1, price=$2, sort_order=$3, is_active=TRUE, updated_at=NOW()
         WHERE id=$4 AND menu_item_id=$5
         RETURNING id`,
        [sizeName, price, sortOrder, s.id, menuItemId]
      );
      if (updated.rows[0]) keep.push(updated.rows[0].id);
    } else {
      const existing = await client.query(
        `SELECT id FROM menu_item_sizes WHERE menu_item_id=$1 AND LOWER(size_name)=LOWER($2)`,
        [menuItemId, sizeName]
      );
      if (existing.rows[0]) {
        const updated = await client.query(
          `UPDATE menu_item_sizes
           SET size_name=$1, price=$2, sort_order=$3, is_active=TRUE, updated_at=NOW()
           WHERE id=$4 RETURNING id`,
          [sizeName, price, sortOrder, existing.rows[0].id]
        );
        keep.push(updated.rows[0].id);
      } else {
        const inserted = await client.query(
          `INSERT INTO menu_item_sizes (menu_item_id, size_name, price, sort_order, is_active)
           VALUES ($1,$2,$3,$4,TRUE) RETURNING id`,
          [menuItemId, sizeName, price, sortOrder]
        );
        keep.push(inserted.rows[0].id);
      }
    }
  }
  if (keep.length) {
    await client.query(
      `UPDATE menu_item_sizes SET is_active=FALSE, updated_at=NOW()
       WHERE menu_item_id=$1 AND id <> ALL($2::uuid[])`,
      [menuItemId, keep]
    );
  } else {
    await client.query(
      `UPDATE menu_item_sizes SET is_active=FALSE, updated_at=NOW() WHERE menu_item_id=$1`,
      [menuItemId]
    );
  }

  const min = await client.query(
    `SELECT MIN(price) AS min_price FROM menu_item_sizes WHERE menu_item_id=$1 AND is_active=TRUE`,
    [menuItemId]
  );
  if (min.rows[0]?.min_price != null) {
    await client.query(`UPDATE menu_items SET price=$1, updated_at=NOW() WHERE id=$2`, [
      min.rows[0].min_price,
      menuItemId,
    ]);
  }
}

const list = asyncHandler(async (req, res) => {
  const { category_id, active, search } = req.query;
  const params = [];
  const clauses = [];

  if (active === 'true') {
    clauses.push('m.is_active = TRUE AND c.is_active = TRUE');
  }
  if (category_id) {
    params.push(category_id);
    clauses.push(`m.category_id = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    clauses.push(`(m.name ILIKE $${params.length} OR m.description ILIKE $${params.length})`);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT m.*, c.name AS category_name,
            COALESCE(i.quantity, 0) AS stock_quantity,
            COALESCE(i.low_stock_threshold, 10) AS low_stock_threshold,
            COALESCE(i.unit, 'pcs') AS unit
     FROM menu_items m
     JOIN categories c ON c.id = m.category_id
     LEFT JOIN inventory i ON i.menu_item_id = m.id
     ${where}
     ORDER BY c.sort_order ASC, m.name ASC`,
    params
  );
  const data = await attachSizes(result.rows);
  res.json({ success: true, data });
});

const getOne = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT m.*, c.name AS category_name,
            COALESCE(i.quantity, 0) AS stock_quantity,
            COALESCE(i.low_stock_threshold, 10) AS low_stock_threshold,
            COALESCE(i.unit, 'pcs') AS unit
     FROM menu_items m
     JOIN categories c ON c.id = m.category_id
     LEFT JOIN inventory i ON i.menu_item_id = m.id
     WHERE m.id = $1`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Menu item not found', 404);
  const [data] = await attachSizes(result.rows);
  res.json({ success: true, data });
});

const create = asyncHandler(async (req, res) => {
  const {
    category_id,
    name,
    description,
    price,
    image_url,
    sku,
    is_active = true,
    track_inventory = true,
    stock_quantity = 0,
    low_stock_threshold = 10,
    unit = 'pcs',
    sizes,
  } = req.body;

  if (!category_id || !name?.trim()) throw new AppError('Category and name are required');

  const sizeList = Array.isArray(sizes) && sizes.length
    ? sizes
    : [{ size_name: 'Regular', price: Number(price || 0), sort_order: 1 }];
  const basePrice = Math.min(...sizeList.map((s) => Number(s.price)));
  if (Number.isNaN(basePrice) || basePrice < 0) throw new AppError('Valid price is required');

  const dup = await pool.query(
    `SELECT id FROM menu_items WHERE category_id = $1 AND LOWER(name) = LOWER($2) LIMIT 1`,
    [category_id, name.trim()]
  );
  if (dup.rows[0]) throw new AppError('This menu item already exists in the selected category');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const itemRes = await client.query(
      `INSERT INTO menu_items
        (category_id, name, description, price, image_url, sku, is_active, track_inventory)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        category_id,
        name.trim(),
        description || null,
        basePrice,
        image_url || null,
        sku || null,
        !!is_active,
        !!track_inventory,
      ]
    );

    if (track_inventory) {
      await client.query(
        `INSERT INTO inventory (menu_item_id, quantity, low_stock_threshold, unit)
         VALUES ($1, COALESCE($2::numeric, 0), COALESCE($3::numeric, 10), COALESCE(NULLIF($4, ''), 'pcs'))
         ON CONFLICT (menu_item_id) DO NOTHING`,
        [
          itemRes.rows[0].id,
          Number(stock_quantity) || 0,
          Number(low_stock_threshold) || 10,
          unit || 'pcs',
        ]
      );
    }

    await syncSizes(client, itemRes.rows[0].id, sizeList);
    await client.query('COMMIT');

    const [data] = await attachSizes([itemRes.rows[0]]);
    res.status(201).json({ success: true, data, message: 'Menu item created' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query('SELECT * FROM menu_items WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Menu item not found', 404);
  const e = existing.rows[0];

  const {
    category_id = e.category_id,
    name = e.name,
    description = e.description,
    price = e.price,
    image_url = e.image_url,
    sku = e.sku,
    is_active = e.is_active,
    track_inventory = e.track_inventory,
    stock_quantity,
    low_stock_threshold,
    unit,
    sizes,
  } = req.body;

  const dup = await pool.query(
    `SELECT id FROM menu_items
     WHERE category_id = $1 AND LOWER(name) = LOWER($2) AND id <> $3
     LIMIT 1`,
    [category_id, String(name).trim(), req.params.id]
  );
  if (dup.rows[0]) throw new AppError('This menu item already exists in the selected category');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE menu_items
       SET category_id = $1, name = $2, description = $3, price = $4, image_url = $5,
           sku = $6, is_active = $7, track_inventory = $8, updated_at = NOW()
       WHERE id = $9 RETURNING *`,
      [
        category_id,
        String(name).trim(),
        description,
        price,
        image_url,
        sku,
        !!is_active,
        !!track_inventory,
        req.params.id,
      ]
    );

    if (
      stock_quantity !== undefined ||
      low_stock_threshold !== undefined ||
      unit !== undefined
    ) {
      const qty =
        stock_quantity === undefined || stock_quantity === null || stock_quantity === ''
          ? null
          : Number(stock_quantity);
      const threshold =
        low_stock_threshold === undefined ||
        low_stock_threshold === null ||
        low_stock_threshold === ''
          ? null
          : Number(low_stock_threshold);
      if (qty !== null && (Number.isNaN(qty) || qty < 0)) {
        throw new AppError('Stock quantity must be a non-negative number');
      }
      if (threshold !== null && (Number.isNaN(threshold) || threshold < 0)) {
        throw new AppError('Low stock threshold must be a non-negative number');
      }
      // Use numeric literals in COALESCE so PG does not cast params to integer.
      await client.query(
        `INSERT INTO inventory (menu_item_id, quantity, low_stock_threshold, unit)
         VALUES (
           $1,
           COALESCE($2::numeric, 0),
           COALESCE($3::numeric, 10),
           COALESCE(NULLIF($4, ''), 'pcs')
         )
         ON CONFLICT (menu_item_id) DO UPDATE SET
           quantity = COALESCE($2::numeric, inventory.quantity),
           low_stock_threshold = COALESCE($3::numeric, inventory.low_stock_threshold),
           unit = COALESCE(NULLIF($4, ''), inventory.unit),
           updated_at = NOW()`,
        [req.params.id, qty, threshold, unit || null]
      );
    }

    if (sizes !== undefined) {
      await syncSizes(client, req.params.id, sizes);
    }

    await client.query('COMMIT');
    const fresh = await pool.query(
      `SELECT m.*, c.name AS category_name,
              COALESCE(i.quantity, 0) AS stock_quantity,
              COALESCE(i.low_stock_threshold, 10) AS low_stock_threshold,
              COALESCE(i.unit, 'pcs') AS unit
       FROM menu_items m
       JOIN categories c ON c.id = m.category_id
       LEFT JOIN inventory i ON i.menu_item_id = m.id
       WHERE m.id = $1`,
      [req.params.id]
    );
    const [data] = await attachSizes(fresh.rows);
    res.json({ success: true, data, message: 'Menu item updated' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const remove = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `UPDATE menu_items SET is_active = FALSE, updated_at = NOW()
     WHERE id = $1 RETURNING id`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Menu item not found', 404);
  res.json({ success: true, message: 'Menu item deactivated' });
});

module.exports = { list, getOne, create, update, remove };
