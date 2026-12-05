const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');
const { convertQuantity, compatible } = require('../utils/units');
const { applyIngredientMovement } = require('../services/inventoryMove');
const { roundMoney } = require('../utils/money');

const UNITS = new Set(['kg', 'g', 'liter', 'ml', 'pcs']);

function karachiYmd(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

async function nextPoNumber(client = pool) {
  const ymd = karachiYmd().replace(/-/g, '');
  const prefix = `PO-${ymd}-`;
  const result = await client.query(
    `SELECT po_number FROM purchases
     WHERE po_number LIKE $1
     ORDER BY po_number DESC
     LIMIT 1`,
    [`${prefix}%`]
  );
  let seq = 1;
  if (result.rows[0]?.po_number) {
    const part = String(result.rows[0].po_number).split('-').pop();
    const n = Number(part);
    if (Number.isFinite(n)) seq = n + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

function normalizeLines(items) {
  if (!Array.isArray(items) || !items.length) {
    throw new AppError('At least one purchase line is required');
  }
  return items.map((line, idx) => {
    const ingredientId = line.ingredient_id || line.ingredientId;
    if (!ingredientId) throw new AppError(`Line ${idx + 1}: ingredient_id is required`);
    const quantity = Number(line.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new AppError(`Line ${idx + 1}: quantity must be positive`);
    }
    const unit = String(line.unit || 'pcs').toLowerCase();
    if (!UNITS.has(unit)) throw new AppError(`Line ${idx + 1}: invalid unit`);
    const unitCost = Number(line.unit_cost ?? line.unitCost ?? 0);
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      throw new AppError(`Line ${idx + 1}: unit_cost must be valid`);
    }
    return {
      ingredient_id: ingredientId,
      quantity,
      unit,
      unit_cost: unitCost,
      line_total: roundMoney(quantity * unitCost),
    };
  });
}

async function fetchPurchase(id, client = pool) {
  const purchase = await client.query(
    `SELECT p.*, s.name AS supplier_name, st.name AS created_by_name
     FROM purchases p
     LEFT JOIN suppliers s ON s.id = p.supplier_id
     LEFT JOIN staff st ON st.id = p.created_by
     WHERE p.id = $1`,
    [id]
  );
  if (!purchase.rows[0]) return null;
  const items = await client.query(
    `SELECT pi.*, i.name AS ingredient_name, i.unit AS storage_unit
     FROM purchase_items pi
     JOIN ingredients i ON i.id = pi.ingredient_id
     WHERE pi.purchase_id = $1
     ORDER BY pi.id ASC`,
    [id]
  );
  return { ...purchase.rows[0], items: items.rows };
}

async function replaceLines(client, purchaseId, lines) {
  await client.query(`DELETE FROM purchase_items WHERE purchase_id = $1`, [purchaseId]);
  let total = 0;
  for (const line of lines) {
    const ing = await client.query(`SELECT id, unit FROM ingredients WHERE id = $1`, [
      line.ingredient_id,
    ]);
    if (!ing.rows[0]) throw new AppError(`Ingredient not found: ${line.ingredient_id}`, 404);
    if (!compatible(line.unit, ing.rows[0].unit)) {
      throw new AppError(
        `Unit ${line.unit} is incompatible with ingredient storage unit ${ing.rows[0].unit}`
      );
    }
    total += line.line_total;
    await client.query(
      `INSERT INTO purchase_items (purchase_id, ingredient_id, quantity, unit, unit_cost, line_total)
       VALUES ($1,$2,$3::numeric,$4,$5::numeric,$6::numeric)`,
      [
        purchaseId,
        line.ingredient_id,
        line.quantity,
        line.unit,
        line.unit_cost,
        line.line_total,
      ]
    );
  }
  await client.query(
    `UPDATE purchases SET total_amount = $1::numeric, updated_at = NOW() WHERE id = $2`,
    [roundMoney(total), purchaseId]
  );
  return roundMoney(total);
}

const list = asyncHandler(async (req, res) => {
  const search = (req.query.search || '').trim();
  const status = (req.query.status || '').trim();
  const params = [];
  const clauses = [];

  if (status) {
    params.push(status);
    clauses.push(`p.status = $${params.length}`);
  }
  if (req.query.supplier_id) {
    params.push(req.query.supplier_id);
    clauses.push(`p.supplier_id = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    clauses.push(
      `(p.po_number ILIKE $${params.length} OR COALESCE(p.invoice_number,'') ILIKE $${params.length} OR COALESCE(s.name,'') ILIKE $${params.length})`
    );
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  const result = await pool.query(
    `SELECT p.*, s.name AS supplier_name,
            (SELECT COUNT(*)::int FROM purchase_items pi WHERE pi.purchase_id = p.id) AS line_count
     FROM purchases p
     LEFT JOIN suppliers s ON s.id = p.supplier_id
     ${where}
     ORDER BY p.created_at DESC`,
    params
  );
  res.json({ success: true, data: result.rows });
});

const getNextPoNumber = asyncHandler(async (req, res) => {
  const po_number = await nextPoNumber();
  res.json({ success: true, data: { po_number } });
});

const getOne = asyncHandler(async (req, res) => {
  const data = await fetchPurchase(req.params.id);
  if (!data) throw new AppError('Purchase not found', 404);
  res.json({ success: true, data });
});

const create = asyncHandler(async (req, res) => {
  const {
    supplier_id = null,
    invoice_number = null,
    purchase_date = null,
    notes = null,
    items,
    lines,
  } = req.body;
  const purchaseLines = normalizeLines(items || lines);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const po_number = await nextPoNumber(client);
    const inserted = await client.query(
      `INSERT INTO purchases
        (po_number, supplier_id, invoice_number, purchase_date, status, notes, created_by)
       VALUES ($1,$2,$3,COALESCE($4::date, (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi')::date),'Draft',$5,$6)
       RETURNING *`,
      [
        po_number,
        supplier_id || null,
        invoice_number || null,
        purchase_date || null,
        notes || null,
        req.user?.id || null,
      ]
    );
    await replaceLines(client, inserted.rows[0].id, purchaseLines);
    await client.query('COMMIT');
    const data = await fetchPurchase(inserted.rows[0].id);
    res.status(201).json({ success: true, data, message: 'Purchase order created as Draft' });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') throw new AppError('PO number conflict; please retry');
    throw err;
  } finally {
    client.release();
  }
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query(`SELECT * FROM purchases WHERE id = $1`, [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Purchase not found', 404);
  if (existing.rows[0].status !== 'Draft') {
    throw new AppError('Only Draft purchases can be updated');
  }

  const e = existing.rows[0];
  const {
    supplier_id = e.supplier_id,
    invoice_number = e.invoice_number,
    purchase_date = e.purchase_date,
    notes = e.notes,
    items,
    lines,
  } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE purchases
       SET supplier_id=$1, invoice_number=$2, purchase_date=COALESCE($3::date, purchase_date),
           notes=$4, updated_at=NOW()
       WHERE id=$5`,
      [supplier_id || null, invoice_number || null, purchase_date || null, notes || null, req.params.id]
    );

    if (items || lines) {
      const purchaseLines = normalizeLines(items || lines);
      await replaceLines(client, req.params.id, purchaseLines);
    }

    await client.query('COMMIT');
    const data = await fetchPurchase(req.params.id);
    res.json({ success: true, data, message: 'Purchase updated' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const send = asyncHandler(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(`SELECT * FROM purchases WHERE id = $1 FOR UPDATE`, [
      req.params.id,
    ]);
    if (!existing.rows[0]) throw new AppError('Purchase not found', 404);
    if (existing.rows[0].status !== 'Draft') {
      throw new AppError('Only Draft purchases can be sent');
    }
    const items = await client.query(
      `SELECT id FROM purchase_items WHERE purchase_id = $1`,
      [req.params.id]
    );
    if (!items.rowCount) throw new AppError('Cannot send a purchase with no lines');

    await client.query(
      `UPDATE purchases SET status = 'Sent', updated_at = NOW() WHERE id = $1`,
      [req.params.id]
    );
    await client.query('COMMIT');
    const data = await fetchPurchase(req.params.id);
    res.json({ success: true, data, message: 'Purchase marked as Sent' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const receive = asyncHandler(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(`SELECT * FROM purchases WHERE id = $1 FOR UPDATE`, [
      req.params.id,
    ]);
    if (!existing.rows[0]) throw new AppError('Purchase not found', 404);
    const purchase = existing.rows[0];

    if (purchase.status === 'Received') {
      throw new AppError('Purchase already received');
    }
    if (purchase.status === 'Cancelled') {
      throw new AppError('Cancelled purchases cannot be received');
    }
    if (!['Draft', 'Sent'].includes(purchase.status)) {
      throw new AppError('Purchase cannot be received from current status');
    }

    const alreadyMoved = await client.query(
      `SELECT id FROM ingredient_movements
       WHERE purchase_id = $1 AND movement_type = 'Purchase'
       LIMIT 1`,
      [req.params.id]
    );
    if (alreadyMoved.rowCount) {
      throw new AppError('Purchase stock already applied');
    }

    const items = await client.query(
      `SELECT pi.*, i.name AS ingredient_name, i.unit AS storage_unit, i.purchase_price
       FROM purchase_items pi
       JOIN ingredients i ON i.id = pi.ingredient_id
       WHERE pi.purchase_id = $1`,
      [req.params.id]
    );
    if (!items.rowCount) throw new AppError('Purchase has no lines');

    for (const line of items.rows) {
      let qtyInStorage;
      try {
        qtyInStorage = convertQuantity(line.quantity, line.unit, line.storage_unit);
      } catch (err) {
        throw new AppError(
          `Incompatible units for ${line.ingredient_name}: ${err.message}`
        );
      }

      await applyIngredientMovement(client, {
        ingredientId: line.ingredient_id,
        movementType: 'Purchase',
        quantityChange: qtyInStorage,
        reference: purchase.po_number,
        purchaseId: purchase.id,
        notes: `Received PO ${purchase.po_number}`,
        createdBy: req.user?.id || null,
      });

      // Update unit cost once on receive (in storage unit terms)
      let unitCostStorage = Number(line.unit_cost);
      if (String(line.unit).toLowerCase() !== String(line.storage_unit).toLowerCase()) {
        const oneStorage = convertQuantity(1, line.storage_unit, line.unit);
        unitCostStorage = Number(line.unit_cost) * oneStorage;
      }
      await client.query(
        `UPDATE ingredients
         SET purchase_price = $1::numeric,
             price_unverified = FALSE,
             updated_at = NOW()
         WHERE id = $2`,
        [unitCostStorage, line.ingredient_id]
      );

      if (purchase.supplier_id) {
        await client.query(
          `UPDATE ingredients SET supplier_id = COALESCE(supplier_id, $1), updated_at = NOW()
           WHERE id = $2`,
          [purchase.supplier_id, line.ingredient_id]
        );
        await client.query(
          `INSERT INTO supplier_ingredients (supplier_id, ingredient_id)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [purchase.supplier_id, line.ingredient_id]
        );
      }
    }

    await client.query(
      `UPDATE purchases
       SET status = 'Received', received_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [req.params.id]
    );

    await client.query('COMMIT');
    const data = await fetchPurchase(req.params.id);
    res.json({ success: true, data, message: 'Purchase received and stock updated' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const cancel = asyncHandler(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(`SELECT * FROM purchases WHERE id = $1 FOR UPDATE`, [
      req.params.id,
    ]);
    if (!existing.rows[0]) throw new AppError('Purchase not found', 404);
    if (existing.rows[0].status === 'Received') {
      throw new AppError('Received purchases cannot be cancelled');
    }
    if (existing.rows[0].status === 'Cancelled') {
      throw new AppError('Purchase is already cancelled');
    }
    await client.query(
      `UPDATE purchases SET status = 'Cancelled', updated_at = NOW() WHERE id = $1`,
      [req.params.id]
    );
    await client.query('COMMIT');
    const data = await fetchPurchase(req.params.id);
    res.json({ success: true, data, message: 'Purchase cancelled' });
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
  getNextPoNumber,
  create,
  update,
  send,
  receive,
  cancel,
  nextPoNumber,
};
