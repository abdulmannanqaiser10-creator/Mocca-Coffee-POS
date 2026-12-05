const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');
const { normalizePhone } = require('../services/rewards');

const summary = asyncHandler(async (req, res) => {
  const customers = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE phone IS NOT NULL AND TRIM(phone) <> '')::int AS customers_with_phone,
       COALESCE(SUM(GREATEST(COALESCE(reward_points, 0), COALESCE(loyalty_points, 0))), 0)::int AS points_available
     FROM customers`
  );

  const tx = await pool.query(
    `SELECT
       COALESCE(SUM(points) FILTER (WHERE points > 0), 0)::int AS points_issued,
       COALESCE(SUM(ABS(points)) FILTER (WHERE points < 0), 0)::int AS points_redeemed
     FROM reward_transactions`
  );

  res.json({
    success: true,
    data: {
      total_customers_with_phone: customers.rows[0].customers_with_phone,
      points_issued: tx.rows[0].points_issued,
      points_redeemed: tx.rows[0].points_redeemed,
      points_available: customers.rows[0].points_available,
    },
  });
});

const customers = asyncHandler(async (req, res) => {
  const search = (req.query.search || '').trim();
  const params = [];
  const clauses = [`c.phone IS NOT NULL`, `TRIM(c.phone) <> ''`];

  if (search) {
    params.push(`%${search}%`);
    clauses.push(
      `(c.name ILIKE $${params.length} OR c.phone ILIKE $${params.length})`
    );
  }
  const where = `WHERE ${clauses.join(' AND ')}`;

  const result = await pool.query(
    `SELECT c.id, c.name, c.phone, c.email,
            GREATEST(COALESCE(c.reward_points, 0), COALESCE(c.loyalty_points, 0))::int AS balance,
            COALESCE((
              SELECT SUM(rt.points)::int FROM reward_transactions rt
              WHERE rt.customer_id = c.id AND rt.points > 0
            ), 0)::int AS earned,
            COALESCE((
              SELECT SUM(ABS(rt.points))::int FROM reward_transactions rt
              WHERE rt.customer_id = c.id AND rt.points < 0
            ), 0)::int AS redeemed
     FROM customers c
     ${where}
     ORDER BY balance DESC, c.name ASC`,
    params
  );

  res.json({ success: true, data: result.rows });
});

const transactions = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const offset = (page - 1) * limit;
  const params = [];
  const clauses = [];

  if (req.query.phone) {
    params.push(normalizePhone(req.query.phone));
    clauses.push(`LOWER(TRIM(rt.customer_phone)) = LOWER(TRIM($${params.length}))`);
  }
  if (req.query.customer_id) {
    params.push(req.query.customer_id);
    clauses.push(`rt.customer_id = $${params.length}`);
  }
  if (req.query.type) {
    params.push(req.query.type);
    clauses.push(`rt.transaction_type = $${params.length}`);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total FROM reward_transactions rt ${where}`,
    params
  );

  params.push(limit, offset);
  const result = await pool.query(
    `SELECT rt.*, c.name AS customer_name, st.name AS created_by_name
     FROM reward_transactions rt
     LEFT JOIN customers c ON c.id = rt.customer_id
     LEFT JOIN staff st ON st.id = rt.created_by
     ${where}
     ORDER BY rt.created_at DESC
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

const lookup = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.query.phone);
  if (!phone) throw new AppError('phone is required');

  const customer = await pool.query(
    `SELECT id, name, phone, email,
            GREATEST(COALESCE(reward_points, 0), COALESCE(loyalty_points, 0))::int AS balance,
            reward_points, loyalty_points
     FROM customers
     WHERE phone IS NOT NULL AND LOWER(TRIM(phone)) = LOWER(TRIM($1))
     ORDER BY updated_at DESC
     LIMIT 1`,
    [phone]
  );

  if (!customer.rows[0]) {
    return res.json({
      success: true,
      data: {
        found: false,
        phone,
        balance: 0,
        customer: null,
      },
    });
  }

  const recent = await pool.query(
    `SELECT * FROM reward_transactions
     WHERE customer_id = $1 OR LOWER(TRIM(customer_phone)) = LOWER(TRIM($2))
     ORDER BY created_at DESC
     LIMIT 10`,
    [customer.rows[0].id, phone]
  );

  res.json({
    success: true,
    data: {
      found: true,
      phone,
      balance: customer.rows[0].balance,
      customer: customer.rows[0],
      recent_transactions: recent.rows,
    },
  });
});

const adjust = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const customerId = req.body.customer_id || null;
  const points = Number(req.body.points);
  const reason = (req.body.reason || '').trim();

  if (!Number.isFinite(points) || points === 0) {
    throw new AppError('points must be a non-zero number');
  }
  if (!reason) throw new AppError('reason is required');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let customer;
    if (customerId) {
      const result = await client.query(
        `SELECT * FROM customers WHERE id = $1 FOR UPDATE`,
        [customerId]
      );
      customer = result.rows[0];
    } else if (phone) {
      const found = await client.query(
        `SELECT id FROM customers
         WHERE phone IS NOT NULL AND LOWER(TRIM(phone)) = LOWER(TRIM($1))
         ORDER BY updated_at DESC
         LIMIT 1`,
        [phone]
      );
      if (found.rows[0]) {
        const result = await client.query(
          `SELECT * FROM customers WHERE id = $1 FOR UPDATE`,
          [found.rows[0].id]
        );
        customer = result.rows[0];
      }
    } else {
      throw new AppError('phone or customer_id is required');
    }

    if (!customer) throw new AppError('Customer not found', 404);

    const updated = await client.query(
      `UPDATE customers
       SET reward_points = GREATEST(0, COALESCE(reward_points, 0) + $1),
           loyalty_points = GREATEST(0, COALESCE(loyalty_points, 0) + $1),
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [points, customer.id]
    );
    const row = updated.rows[0];
    const custPhone = normalizePhone(row.phone) || phone || 'unknown';

    const tx = await client.query(
      `INSERT INTO reward_transactions
        (customer_id, customer_phone, points, balance_after, transaction_type, reason, created_by)
       VALUES ($1,$2,$3,$4,'adjust',$5,$6)
       RETURNING *`,
      [row.id, custPhone, points, row.reward_points, reason, req.user?.id || null]
    );

    await client.query('COMMIT');
    res.json({
      success: true,
      data: {
        customer: {
          id: row.id,
          name: row.name,
          phone: row.phone,
          balance: row.reward_points,
        },
        transaction: tx.rows[0],
      },
      message: 'Reward points adjusted',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

module.exports = {
  summary,
  customers,
  transactions,
  lookup,
  adjust,
};
