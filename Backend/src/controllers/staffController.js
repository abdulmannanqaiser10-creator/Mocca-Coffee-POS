const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const list = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT s.id, s.name, s.email, s.phone, s.role, s.branch_id, s.is_active,
            s.created_at, s.updated_at, b.name AS branch_name
     FROM staff s
     LEFT JOIN branches b ON b.id = s.branch_id
     ORDER BY s.name ASC`
  );
  res.json({ success: true, data: result.rows });
});

const create = asyncHandler(async (req, res) => {
  const { name, email, phone, role, pin, branch_id, is_active = true } = req.body;
  if (!name?.trim() || !role || !pin) {
    throw new AppError('Name, role and PIN are required');
  }
  if (!['admin', 'cashier'].includes(role)) throw new AppError('Invalid role');
  if (!/^\d{4,8}$/.test(String(pin))) throw new AppError('PIN must be 4–8 digits');

  const pin_hash = await bcrypt.hash(String(pin), 10);
  const result = await pool.query(
    `INSERT INTO staff (branch_id, name, email, phone, role, pin_hash, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING id, name, email, phone, role, branch_id, is_active, created_at`,
    [branch_id || null, name.trim(), email || null, phone || null, role, pin_hash, !!is_active]
  );
  res.status(201).json({ success: true, data: result.rows[0], message: 'Staff created' });
});

const update = asyncHandler(async (req, res) => {
  const existing = await pool.query('SELECT * FROM staff WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Staff not found', 404);
  const e = existing.rows[0];

  const {
    name = e.name,
    email = e.email,
    phone = e.phone,
    role = e.role,
    branch_id = e.branch_id,
    is_active = e.is_active,
    pin,
  } = req.body;

  if (!['admin', 'cashier'].includes(role)) throw new AppError('Invalid role');

  let pin_hash = e.pin_hash;
  if (pin) {
    if (!/^\d{4,8}$/.test(String(pin))) throw new AppError('PIN must be 4–8 digits');
    pin_hash = await bcrypt.hash(String(pin), 10);
  }

  const result = await pool.query(
    `UPDATE staff
     SET name=$1, email=$2, phone=$3, role=$4, branch_id=$5, is_active=$6, pin_hash=$7, updated_at=NOW()
     WHERE id=$8
     RETURNING id, name, email, phone, role, branch_id, is_active, created_at, updated_at`,
    [name, email, phone, role, branch_id, !!is_active, pin_hash, req.params.id]
  );
  res.json({ success: true, data: result.rows[0], message: 'Staff updated' });
});

const remove = asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) {
    throw new AppError('You cannot deactivate your own account');
  }
  const result = await pool.query(
    `UPDATE staff SET is_active = FALSE, updated_at = NOW()
     WHERE id = $1
     RETURNING id, name, is_active`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Staff not found', 404);
  res.json({ success: true, data: result.rows[0], message: 'Staff deactivated' });
});

const changePins = asyncHandler(async (req, res) => {
  const { admin_pin, cashier_pin } = req.body || {};
  if (!admin_pin && !cashier_pin) {
    throw new AppError('Provide admin_pin and/or cashier_pin');
  }

  const updated = {};

  async function setRolePin(role, pin) {
    if (!pin) return null;
    if (!/^\d{4,8}$/.test(String(pin))) {
      throw new AppError(`${role} PIN must be 4–8 digits`);
    }
    const pin_hash = await bcrypt.hash(String(pin), 10);
    const result = await pool.query(
      `UPDATE staff
       SET pin_hash = $1, updated_at = NOW()
       WHERE role = $2 AND is_active = TRUE
       RETURNING id, name, role`,
      [pin_hash, role]
    );
    if (!result.rows.length) {
      throw new AppError(`No active ${role} account found to update`);
    }
    return result.rows;
  }

  if (admin_pin) updated.admin = await setRolePin('admin', admin_pin);
  if (cashier_pin) updated.cashier = await setRolePin('cashier', cashier_pin);

  res.json({
    success: true,
    message: 'PIN(s) updated successfully',
    data: {
      adminUpdated: updated.admin?.length || 0,
      cashierUpdated: updated.cashier?.length || 0,
    },
  });
});

module.exports = { list, create, update, remove, changePins };
