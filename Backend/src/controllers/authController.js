const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const login = asyncHandler(async (req, res) => {
  const { role, pin } = req.body;

  if (!role || !['admin', 'cashier'].includes(role)) {
    throw new AppError('Valid role is required (admin or cashier)', 400);
  }
  if (!pin || typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) {
    throw new AppError('PIN must be 4–8 digits', 400);
  }

  const result = await pool.query(
    `SELECT s.*, b.name AS branch_name
     FROM staff s
     LEFT JOIN branches b ON b.id = s.branch_id
     WHERE s.role = $1 AND s.is_active = TRUE`,
    [role]
  );

  let matched = null;
  for (const user of result.rows) {
    const ok = await bcrypt.compare(pin, user.pin_hash);
    if (ok) {
      matched = user;
      break;
    }
  }

  if (!matched) {
    throw new AppError('Invalid PIN for selected role', 401);
  }

  const token = jwt.sign(
    {
      id: matched.id,
      role: matched.role,
      name: matched.name,
      branchId: matched.branch_id,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );

  res.json({
    success: true,
    token,
    user: {
      id: matched.id,
      name: matched.name,
      role: matched.role,
      email: matched.email,
      branchId: matched.branch_id,
      branchName: matched.branch_name,
    },
  });
});

const me = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT s.id, s.name, s.email, s.role, s.branch_id, s.is_active, b.name AS branch_name
     FROM staff s
     LEFT JOIN branches b ON b.id = s.branch_id
     WHERE s.id = $1`,
    [req.user.id]
  );

  if (!result.rows[0] || !result.rows[0].is_active) {
    throw new AppError('User not found', 404);
  }

  const u = result.rows[0];
  res.json({
    success: true,
    user: {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      branchId: u.branch_id,
      branchName: u.branch_name,
    },
  });
});

module.exports = { login, me };
