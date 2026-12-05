const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');
const { roundMoney: money } = require('../utils/money');
const { taxRateForPayment } = require('../utils/tax');
const { getOpenShift } = require('./shiftsController');
const { submitOrderToSrb } = require('../services/srbService');
const {
  findOrCreateCustomerByPhone,
  rewardDiscountForRedeem,
  applyRewardEarn,
  applyRewardRedeem,
  normalizePhone,
} = require('../services/rewards');
const { applyRecipeDeductions, restoreRecipeStock } = require('../services/recipeStock');

async function nextOrderNumber(client) {
  // Pakistan business date + next sequence in one round-trip.
  const res = await client.query(
    `WITH day AS (
       SELECT to_char((NOW() AT TIME ZONE 'Asia/Karachi')::date, 'YYYYMMDD') AS d
     )
     SELECT day.d AS d,
            COALESCE(
              MAX(NULLIF(split_part(o.order_number, '-', 2), '')::int),
              0
            )::int AS max_n
     FROM day
     LEFT JOIN orders o ON o.order_number LIKE ('M' || day.d || '-%')
     GROUP BY day.d`
  );
  const prefix = `M${res.rows[0].d}`;
  return `${prefix}-${String(Number(res.rows[0].max_n) + 1).padStart(4, '0')}`;
}

const list = asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const params = [];
  const clauses = [];

  const includeDeleted =
    req.user.role === 'admin' && String(req.query.include_deleted || '') === 'true';
  if (!includeDeleted) {
    clauses.push('o.deleted_at IS NULL');
  }

  if (req.query.from) {
    params.push(req.query.from);
    clauses.push(`o.created_at >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    clauses.push(`o.created_at <= $${params.length}`);
  }
  if (req.user.role === 'cashier') {
    params.push(req.user.id);
    clauses.push(`o.cashier_id = $${params.length}`);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  params.push(limit);

  const result = await pool.query(
    `SELECT o.*,
            s.name AS cashier_name,
            COALESCE(NULLIF(o.customer_name, ''), c.name) AS customer_name,
            b.name AS branch_name
     FROM orders o
     LEFT JOIN staff s ON s.id = o.cashier_id
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN branches b ON b.id = o.branch_id
     ${where}
     ORDER BY o.created_at DESC
     LIMIT $${params.length}`,
    params
  );
  res.json({ success: true, data: result.rows });
});

const getOne = asyncHandler(async (req, res) => {
  const includeDeleted =
    req.user.role === 'admin' && String(req.query.include_deleted || '') === 'true';

  const orderRes = await pool.query(
    `SELECT o.*,
            s.name AS cashier_name,
            COALESCE(NULLIF(o.customer_name, ''), c.name) AS customer_name,
            b.name AS branch_name
     FROM orders o
     LEFT JOIN staff s ON s.id = o.cashier_id
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN branches b ON b.id = o.branch_id
     WHERE o.id = $1
       AND ($2::boolean OR o.deleted_at IS NULL)`,
    [req.params.id, includeDeleted]
  );
  if (!orderRes.rows[0]) throw new AppError('Order not found', 404);

  const items = await pool.query(
    `SELECT * FROM order_items WHERE order_id = $1 ORDER BY item_name`,
    [req.params.id]
  );

  res.json({
    success: true,
    data: { ...orderRes.rows[0], items: items.rows },
  });
});

const create = asyncHandler(async (req, res) => {
  const {
    items,
    customer_id = null,
    customer_name = null,
    customer_phone = null,
    discount_amount = 0,
    discount_percent = 0,
    payment_method = 'cash',
    amount_paid = 0,
    notes = null,
    tax_rate: bodyTaxRate,
    client_request_id = null,
    redeem_rewards = false,
    reward_offer_id = null,
    digital_order_id = null,
    order_type = null,
    table_number = null,
    source = null,
  } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('Order must include at least one item');
  }

  if (String(payment_method || '').toLowerCase() === 'mobile') {
    throw new AppError('Mobile payment method is not supported');
  }

  // Ensure optional digital-menu link columns exist (additive, idempotent).
  try {
    const { ensureDigitalMenuSchema } = require('./digitalMenuController');
    await ensureDigitalMenuSchema();
  } catch {
    await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS source VARCHAR(40)`);
  }

  if (client_request_id) {
    const existing = await pool.query(
      `SELECT o.*,
              s.name AS cashier_name,
              COALESCE(NULLIF(o.customer_name, ''), c.name) AS customer_name
       FROM orders o
       LEFT JOIN staff s ON s.id = o.cashier_id
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE o.client_request_id = $1
       LIMIT 1`,
      [String(client_request_id)]
    );
    if (existing.rows[0]) {
      const orderItems = await pool.query(
        `SELECT * FROM order_items WHERE order_id = $1 ORDER BY item_name`,
        [existing.rows[0].id]
      );
      return res.json({
        success: true,
        message: 'Order already completed',
        duplicate: true,
        data: { ...existing.rows[0], items: orderItems.rows },
        printer: null,
      });
    }
  }

  // Sales tax is determined by payment method (cash 16%, card 8%).
  const taxRate = taxRateForPayment(payment_method);
  void bodyTaxRate;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const activeShift = await getOpenShift(req.user.id, client);
    if (!activeShift) {
      throw new AppError('Please Open Shift before taking orders', 400);
    }

    let resolvedCustomer = null;
    let resolvedCustomerId = customer_id || null;
    let resolvedCustomerName = customer_name ? String(customer_name).trim() : '';
    const phone = normalizePhone(customer_phone);

    if (phone) {
      resolvedCustomer = await findOrCreateCustomerByPhone(
        client,
        phone,
        resolvedCustomerName || null
      );
      resolvedCustomerId = resolvedCustomer.id;
      resolvedCustomerName = resolvedCustomer.name;
    } else if (resolvedCustomerId) {
      const linked = await client.query('SELECT * FROM customers WHERE id = $1', [
        resolvedCustomerId,
      ]);
      if (!linked.rows[0]) throw new AppError('Customer not found', 404);
      resolvedCustomer = linked.rows[0];
      if (!resolvedCustomerName) resolvedCustomerName = linked.rows[0].name;
    } else if (resolvedCustomerName) {
      const existingCustomer = await client.query(
        `SELECT * FROM customers
         WHERE LOWER(name) = LOWER($1)
         ORDER BY updated_at DESC
         LIMIT 1`,
        [resolvedCustomerName]
      );
      if (existingCustomer.rows[0]) {
        resolvedCustomer = existingCustomer.rows[0];
        resolvedCustomerId = existingCustomer.rows[0].id;
        resolvedCustomerName = existingCustomer.rows[0].name;
      } else {
        const createdCustomer = await client.query(
          `INSERT INTO customers (name) VALUES ($1) RETURNING *`,
          [resolvedCustomerName]
        );
        resolvedCustomer = createdCustomer.rows[0];
        resolvedCustomerId = createdCustomer.rows[0].id;
        resolvedCustomerName = createdCustomer.rows[0].name;
      }
    } else {
      resolvedCustomerName = null;
    }

    let subtotal = 0;
    const normalized = [];

    // Batch-load + lock all menu rows (and sizes) to cut Neon round-trips.
    const menuIds = [...new Set(items.map((l) => l.menu_item_id).filter(Boolean))];
    const menuRes = await client.query(
      `SELECT m.*, COALESCE(i.quantity, 0) AS stock_quantity
       FROM menu_items m
       LEFT JOIN inventory i ON i.menu_item_id = m.id
       WHERE m.id = ANY($1::uuid[]) AND m.is_active = TRUE
       FOR UPDATE OF m`,
      [menuIds]
    );
    const menuById = new Map(menuRes.rows.map((row) => [row.id, row]));

    const sizesRes = menuIds.length
      ? await client.query(
          `SELECT * FROM menu_item_sizes
           WHERE menu_item_id = ANY($1::uuid[]) AND is_active = TRUE
           ORDER BY sort_order, price`,
          [menuIds]
        )
      : { rows: [] };
    const sizesByMenu = new Map();
    for (const row of sizesRes.rows) {
      if (!sizesByMenu.has(row.menu_item_id)) sizesByMenu.set(row.menu_item_id, []);
      sizesByMenu.get(row.menu_item_id).push(row);
    }

    // Aggregate requested qty per menu item for stock checks
    const requestedByMenu = new Map();
    for (const line of items) {
      const qty = Number(line.quantity);
      if (!qty || qty <= 0) throw new AppError('Invalid quantity on order line');
      requestedByMenu.set(
        line.menu_item_id,
        (requestedByMenu.get(line.menu_item_id) || 0) + qty
      );
    }

    for (const [menuItemId, totalQty] of requestedByMenu.entries()) {
      const menu = menuById.get(menuItemId);
      if (!menu) throw new AppError(`Menu item not found: ${menuItemId}`);
      if (menu.track_inventory && Number(menu.stock_quantity) < totalQty) {
        throw new AppError(
          `Insufficient stock for ${menu.name}. Available: ${menu.stock_quantity}`
        );
      }
    }

    for (const line of items) {
      const menu = menuById.get(line.menu_item_id);
      if (!menu) throw new AppError(`Menu item not found: ${line.menu_item_id}`);

      const qty = Number(line.quantity);
      const sizeRows = sizesByMenu.get(menu.id) || [];

      let size = null;
      let unitPrice = Number(menu.price);

      if (sizeRows.length) {
        if (line.size_id) {
          size = sizeRows.find((s) => s.id === line.size_id);
        } else if (line.size_name) {
          size = sizeRows.find(
            (s) => s.size_name.toLowerCase() === String(line.size_name).toLowerCase()
          );
        } else if (sizeRows.length === 1) {
          size = sizeRows[0];
        }
        // Multi-size: never invent a default — POS must send the chosen size.
        if (!size) throw new AppError(`Please select a size for ${menu.name}`);
        unitPrice = Number(size.price);
      }

      const lineTotal = money(unitPrice * qty);
      subtotal = money(subtotal + lineTotal);
      normalized.push({
        menu,
        size,
        sizeCount: sizeRows.length,
        qty,
        unitPrice,
        lineTotal,
        notes: line.notes || null,
      });
    }

    let discount = money(Number(discount_amount) || 0);
    const discountPct = Number(discount_percent) || 0;
    if (discountPct > 0) {
      discount = money(discount + (subtotal * discountPct) / 100);
    }
    if (discount > subtotal) discount = subtotal;

    const afterManualDiscount = money(subtotal - discount);
    let rewardDiscountAmount = 0;
    let selectedOffer = null;
    const wantsRedeem = Boolean(redeem_rewards || reward_offer_id);
    if (wantsRedeem) {
      if (!resolvedCustomer || !phone) {
        throw new AppError('Phone number is required to redeem reward points');
      }
      if (reward_offer_id) {
        try {
          const { ensureOffersTable } = require('./rewardOffersController');
          await ensureOffersTable();
        } catch {
          /* table ensure best-effort */
        }
        const offerRes = await client.query(
          `SELECT * FROM reward_offers WHERE id = $1 AND is_active = TRUE`,
          [reward_offer_id]
        );
        selectedOffer = offerRes.rows[0] || null;
        if (!selectedOffer) throw new AppError('Selected reward offer is not available');
      }
      const bal = Number(resolvedCustomer.reward_points || resolvedCustomer.loyalty_points || 0);
      const needed = Number(selectedOffer?.points_required || 10);
      if (bal < needed) {
        throw new AppError(`Not enough reward points to redeem (need ${needed})`);
      }
      rewardDiscountAmount = rewardDiscountForRedeem(
        afterManualDiscount,
        true,
        selectedOffer
      ).amount;
    }

    const taxable = money(Math.max(0, afterManualDiscount - rewardDiscountAmount));
    const taxAmount = money(taxable * taxRate);
    const total = money(taxable + taxAmount);
    const paid = money(Number(amount_paid) || total);
    if (paid < total) throw new AppError('Amount paid is less than total');
    const changeDue = money(paid - total);
    const totalDiscountStored = money(discount + rewardDiscountAmount);

    // Retry insert if another concurrent checkout claimed the same invoice number.
    let order = null;
    for (let attempt = 0; attempt < 5 && !order; attempt += 1) {
      const orderNumber = await nextOrderNumber(client);
      try {
        const resolvedOrderType =
          String(order_type || '').toLowerCase() === 'dine_in' ||
          String(order_type || '').toLowerCase() === 'dine-in'
            ? 'dine_in'
            : String(order_type || '').toLowerCase() === 'delivery'
              ? 'delivery'
              : 'takeaway';
        const resolvedTable =
          table_number != null && table_number !== '' && Number.isFinite(Number(table_number))
            ? Number(table_number)
            : null;
        const resolvedSource = digital_order_id
          ? 'digital_menu'
          : source
            ? String(source)
            : null;

        const orderRes = await client.query(
          `INSERT INTO orders (
             order_number, branch_id, cashier_id, customer_id, customer_name, customer_phone, shift_id,
             subtotal, discount_amount, discount_percent, tax_amount, tax_rate,
             total, payment_method, amount_paid, change_due, status, notes, client_request_id,
             reward_discount_amount, order_type, table_number, source
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'completed',$17,$18,$19,$20,$21,$22)
           RETURNING *`,
          [
            orderNumber,
            req.user.branchId || null,
            req.user.id,
            resolvedCustomerId,
            resolvedCustomerName,
            phone || null,
            activeShift.id,
            subtotal,
            totalDiscountStored,
            discountPct,
            taxAmount,
            taxRate,
            total,
            payment_method,
            paid,
            changeDue,
            notes,
            client_request_id ? String(client_request_id) : null,
            rewardDiscountAmount,
            resolvedOrderType,
            resolvedTable,
            resolvedSource,
          ]
        );
        order = orderRes.rows[0];
      } catch (insertErr) {
        if (insertErr.code === '23505' && /order_number/i.test(insertErr.constraint || '')) {
          continue;
        }
        throw insertErr;
      }
    }
    if (!order) {
      throw new AppError('Could not allocate a unique order number. Please retry.', 409);
    }
    const savedItems = [];

    if (wantsRedeem && resolvedCustomer) {
      await applyRewardRedeem(client, {
        customer: resolvedCustomer,
        orderId: order.id,
        createdBy: req.user.id,
        discountAmount: rewardDiscountAmount,
        offer: selectedOffer,
      });
      const refreshed = await client.query('SELECT * FROM customers WHERE id = $1', [
        resolvedCustomer.id,
      ]);
      resolvedCustomer = refreshed.rows[0] || resolvedCustomer;
    }

    if (normalized.length) {
      const valueSql = [];
      const params = [];
      let p = 1;
      for (const line of normalized) {
        // Append "(Size)" only when the item has multiple configured sizes.
        const displayName =
          line.sizeCount >= 2 && line.size?.size_name
            ? `${line.menu.name} (${line.size.size_name})`
            : line.menu.name;
        valueSql.push(
          `($${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++})`
        );
        params.push(
          order.id,
          line.menu.id,
          displayName,
          line.unitPrice,
          line.qty,
          line.lineTotal,
          line.notes,
          line.size?.id || null,
          line.size?.size_name || null
        );
      }
      const itemRes = await client.query(
        `INSERT INTO order_items
          (order_id, menu_item_id, item_name, unit_price, quantity, line_total, notes, size_id, size_name)
         VALUES ${valueSql.join(',')}
         RETURNING *`,
        params
      );
      savedItems.push(...itemRes.rows);
    }

    const recipeResult = await applyRecipeDeductions(client, {
      orderId: order.id,
      lines: normalized.map((l) => ({ menuItemId: l.menu.id, quantity: l.qty })),
      createdBy: req.user.id,
    });

    // Aggregate finished-goods deductions (skip recipe-handled items)
    const finishedDeduct = new Map();
    for (const line of normalized) {
      if (recipeResult.appliedMenuItemIds.has(line.menu.id)) continue;
      if (!line.menu.track_inventory) continue;
      finishedDeduct.set(
        line.menu.id,
        (finishedDeduct.get(line.menu.id) || 0) + Number(line.qty)
      );
    }
    for (const [menuItemId, qty] of finishedDeduct.entries()) {
      await client.query(
        `UPDATE inventory
         SET quantity = quantity - $1, updated_at = NOW()
         WHERE menu_item_id = $2`,
        [qty, menuItemId]
      );
      await client.query(
        `INSERT INTO inventory_transactions (menu_item_id, change_qty, reason, reference_id, created_by)
         VALUES ($1, $2, 'sale', $3, $4)`,
        [menuItemId, -qty, order.id, req.user.id]
      );
    }

    if (resolvedCustomer && phone && order.status === 'completed') {
      const earned = await applyRewardEarn(client, {
        customer: resolvedCustomer,
        orderId: order.id,
        createdBy: req.user.id,
      });
      if (earned?.points) {
        order.reward_points_earned = earned.points;
        const freshOrder = await client.query(`SELECT * FROM orders WHERE id = $1`, [order.id]);
        if (freshOrder.rows[0]) order = freshOrder.rows[0];
      }
    }

    if (digital_order_id) {
      try {
        const { linkDigitalOrderToPos, ensureDigitalMenuSchema } = require('./digitalMenuController');
        await ensureDigitalMenuSchema();
        await linkDigitalOrderToPos(client, digital_order_id, order.id);
      } catch (linkErr) {
        // Do not fail the sale if linking the guest ticket fails.
        console.error('digital order link failed', linkErr.message);
      }
    }

    await client.query('COMMIT');

    const stockWarnings = recipeResult.warnings || [];

    // Printer config is already on the POS client — skip extra DB round-trip.
    res.status(201).json({
      success: true,
      message: 'Order completed',
      duplicate: false,
      data: {
        ...order,
        customer_name: resolvedCustomerName || order.customer_name || null,
        customer_phone: phone || order.customer_phone || null,
        items: savedItems,
      },
      printer: null,
      srb: { status: 'pending' },
      stock_warnings: stockWarnings,
    });

    // SRB after response — never blocks checkout; failures are logged only.
    setImmediate(() => {
      submitOrderToSrb({
        ...order,
        customer_name: resolvedCustomerName || order.customer_name || null,
      }).catch(() => {});
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505' && client_request_id) {
      const existing = await pool.query(
        `SELECT * FROM orders WHERE client_request_id = $1 LIMIT 1`,
        [String(client_request_id)]
      );
      if (existing.rows[0]) {
        const orderItems = await pool.query(
          `SELECT * FROM order_items WHERE order_id = $1 ORDER BY item_name`,
          [existing.rows[0].id]
        );
        // Idempotent: return existing SRB fields; do not block if invoice already exists.
        const srbResult = {
          duplicate: true,
          status: existing.rows[0].srb_invoice_id
            ? existing.rows[0].srb_status || 'submitted'
            : 'pending',
          srb_invoice_id: existing.rows[0].srb_invoice_id || null,
          qr_code_link: existing.rows[0].srb_qr_code_link || null,
        };
        if (!existing.rows[0].srb_invoice_id) {
          setImmediate(() => {
            submitOrderToSrb(existing.rows[0]).catch(() => {});
          });
        }
        return res.json({
          success: true,
          message: 'Order already completed',
          duplicate: true,
          data: {
            ...existing.rows[0],
            items: orderItems.rows,
          },
          srb: srbResult,
        });
      }
    }
    throw err;
  } finally {
    client.release();
  }
});

/**
 * Reverse finished-goods stock, recipe stock, and reward earn/redeem for an order.
 * Shared by cancel and admin soft-delete.
 */
async function reverseStockAndRewards(client, order, userId, label = 'cancelled order') {
  const txns = await client.query(
    `SELECT * FROM inventory_transactions
     WHERE reference_id = $1 AND reason = 'sale'`,
    [order.id]
  );
  for (const t of txns.rows) {
    const restore = Math.abs(Number(t.change_qty));
    await client.query(
      `UPDATE inventory SET quantity = quantity + $1, updated_at = NOW()
       WHERE menu_item_id = $2`,
      [restore, t.menu_item_id]
    );
    await client.query(
      `INSERT INTO inventory_transactions (menu_item_id, change_qty, reason, reference_id, created_by)
       VALUES ($1, $2, 'return', $3, $4)`,
      [t.menu_item_id, restore, order.id, userId]
    );
  }

  await restoreRecipeStock(client, { orderId: order.id, createdBy: userId });

  const earn = await client.query(
    `SELECT * FROM reward_transactions WHERE order_id = $1 AND transaction_type = 'earn' LIMIT 1`,
    [order.id]
  );
  if (earn.rows[0] && earn.rows[0].customer_id) {
    const pts = Number(earn.rows[0].points);
    const updated = await client.query(
      `UPDATE customers
       SET reward_points = GREATEST(0, COALESCE(reward_points,0) - $1),
           loyalty_points = GREATEST(0, COALESCE(loyalty_points,0) - $1),
           updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [pts, earn.rows[0].customer_id]
    );
    await client.query(
      `INSERT INTO reward_transactions
        (customer_id, customer_phone, order_id, points, balance_after, transaction_type, reason, created_by)
       VALUES ($1,$2,$3,$4,$5,'refund',$6,$7)`,
      [
        earn.rows[0].customer_id,
        earn.rows[0].customer_phone,
        order.id,
        -pts,
        updated.rows[0]?.reward_points || 0,
        `Points reversed for ${label}`,
        userId,
      ]
    );
  }

  const redeem = await client.query(
    `SELECT * FROM reward_transactions WHERE order_id = $1 AND transaction_type = 'redeem' LIMIT 1`,
    [order.id]
  );
  if (redeem.rows[0] && redeem.rows[0].customer_id) {
    const pts = Math.abs(Number(redeem.rows[0].points));
    const updated = await client.query(
      `UPDATE customers
       SET reward_points = COALESCE(reward_points,0) + $1,
           loyalty_points = COALESCE(loyalty_points,0) + $1,
           updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [pts, redeem.rows[0].customer_id]
    );
    await client.query(
      `INSERT INTO reward_transactions
        (customer_id, customer_phone, order_id, points, balance_after, transaction_type, reason, created_by)
       VALUES ($1,$2,$3,$4,$5,'refund',$6,$7)`,
      [
        redeem.rows[0].customer_id,
        redeem.rows[0].customer_phone,
        order.id,
        pts,
        updated.rows[0]?.reward_points || 0,
        `Redeemed points restored for ${label}`,
        userId,
      ]
    );
  }
}

const cancel = asyncHandler(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orderRes = await client.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [
      req.params.id,
    ]);
    const order = orderRes.rows[0];
    if (!order) throw new AppError('Order not found', 404);
    if (order.deleted_at) {
      throw new AppError('Order has been deleted', 400);
    }
    if (order.status === 'cancelled' || order.status === 'void') {
      throw new AppError('Order is already cancelled', 400);
    }

    await client.query(
      `UPDATE orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
      [order.id]
    );

    await reverseStockAndRewards(client, order, req.user.id, 'cancelled order');

    await client.query('COMMIT');
    res.json({ success: true, message: 'Order cancelled and stock restored', data: { id: order.id } });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const adminList = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
  const offset = (page - 1) * limit;
  const params = [];
  const clauses = ['o.deleted_at IS NULL'];

  if (req.query.search) {
    const q = `%${String(req.query.search).trim()}%`;
    params.push(q);
    clauses.push(
      `(o.order_number ILIKE $${params.length}
        OR COALESCE(o.customer_phone, '') ILIKE $${params.length}
        OR COALESCE(o.customer_name, '') ILIKE $${params.length}
        OR COALESCE(c.name, '') ILIKE $${params.length})`
    );
  }
  if (req.query.from) {
    params.push(req.query.from);
    clauses.push(`o.created_at >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    clauses.push(`o.created_at <= $${params.length}`);
  }
  if (req.query.status) {
    params.push(String(req.query.status).toLowerCase());
    clauses.push(`LOWER(o.status) = $${params.length}`);
  }
  if (req.query.payment_method) {
    params.push(String(req.query.payment_method).toLowerCase());
    clauses.push(`LOWER(TRIM(o.payment_method)) = $${params.length}`);
  }

  const sortKey = String(req.query.sort || 'date').toLowerCase();
  const sortDir = String(req.query.dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const orderBy =
    sortKey === 'amount'
      ? `o.total ${sortDir}, o.created_at DESC`
      : `o.created_at ${sortDir}`;

  const where = `WHERE ${clauses.join(' AND ')}`;

  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM orders o
     LEFT JOIN customers c ON c.id = o.customer_id
     ${where}`,
    params
  );
  const total = countRes.rows[0]?.total || 0;

  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const result = await pool.query(
    `SELECT o.*,
            s.name AS cashier_name,
            COALESCE(NULLIF(o.customer_name, ''), c.name) AS customer_name,
            b.name AS branch_name,
            (
              SELECT COALESCE(
                json_agg(
                  json_build_object(
                    'id', oi.id,
                    'item_name', oi.item_name,
                    'quantity', oi.quantity,
                    'unit_price', oi.unit_price,
                    'line_total', oi.line_total,
                    'size_name', oi.size_name
                  )
                  ORDER BY oi.item_name
                ),
                '[]'::json
              )
              FROM order_items oi
              WHERE oi.order_id = o.id
            ) AS items_summary
     FROM orders o
     LEFT JOIN staff s ON s.id = o.cashier_id
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN branches b ON b.id = o.branch_id
     ${where}
     ORDER BY ${orderBy}
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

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

const adminGetOne = asyncHandler(async (req, res) => {
  const orderRes = await pool.query(
    `SELECT o.*,
            s.name AS cashier_name,
            COALESCE(NULLIF(o.customer_name, ''), c.name) AS customer_name,
            b.name AS branch_name,
            del.name AS deleted_by_name
     FROM orders o
     LEFT JOIN staff s ON s.id = o.cashier_id
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN branches b ON b.id = o.branch_id
     LEFT JOIN staff del ON del.id = o.deleted_by
     WHERE o.id = $1
       AND o.deleted_at IS NULL`,
    [req.params.id]
  );
  if (!orderRes.rows[0]) throw new AppError('Order not found', 404);

  const items = await pool.query(
    `SELECT * FROM order_items WHERE order_id = $1 ORDER BY item_name`,
    [req.params.id]
  );

  res.json({
    success: true,
    data: { ...orderRes.rows[0], items: items.rows },
  });
});

const adminSoftDelete = asyncHandler(async (req, res) => {
  const reason = String(req.body?.reason || '').trim();
  if (!reason) throw new AppError('Delete reason is required', 400);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const orderRes = await client.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [
      req.params.id,
    ]);
    const order = orderRes.rows[0];
    if (!order) throw new AppError('Order not found', 404);
    if (order.deleted_at) {
      throw new AppError('Order is already deleted', 400);
    }

    const itemsRes = await client.query(
      `SELECT * FROM order_items WHERE order_id = $1 ORDER BY item_name`,
      [order.id]
    );

    // Only reverse stock/rewards for completed sales (cancelled already reversed).
    if (order.status === 'completed') {
      await reverseStockAndRewards(client, order, req.user.id, 'deleted order');
    }

    await client.query(
      `UPDATE orders
       SET deleted_at = NOW(),
           deleted_by = $2,
           delete_reason = $3,
           status = 'deleted',
           updated_at = NOW()
       WHERE id = $1`,
      [order.id, req.user.id, reason]
    );

    await client.query(
      `INSERT INTO order_deletion_audit
         (order_id, order_number, deleted_by, deleted_at, reason, snapshot)
       VALUES ($1, $2, $3, NOW(), $4, $5::jsonb)`,
      [
        order.id,
        order.order_number,
        req.user.id,
        reason,
        JSON.stringify({
          order,
          items: itemsRes.rows,
        }),
      ]
    );

    await client.query('COMMIT');
    res.json({
      success: true,
      message: 'Order soft-deleted',
      data: { id: order.id, order_number: order.order_number },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

module.exports = {
  list,
  getOne,
  create,
  cancel,
  adminList,
  adminGetOne,
  adminSoftDelete,
};
