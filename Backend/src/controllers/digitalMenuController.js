const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');
const { ensureDefaultTables } = require('./tablesController');
const { findOrCreateCustomerByPhone, normalizePhone } = require('../services/rewards');

function money(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

let digitalSchemaReady = false;

async function ensureDigitalMenuSchema() {
  if (digitalSchemaReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS digital_menu_orders (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      order_number VARCHAR(40) NOT NULL UNIQUE,
      table_number INTEGER,
      dining_type VARCHAR(20) NOT NULL DEFAULT 'dine-in'
        CHECK (dining_type IN ('dine-in', 'takeaway')),
      payment_method VARCHAR(40) NOT NULL DEFAULT 'counter',
      customer_phone VARCHAR(40),
      customer_name VARCHAR(160),
      subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
      tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
      tax_rate NUMERIC(8,4) NOT NULL DEFAULT 0.10,
      total NUMERIC(12,2) NOT NULL DEFAULT 0,
      items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      notes TEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'seen', 'accepted', 'cancelled')),
      seen_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_digital_menu_orders_status_created
      ON digital_menu_orders (status, created_at DESC)
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS digital_service_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      request_type VARCHAR(40) NOT NULL
        CHECK (request_type IN ('call_waiter', 'request_bill')),
      table_number INTEGER,
      status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'seen', 'done')),
      notes TEXT,
      seen_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_digital_service_requests_status_created
      ON digital_service_requests (status, created_at DESC)
  `);
  await pool.query(`ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) DEFAULT 0`);
  await pool.query(`ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS reward_points_redeemed INTEGER DEFAULT 0`);
  await pool.query(`ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS reward_points_earned INTEGER DEFAULT 0`);
  await pool.query(`ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ`);
  await pool.query(`ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS pos_order_id UUID`);
  await pool.query(`ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS source VARCHAR(40) DEFAULT 'digital_menu'`);
  await pool.query(`ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS item_count INTEGER DEFAULT 0`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_digital_menu_orders_unacked ON digital_menu_orders (created_at DESC)`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS source VARCHAR(40)`);
  digitalSchemaReady = true;
}

const DIGITAL_WELCOME_POINTS = 10;
const DIGITAL_EARN_POINTS = 10;

async function getCustomerByPhone(phone) {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;
  const existing = await pool.query(
    `SELECT * FROM customers
     WHERE phone IS NOT NULL AND LOWER(TRIM(phone)) = LOWER(TRIM($1))
     ORDER BY updated_at DESC
     LIMIT 1`,
    [normalized]
  );
  return existing.rows[0] || null;
}

async function creditDigitalWelcome(client, customer) {
  const phone = normalizePhone(customer.phone);
  const already = await client.query(
    `SELECT id FROM reward_transactions
     WHERE customer_id = $1 AND transaction_type = 'earn' AND reason = 'Welcome bonus'
     LIMIT 1`,
    [customer.id]
  );
  if (already.rowCount) return customer;

  const updated = await client.query(
    `UPDATE customers
     SET reward_points = COALESCE(reward_points, 0) + $1,
         loyalty_points = COALESCE(loyalty_points, 0) + $1,
         updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [DIGITAL_WELCOME_POINTS, customer.id]
  );
  const row = updated.rows[0];
  await client.query(
    `INSERT INTO reward_transactions
      (customer_id, customer_phone, order_id, points, balance_after, transaction_type, reason)
     VALUES ($1,$2,NULL,$3,$4,'earn',$5)`,
    [row.id, phone, DIGITAL_WELCOME_POINTS, row.reward_points, 'Welcome bonus']
  );
  return row;
}

async function redeemDigitalPoints(client, customer, points, reason) {
  const phone = normalizePhone(customer.phone);
  const balance = Number(customer.reward_points || customer.loyalty_points || 0);
  if (balance < points) throw new AppError('Not enough reward points');
  const updated = await client.query(
    `UPDATE customers
     SET reward_points = GREATEST(0, COALESCE(reward_points, 0) - $1),
         loyalty_points = GREATEST(0, COALESCE(loyalty_points, 0) - $1),
         updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [points, customer.id]
  );
  const row = updated.rows[0];
  await client.query(
    `INSERT INTO reward_transactions
      (customer_id, customer_phone, order_id, points, balance_after, transaction_type, reason)
     VALUES ($1,$2,NULL,$3,$4,'redeem',$5)`,
    [row.id, phone, -Math.abs(points), row.reward_points, reason || `Redeemed ${points} points`]
  );
  return row;
}

async function earnDigitalOrderPoints(client, orderRow) {
  if (!orderRow?.customer_phone) return null;
  if (Number(orderRow.reward_points_earned || 0) > 0) return null;
  const customer = await findOrCreateCustomerByPhone(client, orderRow.customer_phone, orderRow.customer_name);
  if (!customer) return null;
  const phone = normalizePhone(customer.phone);
  const updated = await client.query(
    `UPDATE customers
     SET reward_points = COALESCE(reward_points, 0) + $1,
         loyalty_points = COALESCE(loyalty_points, 0) + $1,
         updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [DIGITAL_EARN_POINTS, customer.id]
  );
  const row = updated.rows[0];
  await client.query(
    `INSERT INTO reward_transactions
      (customer_id, customer_phone, order_id, points, balance_after, transaction_type, reason)
     VALUES ($1,$2,NULL,$3,$4,'earn',$5)`,
    [
      row.id,
      phone,
      DIGITAL_EARN_POINTS,
      row.reward_points,
      `Order accepted · ${orderRow.order_number}`,
    ]
  );
  await client.query(
    `UPDATE digital_menu_orders
     SET reward_points_earned = $1, updated_at = NOW()
     WHERE id = $2`,
    [DIGITAL_EARN_POINTS, orderRow.id]
  );
  return row;
}

async function getTaxRate() {
  const result = await pool.query(
    `SELECT value FROM settings WHERE key IN ('tax_rate', 'tax_cash_rate') ORDER BY CASE key WHEN 'tax_cash_rate' THEN 0 ELSE 1 END LIMIT 1`
  );
  const raw = Number(result.rows[0]?.value);
  if (Number.isFinite(raw) && raw >= 0) {
    return raw > 1 ? raw / 100 : raw;
  }
  return 0.1;
}

async function nextDigitalOrderNumber(client) {
  const dayRes = await client.query(
    `SELECT to_char((NOW() AT TIME ZONE 'Asia/Karachi')::date, 'YYYYMMDD') AS d`
  );
  const prefix = `MOCCA${dayRes.rows[0].d}-`;
  const res = await client.query(
    `SELECT COALESCE(
       MAX(NULLIF(split_part(order_number, '-', 2), '')::int),
       1024
     )::int AS max_n
     FROM digital_menu_orders
     WHERE order_number LIKE $1`,
    [`${prefix}%`]
  );
  return `${prefix}${String(Number(res.rows[0].max_n) + 1).padStart(4, '0')}`;
}

async function loadCatalog() {
  const categories = await pool.query(
    `SELECT id, name, description, sort_order, image_url
     FROM categories
     WHERE is_active = TRUE
     ORDER BY sort_order ASC, name ASC`
  );

  const items = await pool.query(
    `SELECT m.id, m.name, m.description, m.price, m.image_url, m.category_id, m.sku
     FROM menu_items m
     JOIN categories c ON c.id = m.category_id
     WHERE m.is_active = TRUE AND c.is_active = TRUE
     ORDER BY c.sort_order ASC, m.name ASC`
  );

  const sizes = items.rows.length
    ? await pool.query(
        `SELECT id, menu_item_id, size_name, price, sort_order
         FROM menu_item_sizes
         WHERE menu_item_id = ANY($1::uuid[]) AND is_active = TRUE
         ORDER BY sort_order ASC, price ASC`,
        [items.rows.map((r) => r.id)]
      )
    : { rows: [] };

  const sizesByItem = {};
  for (const s of sizes.rows) {
    if (!sizesByItem[s.menu_item_id]) sizesByItem[s.menu_item_id] = [];
    sizesByItem[s.menu_item_id].push(s);
  }

  const menuItems = items.rows.map((item) => {
    const itemSizes = sizesByItem[item.id] || [];
    const displayPrice = itemSizes.length
      ? Math.min(...itemSizes.map((s) => Number(s.price)))
      : Number(item.price);
    return {
      ...item,
      price: Number(item.price),
      display_price: displayPrice,
      sizes: itemSizes,
      has_sizes: itemSizes.length > 0,
    };
  });

  const byCategory = categories.rows.map((cat) => ({
    ...cat,
    items: menuItems.filter((m) => m.category_id === cat.id),
  }));

  return { categories: byCategory, menu_items: menuItems, category_rows: categories.rows };
}

const publicGetByTable = asyncHandler(async (req, res) => {
  await ensureDefaultTables();
  const tableNumber = Number(req.params.tableNumber);
  if (!Number.isFinite(tableNumber)) throw new AppError('Invalid table number');

  const tableResult = await pool.query(
    `SELECT id, table_number, name, public_path, public_url, is_active
     FROM dining_tables
     WHERE table_number = $1`,
    [tableNumber]
  );
  if (!tableResult.rows[0]) throw new AppError('Table not found', 404);
  if (!tableResult.rows[0].is_active) throw new AppError('Table menu is inactive', 404);

  const tables = await pool.query(
    `SELECT id, table_number, name, is_active
     FROM dining_tables
     WHERE is_active = TRUE
     ORDER BY table_number ASC`
  );

  const taxRate = await getTaxRate();
  const catalog = await loadCatalog();

  // Prefer a hot coffee / caramel-like featured item when present.
  const featured =
    catalog.menu_items.find((i) => /caramel macchiato/i.test(i.name)) ||
    catalog.menu_items.find((i) => /macchiato|latte|cappuccino/i.test(i.name)) ||
    catalog.menu_items[0] ||
    null;

  let rewardOffers = [];
  try {
    const { ensureOffersTable } = require('./rewardOffersController');
    await ensureOffersTable();
    const offers = await pool.query(
      `SELECT id, name, points_required, discount_percent, description
       FROM reward_offers
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, points_required ASC`
    );
    rewardOffers = offers.rows;
  } catch {
    rewardOffers = [];
  }

  res.json({
    success: true,
    data: {
      table: tableResult.rows[0],
      tables: tables.rows,
      tax_rate: taxRate,
      featured,
      categories: catalog.categories,
      menu_items: catalog.menu_items,
      reward_offers: rewardOffers,
      add_ons: [
        { id: 'extra-ice', name: 'Extra Ice', price: 50 },
        { id: 'lemon', name: 'Lemon', price: 50 },
        { id: 'mint-leaves', name: 'Mint Leaves', price: 30 },
      ],
    },
  });
});

const publicPlaceOrder = asyncHandler(async (req, res) => {
  await ensureDigitalMenuSchema();
  await ensureDefaultTables();
  const {
    table_number = null,
    dining_type = 'dine-in',
    payment_method = 'counter',
    customer_phone = null,
    customer_name = null,
    items = [],
    notes = null,
    reward_redeem_points = 0,
    reward_discount_percent = 0,
  } = req.body || {};

  if (!Array.isArray(items) || !items.length) {
    throw new AppError('Order must include at least one item');
  }

  const diningType = String(dining_type).toLowerCase() === 'takeaway' ? 'takeaway' : 'dine-in';
  const tableNumber =
    diningType === 'dine-in' && table_number != null && table_number !== ''
      ? Number(table_number)
      : null;

  if (diningType === 'dine-in') {
    if (!Number.isFinite(tableNumber)) throw new AppError('Table is required for dine-in');
    const table = await pool.query(
      `SELECT table_number FROM dining_tables WHERE table_number = $1 AND is_active = TRUE`,
      [tableNumber]
    );
    if (!table.rows[0]) throw new AppError('Table not found', 404);
  }

  const taxRate = await getTaxRate();
  const catalog = await loadCatalog();
  const byId = new Map(catalog.menu_items.map((m) => [m.id, m]));

  let subtotal = 0;
  const normalized = [];

  for (const line of items) {
    const menu = byId.get(line.menu_item_id || line.itemId || line.id);
    if (!menu) throw new AppError(`Menu item not found: ${line.menu_item_id || line.itemId}`);
    const qty = Number(line.quantity || 1);
    if (!qty || qty <= 0) throw new AppError(`Invalid quantity for ${menu.name}`);

    const sizes = menu.sizes || [];
    let size = null;
    let unitPrice = Number(menu.price);
    if (sizes.length) {
      if (line.size_id) size = sizes.find((s) => s.id === line.size_id);
      else if (line.size_name) {
        size = sizes.find(
          (s) => s.size_name.toLowerCase() === String(line.size_name).toLowerCase()
        );
      } else if (sizes.length === 1) size = sizes[0];
      else if (sizes.length >= 2) throw new AppError(`Please select a size for ${menu.name}`);
      if (!size && sizes.length) throw new AppError(`Please select a size for ${menu.name}`);
      if (size) unitPrice = Number(size.price);
    }

    const addOns = Array.isArray(line.add_ons || line.addOns) ? line.add_ons || line.addOns : [];
    const addOnTotal = addOns.reduce((sum, a) => sum + Number(a.price || 0), 0);
    unitPrice = money(unitPrice + addOnTotal);
    const lineTotal = money(unitPrice * qty);
    subtotal = money(subtotal + lineTotal);

    const sizeCount = sizes.length;
    const displayName =
      sizeCount >= 2 && size?.size_name ? `${menu.name} (${size.size_name})` : menu.name;

    normalized.push({
      menu_item_id: menu.id,
      item_name: displayName,
      size_id: size?.id || null,
      size_name: size?.size_name || null,
      unit_price: unitPrice,
      quantity: qty,
      line_total: lineTotal,
      notes: line.notes || line.instructions || null,
      add_ons: addOns,
      image_url: menu.image_url || null,
    });
  }

  let discountAmount = 0;
  let redeemedPoints = 0;
  const redeemPts = Number(reward_redeem_points || 0);
  const redeemPct = Number(reward_discount_percent || 0);
  if (redeemPts > 0 && (redeemPts === 20 || redeemPts === 40)) {
    const pct = redeemPts === 20 ? 10 : 20;
    if (!redeemPct || Number(redeemPct) === pct) {
      discountAmount = money(subtotal * (pct / 100));
      redeemedPoints = redeemPts;
    }
  }

  const taxable = money(Math.max(0, subtotal - discountAmount));
  const taxAmount = money(taxable * taxRate);
  const total = money(taxable + taxAmount);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const phone = customer_phone ? normalizePhone(customer_phone) : null;
    if (redeemedPoints > 0) {
      if (!phone) throw new AppError('Phone required to redeem rewards');
      const customer = await findOrCreateCustomerByPhone(client, phone, customer_name);
      await redeemDigitalPoints(
        client,
        customer,
        redeemedPoints,
        `Checkout redeem · ${redeemedPoints} pts`
      );
    }

    const orderNumber = await nextDigitalOrderNumber(client);
    const itemCount = normalized.reduce((s, l) => s + Number(l.quantity || 0), 0);
    const inserted = await client.query(
      `INSERT INTO digital_menu_orders (
         order_number, table_number, dining_type, payment_method,
         customer_phone, customer_name, subtotal, tax_amount, tax_rate, total,
         items_json, notes, status, discount_amount, reward_points_redeemed,
         source, item_count
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,'pending',$13,$14,'digital_menu',$15)
       RETURNING *`,
      [
        orderNumber,
        tableNumber,
        diningType,
        String(payment_method || 'counter'),
        phone,
        customer_name || null,
        subtotal,
        taxAmount,
        taxRate,
        total,
        JSON.stringify(normalized),
        notes || null,
        discountAmount,
        redeemedPoints,
        itemCount,
      ]
    );
    await client.query('COMMIT');
    res.status(201).json({
      success: true,
      message: 'Order placed',
      data: {
        ...inserted.rows[0],
        items: normalized,
        est_time: '15–25 minutes',
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const publicServiceRequest = asyncHandler(async (req, res) => {
  await ensureDigitalMenuSchema();
  await ensureDefaultTables();
  const typeRaw = String(req.body?.type || req.body?.request_type || '').toLowerCase();
  const requestType =
    typeRaw === 'request_bill' || typeRaw === 'bill' ? 'request_bill' : 'call_waiter';
  const tableNumber =
    req.body?.table_number != null && req.body?.table_number !== ''
      ? Number(req.body.table_number)
      : req.body?.table != null && req.body?.table !== ''
        ? Number(req.body.table)
        : null;

  const inserted = await pool.query(
    `INSERT INTO digital_service_requests (request_type, table_number, notes, status)
     VALUES ($1,$2,$3,'pending')
     RETURNING *`,
    [requestType, Number.isFinite(tableNumber) ? tableNumber : null, req.body?.notes || null]
  );

  res.status(201).json({
    success: true,
    message: requestType === 'request_bill' ? 'Bill requested' : 'Waiter notified',
    data: inserted.rows[0],
  });
});

const publicJoinRewards = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  if (!phone || phone.replace(/\D/g, '').length < 10) {
    throw new AppError('Enter a valid Pakistani mobile number');
  }
  const name = req.body?.name ? String(req.body.name).trim() : null;
  const existing = await getCustomerByPhone(phone);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let customer = await findOrCreateCustomerByPhone(client, phone, name);
    const isNew = !existing;
    if (isNew) {
      customer = await creditDigitalWelcome(client, customer);
    }
    await client.query('COMMIT');
    res.status(isNew ? 201 : 200).json({
      success: true,
      message: isNew ? 'Welcome to MOCCA Rewards' : 'Rewards account loaded',
      data: {
        phone: customer.phone || phone,
        customer_id: customer.id,
        reward_points: customer.reward_points ?? customer.loyalty_points ?? 0,
        welcome_bonus: isNew ? DIGITAL_WELCOME_POINTS : 0,
        createdAt: customer.created_at || new Date().toISOString(),
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const publicLookupRewards = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.query?.phone || req.body?.phone);
  if (!phone) throw new AppError('Phone is required');
  const customer = await getCustomerByPhone(phone);
  if (!customer) {
    return res.json({ success: true, data: null });
  }
  res.json({
    success: true,
    data: {
      phone: customer.phone || phone,
      customer_id: customer.id,
      reward_points: customer.reward_points ?? customer.loyalty_points ?? 0,
      name: customer.name || null,
    },
  });
});

const publicRewardsHistory = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.query?.phone || req.body?.phone);
  if (!phone) throw new AppError('Phone is required');
  const customer = await getCustomerByPhone(phone);
  if (!customer) throw new AppError('Rewards account not found', 404);
  const txs = await pool.query(
    `SELECT id, points, balance_after, transaction_type, reason, created_at
     FROM reward_transactions
     WHERE customer_id = $1 OR LOWER(TRIM(customer_phone)) = LOWER(TRIM($2))
     ORDER BY created_at DESC
     LIMIT 100`,
    [customer.id, phone]
  );
  res.json({
    success: true,
    data: {
      member: {
        phone: customer.phone || phone,
        customer_id: customer.id,
        reward_points: customer.reward_points ?? customer.loyalty_points ?? 0,
      },
      transactions: txs.rows,
    },
  });
});

/** Cashier inbox: unacknowledged digital orders + waiter/bill requests */
const inbox = asyncHandler(async (req, res) => {
  await ensureDigitalMenuSchema();
  const since = req.query.since ? new Date(req.query.since) : null;
  const params = [];
  let orderClause = `acknowledged_at IS NULL AND status IN ('pending','seen') AND pos_order_id IS NULL`;
  let reqClause = `status = 'pending'`;
  if (since && !Number.isNaN(since.getTime())) {
    params.push(since.toISOString());
    orderClause += ` AND created_at >= $${params.length}`;
    reqClause += ` AND created_at >= $${params.length}`;
  }

  const orders = await pool.query(
    `SELECT * FROM digital_menu_orders
     WHERE ${orderClause}
     ORDER BY created_at DESC
     LIMIT 50`,
    params
  );
  const openOrders = await pool.query(
    `SELECT * FROM digital_menu_orders
     WHERE pos_order_id IS NULL AND status IN ('pending','seen')
     ORDER BY created_at DESC
     LIMIT 30`
  );
  const requests = await pool.query(
    `SELECT * FROM digital_service_requests
     WHERE ${reqClause}
     ORDER BY created_at DESC
     LIMIT 50`,
    params
  );

  res.json({
    success: true,
    data: {
      orders: orders.rows,
      open_orders: openOrders.rows,
      service_requests: requests.rows,
      pending_orders: orders.rows.length,
      pending_requests: requests.rows.filter((r) => r.status === 'pending').length,
    },
  });
});

/** Acknowledge popup only — does NOT earn rewards or convert to POS sale */
const markInboxSeen = asyncHandler(async (req, res) => {
  await ensureDigitalMenuSchema();
  const { order_ids = [], request_ids = [] } = req.body || {};
  if (Array.isArray(order_ids) && order_ids.length) {
    await pool.query(
      `UPDATE digital_menu_orders
       SET status = CASE WHEN status = 'pending' THEN 'seen' ELSE status END,
           seen_at = COALESCE(seen_at, NOW()),
           acknowledged_at = COALESCE(acknowledged_at, NOW()),
           updated_at = NOW()
       WHERE id = ANY($1::uuid[]) AND pos_order_id IS NULL`,
      [order_ids]
    );
  }
  if (Array.isArray(request_ids) && request_ids.length) {
    await pool.query(
      `UPDATE digital_service_requests
       SET status = 'seen', seen_at = COALESCE(seen_at, NOW())
       WHERE id = ANY($1::uuid[]) AND status = 'pending'`,
      [request_ids]
    );
  }
  res.json({ success: true });
});

const getDigitalOrder = asyncHandler(async (req, res) => {
  await ensureDigitalMenuSchema();
  const result = await pool.query(`SELECT * FROM digital_menu_orders WHERE id = $1`, [
    req.params.id,
  ]);
  if (!result.rows[0]) throw new AppError('Digital order not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

/** Link guest digital order after cashier completes the POS sale; credit earn points once */
async function linkDigitalOrderToPos(client, digitalOrderId, posOrderId) {
  if (!digitalOrderId || !posOrderId) return null;
  const existing = await client.query(
    `SELECT * FROM digital_menu_orders WHERE id = $1 FOR UPDATE`,
    [digitalOrderId]
  );
  const row = existing.rows[0];
  if (!row) return null;
  if (row.pos_order_id) return row;
  await client.query(
    `UPDATE digital_menu_orders
     SET pos_order_id = $1,
         status = 'accepted',
         acknowledged_at = COALESCE(acknowledged_at, NOW()),
         seen_at = COALESCE(seen_at, NOW()),
         updated_at = NOW()
     WHERE id = $2`,
    [posOrderId, digitalOrderId]
  );
  const refreshed = await client.query(`SELECT * FROM digital_menu_orders WHERE id = $1`, [
    digitalOrderId,
  ]);
  await earnDigitalOrderPoints(client, refreshed.rows[0]);
  return refreshed.rows[0];
}

module.exports = {
  publicGetByTable,
  publicPlaceOrder,
  publicServiceRequest,
  publicJoinRewards,
  publicLookupRewards,
  publicRewardsHistory,
  inbox,
  markInboxSeen,
  getDigitalOrder,
  linkDigitalOrderToPos,
  ensureDigitalMenuSchema,
};
