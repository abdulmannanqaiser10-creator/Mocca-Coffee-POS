const { AppError } = require('../utils/errors');

const ALLOWED_TYPES = new Set([
  'Opening',
  'Purchase',
  'Stock In',
  'Stock Out',
  'Waste',
  'Adjustment',
  'Return',
  'Sale',
]);

/**
 * Lock ingredient, write movement, update quantity.
 * Must be called inside an open transaction on `client`.
 */
async function applyIngredientMovement(
  client,
  {
    ingredientId,
    movementType,
    quantityChange,
    reference = null,
    orderId = null,
    purchaseId = null,
    notes = null,
    createdBy = null,
    allowNegative = false,
  }
) {
  if (!ingredientId) throw new AppError('ingredientId is required');
  if (!ALLOWED_TYPES.has(movementType)) {
    throw new AppError(`Invalid movement type: ${movementType}`);
  }

  const change = Number(quantityChange);
  if (!Number.isFinite(change) || change === 0) {
    throw new AppError('quantityChange must be a non-zero number');
  }

  const locked = await client.query(
    `SELECT id, name, quantity, unit, is_active
     FROM ingredients
     WHERE id = $1
     FOR UPDATE`,
    [ingredientId]
  );
  const ing = locked.rows[0];
  if (!ing) throw new AppError('Ingredient not found', 404);

  const before = Number(ing.quantity);
  const after = before + change;

  if (!allowNegative && after < -1e-9) {
    throw new AppError(
      `Insufficient stock for ${ing.name}: available ${before} ${ing.unit}, requested ${Math.abs(change)}`
    );
  }

  const qtyAfter = Math.abs(after) < 1e-9 ? 0 : after;

  await client.query(
    `UPDATE ingredients
     SET quantity = $1::numeric, updated_at = NOW()
     WHERE id = $2`,
    [qtyAfter, ing.id]
  );

  const movement = await client.query(
    `INSERT INTO ingredient_movements (
       ingredient_id, movement_type, quantity_change, quantity_before, quantity_after,
       unit, reference, order_id, purchase_id, notes, created_by
     ) VALUES ($1,$2,$3::numeric,$4::numeric,$5::numeric,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [
      ing.id,
      movementType,
      change,
      before,
      qtyAfter,
      ing.unit,
      reference,
      orderId,
      purchaseId,
      notes,
      createdBy,
    ]
  );

  return {
    ingredient: { ...ing, quantity: qtyAfter },
    movement: movement.rows[0],
    quantity_before: before,
    quantity_after: qtyAfter,
  };
}

module.exports = { applyIngredientMovement, ALLOWED_TYPES };
