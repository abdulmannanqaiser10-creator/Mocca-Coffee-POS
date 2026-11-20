const pool = require('../db/pool');
const asyncHandler = require('../utils/asyncHandler');
const { emailStatus, sendMail, getOwnerEmail } = require('../utils/email');
const { resolveOwnerEmail, isOwnerEmailEnabled } = require('../services/ownerNotify');

const status = asyncHandler(async (req, res) => {
  const cfg = await emailStatus();
  const recipient = await resolveOwnerEmail();
  const enabled = await isOwnerEmailEnabled();
  res.json({
    success: true,
    data: {
      ...cfg,
      owner_email: recipient || cfg.owner_email || getOwnerEmail(),
      enabled,
    },
  });
});

const testEmail = asyncHandler(async (req, res) => {
  const recipient = await resolveOwnerEmail();
  const subject = `Mocca POS · Email test · ${new Date().toISOString()}`;
  const html = `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;padding:20px">
    <h2>Mocca POS email test</h2>
    <p>This confirms owner notifications are working for <strong>${recipient}</strong>.</p>
    <p>Time: ${new Date().toLocaleString('en-PK', { timeZone: 'Asia/Karachi' })}</p>
  </body></html>`;

  try {
    const sent = await sendMail({ to: recipient, subject, html });
    const cfg = await emailStatus();
    const delivered = Boolean(sent.delivered) && !sent.needsActivation && !sent.client_fallback;
    res.status(delivered ? 200 : 502).json({
      success: delivered,
      data: {
        recipient,
        provider: sent.provider,
        transport: sent.transport || null,
        messageId: sent.messageId,
        needsActivation: Boolean(sent.needsActivation),
        client_fallback: Boolean(sent.client_fallback),
        delivered,
        hint: sent.hint || null,
        serverErrors: sent.serverErrors || [],
        fallback: sent.client_fallback
          ? { to: sent.to, subject: sent.subject, message: sent.message }
          : null,
        ...cfg,
      },
      message: sent.needsActivation
        ? `FormSubmit activation required for ${recipient}`
        : sent.client_fallback
          ? `Server could not confirm delivery — browser fallback required for ${recipient}`
          : delivered
            ? `Test email sent to ${recipient} via ${sent.provider}`
            : `Email not delivered to ${recipient}`,
      error: delivered
        ? undefined
        : sent.needsActivation
          ? `FormSubmit activation required for ${recipient}`
          : (sent.serverErrors || []).join(' | ') || 'Email not delivered',
    });
  } catch (err) {
    res.status(502).json({
      success: false,
      error: err.message,
      data: { recipient, ...(await emailStatus()) },
    });
  }
});

const markSent = asyncHandler(async (req, res) => {
  const type = String(req.body.notification_type || '');
  const orderId = req.body.order_id || null;
  const shiftId = req.body.shift_id || null;
  const providerMessageId = req.body.provider_message_id || `client-${Date.now()}`;

  if (type === 'sale' && orderId) {
    await pool.query(
      `UPDATE owner_email_notifications
       SET status = 'sent', provider_message_id = $1, error_message = NULL, sent_at = NOW()
       WHERE notification_type = 'sale' AND order_id = $2`,
      [providerMessageId, orderId]
    );
  } else if (type === 'shift_close' && shiftId) {
    await pool.query(
      `UPDATE owner_email_notifications
       SET status = 'sent', provider_message_id = $1, error_message = NULL, sent_at = NOW()
       WHERE notification_type = 'shift_close' AND shift_id = $2`,
      [providerMessageId, shiftId]
    );
  }

  res.json({ success: true, message: 'Notification marked sent' });
});

module.exports = { status, testEmail, markSent };
