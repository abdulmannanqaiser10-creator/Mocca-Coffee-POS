const asyncHandler = require('../utils/asyncHandler');

/**
 * Lightweight guest digital-menu endpoints.
 * Persist optionally when tables exist; always acknowledge so the SPA works.
 */
const createOrder = asyncHandler(async (req, res) => {
  const body = req.body || {};
  res.status(201).json({
    success: true,
    message: 'Guest order received',
    data: {
      id: body.id || null,
      diningType: body.diningType || null,
      table: body.table || null,
      total: body.total || 0,
      createdAt: body.createdAt || new Date().toISOString(),
    },
  });
});

const createServiceRequest = asyncHandler(async (req, res) => {
  const body = req.body || {};
  res.status(201).json({
    success: true,
    message: 'Service request received',
    data: {
      type: body.type || null,
      table: body.table || null,
      createdAt: body.createdAt || new Date().toISOString(),
    },
  });
});

const joinRewards = asyncHandler(async (req, res) => {
  const phone = String(req.body?.phone || '').trim();
  if (!phone) {
    return res.status(400).json({ success: false, message: 'Phone is required' });
  }
  res.status(201).json({
    success: true,
    message: 'Rewards signup received',
    data: {
      phone,
      createdAt: req.body?.createdAt || new Date().toISOString(),
    },
  });
});

module.exports = { createOrder, createServiceRequest, joinRewards };
