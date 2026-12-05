const { convertQuantity } = require('../utils/units');

/**
 * Deduct recipe ingredients for a completed order (once).
 * If a menu item has an active recipe, skip finished-goods inventory for that line
 * (caller should pass skipFinishedGoods set).
 */
async function applyRecipeDeductions(client, { orderId, lines, createdBy }) {
  const warnings = [];
  const already = await client.query(
    `SELECT recipe_stock_applied FROM orders WHERE id = $1 FOR UPDATE`,
    [orderId]
  );
  if (!already.rows[0]) return { warnings, appliedMenuItemIds: new Set() };
  if (already.rows[0].recipe_stock_applied) {
    return { warnings: ['Recipe stock already applied for this order'], appliedMenuItemIds: new Set() };
  }

  const appliedMenuItemIds = new Set();
  const menuIds = [...new Set(lines.map((l) => l.menuItemId).filter(Boolean))];
  if (!menuIds.length) {
    await client.query(`UPDATE orders SET recipe_stock_applied = TRUE WHERE id = $1`, [orderId]);
    return { warnings, appliedMenuItemIds };
  }

  const recipes = await client.query(
    `SELECT r.id AS recipe_id, r.menu_item_id, r.is_active,
            ri.ingredient_id, ri.quantity AS recipe_qty, ri.unit AS recipe_unit,
            i.name AS ingredient_name, i.quantity AS stock_qty, i.unit AS stock_unit
     FROM recipes r
     JOIN recipe_ingredients ri ON ri.recipe_id = r.id
     JOIN ingredients i ON i.id = ri.ingredient_id
     WHERE r.menu_item_id = ANY($1::uuid[]) AND r.is_active = TRUE`,
    [menuIds]
  );

  const byMenu = new Map();
  for (const row of recipes.rows) {
    if (!byMenu.has(row.menu_item_id)) byMenu.set(row.menu_item_id, []);
    byMenu.get(row.menu_item_id).push(row);
  }

  const qtySoldByMenu = new Map();
  for (const line of lines) {
    qtySoldByMenu.set(
      line.menuItemId,
      (qtySoldByMenu.get(line.menuItemId) || 0) + Number(line.quantity || 0)
    );
  }

  for (const [menuItemId, soldQty] of qtySoldByMenu.entries()) {
    const ings = byMenu.get(menuItemId);
    if (!ings?.length) continue;
    appliedMenuItemIds.add(menuItemId);

    for (const row of ings) {
      let needStorage;
      try {
        needStorage = convertQuantity(Number(row.recipe_qty) * soldQty, row.recipe_unit, row.stock_unit);
      } catch (err) {
        throw new Error(
          `Incompatible units for ${row.ingredient_name}: ${err.message}`
        );
      }

      const locked = await client.query(
        `SELECT id, name, quantity, unit FROM ingredients WHERE id = $1 FOR UPDATE`,
        [row.ingredient_id]
      );
      const ing = locked.rows[0];
      const before = Number(ing.quantity);
      const deduct = Math.min(before, needStorage);
      if (deduct < needStorage) {
        warnings.push(
          `Low stock: ${ing.name} needed ${needStorage.toFixed(3)} ${ing.unit}, available ${before.toFixed(3)}`
        );
      }
      if (deduct <= 0 && needStorage > 0) {
        warnings.push(`Out of stock: ${ing.name}`);
      }

      const after = before - deduct;
      await client.query(
        `UPDATE ingredients SET quantity = $1, updated_at = NOW() WHERE id = $2`,
        [after, ing.id]
      );

      // Idempotent per order+ingredient via unique index
      const dup = await client.query(
        `SELECT id FROM ingredient_movements
         WHERE order_id = $1 AND ingredient_id = $2 AND movement_type = 'Sale'
         LIMIT 1`,
        [orderId, ing.id]
      );
      if (!dup.rowCount) {
        await client.query(
          `INSERT INTO ingredient_movements (
             ingredient_id, movement_type, quantity_change, quantity_before, quantity_after,
             unit, reference, order_id, notes, created_by
           ) VALUES ($1,'Sale',$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            ing.id,
            -deduct,
            before,
            after,
            ing.unit,
            `order:${orderId}`,
            orderId,
            `Recipe deduction for menu item sale x${soldQty}`,
            createdBy || null,
          ]
        );
      }
    }
  }

  await client.query(`UPDATE orders SET recipe_stock_applied = TRUE WHERE id = $1`, [orderId]);
  return { warnings, appliedMenuItemIds };
}

async function restoreRecipeStock(client, { orderId, createdBy }) {
  const order = await client.query(
    `SELECT id, status, recipe_stock_applied FROM orders WHERE id = $1 FOR UPDATE`,
    [orderId]
  );
  if (!order.rows[0]?.recipe_stock_applied) return { restored: false };

  const sales = await client.query(
    `SELECT * FROM ingredient_movements
     WHERE order_id = $1 AND movement_type = 'Sale'`,
    [orderId]
  );

  for (const mv of sales.rows) {
    const existingReturn = await client.query(
      `SELECT id FROM ingredient_movements
       WHERE order_id = $1 AND ingredient_id = $2 AND movement_type = 'Return'
       LIMIT 1`,
      [orderId, mv.ingredient_id]
    );
    if (existingReturn.rowCount) continue;

    const locked = await client.query(
      `SELECT id, quantity, unit FROM ingredients WHERE id = $1 FOR UPDATE`,
      [mv.ingredient_id]
    );
    const ing = locked.rows[0];
    if (!ing) continue;
    const restoreQty = Math.abs(Number(mv.quantity_change));
    const before = Number(ing.quantity);
    const after = before + restoreQty;
    await client.query(
      `UPDATE ingredients SET quantity = $1, updated_at = NOW() WHERE id = $2`,
      [after, ing.id]
    );
    await client.query(
      `INSERT INTO ingredient_movements (
         ingredient_id, movement_type, quantity_change, quantity_before, quantity_after,
         unit, reference, order_id, notes, created_by
       ) VALUES ($1,'Return',$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT DO NOTHING`,
      [
        ing.id,
        restoreQty,
        before,
        after,
        ing.unit,
        `order:${orderId}`,
        orderId,
        'Stock restored after order cancel/void',
        createdBy || null,
      ]
    );
  }

  return { restored: true };
}

module.exports = { applyRecipeDeductions, restoreRecipeStock };
