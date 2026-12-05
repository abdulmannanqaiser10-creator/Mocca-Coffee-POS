const { roundMoney } = require('../utils/money');

const POINTS_PER_ORDER = 5;
const REDEEM_POINTS = 10;
const REDEEM_DISCOUNT_PERCENT = 5;

function normalizePhone(phone) {
  if (phone == null) return '';
  return String(phone).replace(/[^\d+]/g, '').trim();
}

async function findOrCreateCustomerByPhone(client, phone, name = null) {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;

  const existing = await client.query(
    `SELECT * FROM customers
     WHERE phone IS NOT NULL AND LOWER(TRIM(phone)) = LOWER(TRIM($1))
     ORDER BY updated_at DESC
     LIMIT 1`,
    [normalized]
  );
  if (existing.rows[0]) {
    if (name && name.trim() && existing.rows[0].name !== name.trim()) {
      const updated = await client.query(
        `UPDATE customers SET name = COALESCE(NULLIF(TRIM($1), ''), name), updated_at = NOW()
         WHERE id = $2 RETURNING *`,
        [name, existing.rows[0].id]
      );
      return updated.rows[0];
    }
    return existing.rows[0];
  }

  const created = await client.query(
    `INSERT INTO customers (name, phone, reward_points, loyalty_points)
     VALUES ($1, $2, 0, 0)
     RETURNING *`,
    [name && name.trim() ? name.trim() : normalized, normalized]
  );
  return created.rows[0];
}

function rewardDiscountForRedeem(subtotalAfterOtherDiscounts, redeem, offer = null) {
  if (!redeem) return { points: 0, amount: 0, percent: 0 };
  const points = Number(offer?.points_required || offer?.points || REDEEM_POINTS);
  const percent = Number(offer?.discount_percent || offer?.percent || REDEEM_DISCOUNT_PERCENT);
  return {
    points,
    percent,
    amount: roundMoney((Number(subtotalAfterOtherDiscounts) * percent) / 100),
  };
}

async function applyRewardEarn(client, { customer, orderId, createdBy }) {
  if (!customer?.id || !orderId) return null;
  const phone = normalizePhone(customer.phone);
  if (!phone) return null;

  const existing = await client.query(
    `SELECT id FROM reward_transactions
     WHERE order_id = $1 AND transaction_type = 'earn'
     LIMIT 1`,
    [orderId]
  );
  if (existing.rowCount) return null;

  const updated = await client.query(
    `UPDATE customers
     SET reward_points = COALESCE(reward_points, 0) + $1,
         loyalty_points = COALESCE(loyalty_points, 0) + $1,
         updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [POINTS_PER_ORDER, customer.id]
  );
  const row = updated.rows[0];
  await client.query(
    `INSERT INTO reward_transactions
      (customer_id, customer_phone, order_id, points, balance_after, transaction_type, reason, created_by)
     VALUES ($1,$2,$3,$4,$5,'earn',$6,$7)`,
    [
      row.id,
      phone,
      orderId,
      POINTS_PER_ORDER,
      row.reward_points,
      `Earned ${POINTS_PER_ORDER} points for completed order`,
      createdBy || null,
    ]
  );
  await client.query(
    `UPDATE orders SET reward_points_earned = $1 WHERE id = $2`,
    [POINTS_PER_ORDER, orderId]
  );
  return { points: POINTS_PER_ORDER, balance: row.reward_points };
}

async function applyRewardRedeem(client, { customer, orderId, createdBy, discountAmount, offer = null }) {
  if (!customer?.id || !orderId) return null;
  const phone = normalizePhone(customer.phone);
  const pointsNeeded = Number(offer?.points_required || offer?.points || REDEEM_POINTS);
  const percent = Number(offer?.discount_percent || offer?.percent || REDEEM_DISCOUNT_PERCENT);
  const balance = Number(customer.reward_points || customer.loyalty_points || 0);
  if (balance < pointsNeeded) {
    throw new Error(`Not enough reward points to redeem (need ${pointsNeeded})`);
  }

  const existing = await client.query(
    `SELECT id FROM reward_transactions
     WHERE order_id = $1 AND transaction_type = 'redeem'
     LIMIT 1`,
    [orderId]
  );
  if (existing.rowCount) return null;

  const updated = await client.query(
    `UPDATE customers
     SET reward_points = GREATEST(0, COALESCE(reward_points, 0) - $1),
         loyalty_points = GREATEST(0, COALESCE(loyalty_points, 0) - $1),
         updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [pointsNeeded, customer.id]
  );
  const row = updated.rows[0];
  await client.query(
    `INSERT INTO reward_transactions
      (customer_id, customer_phone, order_id, points, balance_after, transaction_type, reason, created_by)
     VALUES ($1,$2,$3,$4,$5,'redeem',$6,$7)`,
    [
      row.id,
      phone,
      orderId,
      -pointsNeeded,
      row.reward_points,
      `Redeemed ${pointsNeeded} points for ${percent}% discount${offer?.name ? ` (${offer.name})` : ''}`,
      createdBy || null,
    ]
  );
  await client.query(
    `UPDATE orders
     SET reward_points_redeemed = $1, reward_discount_amount = $2
     WHERE id = $3`,
    [pointsNeeded, discountAmount || 0, orderId]
  );
  return { points: pointsNeeded, balance: row.reward_points, discountAmount, percent };
}

module.exports = {
  POINTS_PER_ORDER,
  REDEEM_POINTS,
  REDEEM_DISCOUNT_PERCENT,
  normalizePhone,
  findOrCreateCustomerByPhone,
  rewardDiscountForRedeem,
  applyRewardEarn,
  applyRewardRedeem,
};
