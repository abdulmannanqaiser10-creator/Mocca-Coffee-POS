const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');
const { roundMoney: money } = require('../utils/money');
const { taxRateForPayment } = require('../utils/tax');
const { getOpenShift } = require('./shiftsController');
const { notifyOwnerSale } = require('../services/ownerNotify');
const { submitOrderToSrb } = require('../services/srbService');

async function nextOrderNumber(client) {
  // Pakistan business date keeps invoice prefixes aligned with store day.
  const dayRes = await client.query(
    `SELECT to_char((NOW() AT TIME ZONE 'Asia/Karachi')::date, 'YYYYMMDD') AS d`
  );
  const prefix = `M${dayRes.rows[0].d}`;
  // Use MAX(seq), not COUNT(*), so deleted/failed gaps cannot reuse numbers.
  const res = await client.query(
    `SELECT COALESCE(
       MAX(NULLIF(split_part(order_number, '-', 2), '')::int),
       0
     )::int AS max_n
     FROM orders
     WHERE order_number LIKE $1`,
    [`${prefix}-%`]
  );
  return `${prefix}-${String(Number(res.rows[0].max_n) + 1).padStart(4, '0')}`;
}

const list = asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const params = [];
  const clauses = [];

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
  const orderRes = await pool.query(
    `SELECT o.*,
            s.name AS cashier_name,
            COALESCE(NULLIF(o.customer_name, ''), c.name) AS customer_name,
            b.name AS branch_name
     FROM orders o
     LEFT JOIN staff s ON s.id = o.cashier_id
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN branches b ON b.id = o.branch_id
     WHERE o.id = $1`,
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

const create = asyncHandler(async (req, res) => {
  const {
    items,
    customer_id = null,
    customer_name = null,
    discount_amount = 0,
    discount_percent = 0,
    payment_method = 'cash',
    amount_paid = 0,
    notes = null,
    tax_rate: bodyTaxRate,
    client_request_id = null,
  } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('Order must include at least one item');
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
      const printer = await pool.query(
        `SELECT * FROM printer_settings WHERE is_default = TRUE LIMIT 1`
      );
      return res.json({
        success: true,
        message: 'Order already completed',
        duplicate: true,
        data: { ...existing.rows[0], items: orderItems.rows },
        printer: printer.rows[0] || null,
      });
    }
  }

  // Sales tax is determined by payment method (cash 16%, card 8%).
  const taxRate = taxRateForPayment(payment_method);
  void bodyTaxRate;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let resolvedCustomerId = customer_id || null;
    let resolvedCustomerName = customer_name ? String(customer_name).trim() : '';

    if (resolvedCustomerId) {
      const linked = await client.query('SELECT id, name FROM customers WHERE id = $1', [
        resolvedCustomerId,
      ]);
      if (!linked.rows[0]) throw new AppError('Customer not found', 404);
      if (!resolvedCustomerName) resolvedCustomerName = linked.rows[0].name;
    } else if (resolvedCustomerName) {
      const existingCustomer = await client.query(
        `SELECT id, name FROM customers
         WHERE LOWER(name) = LOWER($1)
         ORDER BY updated_at DESC
         LIMIT 1`,
        [resolvedCustomerName]
      );
      if (existingCustomer.rows[0]) {
        resolvedCustomerId = existingCustomer.rows[0].id;
        resolvedCustomerName = existingCustomer.rows[0].name;
      } else {
        const createdCustomer = await client.query(
          `INSERT INTO customers (name) VALUES ($1) RETURNING id, name`,
          [resolvedCustomerName]
        );
        resolvedCustomerId = createdCustomer.rows[0].id;
        resolvedCustomerName = createdCustomer.rows[0].name;
      }
    } else {
      resolvedCustomerName = null;
    }

    let subtotal = 0;
    const normalized = [];

    for (const line of items) {
      const menuRes = await client.query(
        `SELECT m.*, COALESCE(i.quantity, 0) AS stock_quantity
         FROM menu_items m
         LEFT JOIN inventory i ON i.menu_item_id = m.id
         WHERE m.id = $1 AND m.is_active = TRUE
         FOR UPDATE OF m`,
        [line.menu_item_id]
      );
      const menu = menuRes.rows[0];
      if (!menu) throw new AppError(`Menu item not found: ${line.menu_item_id}`);

      const qty = Number(line.quantity);
      if (!qty || qty <= 0) throw new AppError(`Invalid quantity for ${menu.name}`);

      if (menu.track_inventory && Number(menu.stock_quantity) < qty) {
        throw new AppError(`Insufficient stock for ${menu.name}. Available: ${menu.stock_quantity}`);
      }

      const sizes = await client.query(
        `SELECT * FROM menu_item_sizes WHERE menu_item_id=$1 AND is_active=TRUE ORDER BY sort_order, price`,
        [menu.id]
      );

      let size = null;
      let unitPrice = Number(menu.price);

      if (sizes.rows.length) {
        if (line.size_id) {
          size = sizes.rows.find((s) => s.id === line.size_id);
        } else if (line.size_name) {
          size = sizes.rows.find(
            (s) => s.size_name.toLowerCase() === String(line.size_name).toLowerCase()
          );
        } else if (sizes.rows.length === 1) {
          size = sizes.rows[0];
        }
        if (!size) throw new AppError(`Please select a size for ${menu.name}`);
        unitPrice = Number(size.price);
      }

      const lineTotal = money(unitPrice * qty);
      subtotal = money(subtotal + lineTotal);
      normalized.push({
        menu,
        size,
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

    const taxable = money(subtotal - discount);
    const taxAmount = money(taxable * taxRate);
    const total = money(taxable + taxAmount);
    const paid = money(Number(amount_paid) || total);
    if (paid < total) throw new AppError('Amount paid is less than total');
    const changeDue = money(paid - total);

    const activeShift = await getOpenShift(req.user.id, client);

    // Retry insert if another concurrent checkout claimed the same invoice number.
    let order = null;
    for (let attempt = 0; attempt < 5 && !order; attempt += 1) {
      const orderNumber = await nextOrderNumber(client);
      try {
        const orderRes = await client.query(
          `INSERT INTO orders (
             order_number, branch_id, cashier_id, customer_id, customer_name, shift_id,
             subtotal, discount_amount, discount_percent, tax_amount, tax_rate,
             total, payment_method, amount_paid, change_due, status, notes, client_request_id
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'completed',$16,$17)
           RETURNING *`,
          [
            orderNumber,
            req.user.branchId || null,
            req.user.id,
            resolvedCustomerId,
            resolvedCustomerName,
            activeShift?.id || null,
            subtotal,
            discount,
            discountPct,
            taxAmount,
            taxRate,
            total,
            payment_method,
            paid,
            changeDue,
            notes,
            client_request_id ? String(client_request_id) : null,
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

    for (const line of normalized) {
      const displayName = line.size
        ? `${line.menu.name} (${line.size.size_name})`
        : line.menu.name;
      const itemRes = await client.query(
        `INSERT INTO order_items
          (order_id, menu_item_id, item_name, unit_price, quantity, line_total, notes, size_id, size_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [
          order.id,
          line.menu.id,
          displayName,
          line.unitPrice,
          line.qty,
          line.lineTotal,
          line.notes,
          line.size?.id || null,
          line.size?.size_name || null,
        ]
      );
      savedItems.push(itemRes.rows[0]);

      if (line.menu.track_inventory) {
        await client.query(
          `UPDATE inventory
           SET quantity = quantity - $1, updated_at = NOW()
           WHERE menu_item_id = $2`,
          [line.qty, line.menu.id]
        );
        await client.query(
          `INSERT INTO inventory_transactions (menu_item_id, change_qty, reason, reference_id, created_by)
           VALUES ($1, $2, 'sale', $3, $4)`,
          [line.menu.id, -line.qty, order.id, req.user.id]
        );
      }
    }

    await client.query('COMMIT');

    const printer = await pool.query(
      `SELECT * FROM printer_settings WHERE is_default = TRUE LIMIT 1`
    );

    // SRB submit after commit — never rolls back the sale; failures are logged only.
    let srbResult = { skipped: true, status: 'skipped' };
    try {
      srbResult = await submitOrderToSrb({
        ...order,
        customer_name: resolvedCustomerName || order.customer_name || null,
      });
      if (srbResult?.srb_invoice_id || srbResult?.qr_code_link || srbResult?.status) {
        order = {
          ...order,
          srb_invoice_id: srbResult.srb_invoice_id || order.srb_invoice_id || null,
          srb_qr_code_link: srbResult.qr_code_link || order.srb_qr_code_link || null,
          srb_status: srbResult.status || order.srb_status || null,
        };
      }
    } catch (srbErr) {
      srbResult = {
        success: false,
        status: 'failed',
        message: srbErr.message || 'SRB submission failed',
      };
    }

    // Owner email after successful save (deduped; never blocks/fails the sale).
    const ownerEmail = await notifyOwnerSale(order.id).catch((err) => ({
      success: false,
      error: err.message,
    }));

    res.status(201).json({
      success: true,
      message: 'Order completed',
      duplicate: false,
      data: {
        ...order,
        customer_name: resolvedCustomerName || order.customer_name || null,
        items: savedItems,
      },
      printer: printer.rows[0] || null,
      owner_email: ownerEmail,
      srb: srbResult,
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
        // Idempotent SRB: return existing submission; do not resubmit unless missing.
        let srbResult = {
          duplicate: true,
          status: existing.rows[0].srb_status || 'skipped',
          srb_invoice_id: existing.rows[0].srb_invoice_id || null,
          qr_code_link: existing.rows[0].srb_qr_code_link || null,
        };
        if (!existing.rows[0].srb_invoice_id) {
          srbResult = await submitOrderToSrb(existing.rows[0]).catch((e) => ({
            success: false,
            status: 'failed',
            message: e.message,
          }));
        }
        const ownerEmail = await notifyOwnerSale(existing.rows[0].id).catch((e) => ({
          success: false,
          error: e.message,
        }));
        return res.json({
          success: true,
          message: 'Order already completed',
          duplicate: true,
          data: {
            ...existing.rows[0],
            srb_invoice_id: srbResult.srb_invoice_id || existing.rows[0].srb_invoice_id,
            srb_qr_code_link: srbResult.qr_code_link || existing.rows[0].srb_qr_code_link,
            srb_status: srbResult.status || existing.rows[0].srb_status,
            items: orderItems.rows,
          },
          owner_email: ownerEmail,
          srb: srbResult,
        });
      }
    }
    throw err;
  } finally {
    client.release();
  }
});

module.exports = { list, getOne, create };
