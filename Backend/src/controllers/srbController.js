const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');
const srb = require('../services/srbService');

const getConfig = asyncHandler(async (req, res) => {
  const data = await srb.getPublicConfig();
  res.json({ success: true, data });
});

const updateConfig = asyncHandler(async (req, res) => {
  const body = req.body || {};
  try {
    const data = await srb.saveConfig({
      enabled: body.enabled,
      mode: body.mode,
      pos_id: body.pos_id,
      pos_key: body.pos_key,
      pos_user: body.pos_user,
      pos_pass: body.pos_pass,
      api_url: body.api_url,
      trans_type: body.trans_type,
      fallback_tax_rate: body.fallback_tax_rate,
      ntn: body.ntn,
    });
    res.json({ success: true, data, message: 'SRB settings saved' });
  } catch (err) {
    if (err.status === 400) throw new AppError(err.message, 400);
    throw err;
  }
});

const testConnection = asyncHandler(async (req, res) => {
  const result = await srb.testConnection();
  res.status(result.success ? 200 : 400).json({
    success: result.success,
    data: result,
    message: result.message,
  });
});

const getSubmission = asyncHandler(async (req, res) => {
  const pool = require('../db/pool');
  const result = await pool.query(
    `SELECT id, order_id, invoice_id, srb_invoice_id, qr_code_link, status, res_code,
            mode, trans_type, error_message, attempt_count, submitted_at, created_at, updated_at
     FROM srb_invoice_submissions
     WHERE order_id = $1
     LIMIT 1`,
    [req.params.orderId]
  );
  if (!result.rows[0]) throw new AppError('SRB submission not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

module.exports = {
  getConfig,
  updateConfig,
  testConnection,
  getSubmission,
};
