const pool = require('../db/pool');
const {
  getOwnerEmail,
  sendMail,
  buildSaleEmail,
  buildShiftCloseEmail,
} = require('../utils/email');

async function resolveOwnerEmail() {
  // Env wins so production OWNER_EMAIL always takes effect.
  const fromEnv = process.env.OWNER_EMAIL || process.env.SMTP_OWNER_EMAIL;
  if (fromEnv && String(fromEnv).trim()) return String(fromEnv).trim().toLowerCase();
  try {
    const res = await pool.query(
      `SELECT value FROM settings WHERE key = 'owner_email' LIMIT 1`
    );
    if (res.rows[0]?.value) return String(res.rows[0].value).trim().toLowerCase();
  } catch {
    /* ignore */
  }
  return getOwnerEmail();
}

async function isOwnerEmailEnabled() {
  try {
    const res = await pool.query(
      `SELECT value FROM settings WHERE key = 'owner_email_enabled' LIMIT 1`
    );
    const val = (res.rows[0]?.value || 'true').toLowerCase();
    return val === 'true' || val === '1' || val === 'yes';
  } catch {
    return true;
  }
}

async function loadOrderBundle(orderId) {
  const orderRes = await pool.query(
    `SELECT o.*,
            s.name AS cashier_name,
            COALESCE(NULLIF(o.customer_name, ''), c.name) AS customer_name
     FROM orders o
     LEFT JOIN staff s ON s.id = o.cashier_id
     LEFT JOIN customers c ON c.id = o.customer_id
     WHERE o.id = $1`,
    [orderId]
  );
  if (!orderRes.rows[0]) return null;
  const items = await pool.query(
    `SELECT * FROM order_items WHERE order_id = $1 ORDER BY id ASC`,
    [orderId]
  );
  return { ...orderRes.rows[0], items: items.rows };
}

/**
 * Send owner sale email once per order (deduped).
 * Never throws — returns status object so POS flow is never blocked.
 */
async function notifyOwnerSale(orderId) {
  if (!(await isOwnerEmailEnabled())) {
    return { success: false, skipped: true, reason: 'disabled' };
  }
  if (!orderId) return { success: false, skipped: true, reason: 'missing_order' };

  const recipient = await resolveOwnerEmail();
  const order = await loadOrderBundle(orderId);
  if (!order) return { success: false, skipped: true, reason: 'order_not_found' };

  const existing = await pool.query(
    `SELECT * FROM owner_email_notifications
     WHERE notification_type = 'sale' AND order_id = $1
     LIMIT 1`,
    [order.id]
  );
  if (existing.rows[0]?.status === 'sent') {
    return {
      success: true,
      duplicate: true,
      message: 'Owner sale email already sent',
      data: existing.rows[0],
    };
  }

  const { subject, html } = buildSaleEmail(order);
  if (existing.rows[0]) {
    await pool.query(
      `UPDATE owner_email_notifications
       SET status = 'pending',
           error_message = NULL,
           subject = $1,
           payload = $2,
           recipient = $3
       WHERE id = $4`,
      [subject, html, recipient, existing.rows[0].id]
    );
  } else {
    await pool.query(
      `INSERT INTO owner_email_notifications
        (notification_type, order_id, recipient, subject, status, payload)
       VALUES ('sale', $1, $2, $3, 'pending', $4)`,
      [order.id, recipient, subject, html]
    );
  }

  try {
    const sent = await sendMail({ to: recipient, subject, html });
    if (sent.needsActivation) {
      await pool.query(
        `UPDATE owner_email_notifications
         SET status = 'pending',
             provider_message_id = $1,
             error_message = $2
         WHERE notification_type = 'sale' AND order_id = $3`,
        [
          sent.messageId,
          'Waiting for FormSubmit activation — check owner Gmail and click Activate Form',
          order.id,
        ]
      );
      // Not a delivery success — inbox will stay empty until Activate is clicked.
      return {
        success: false,
        duplicate: false,
        needsActivation: true,
        error: `FormSubmit activation required for ${recipient}. Check Gmail for “Activate Form” and click it.`,
        message: `FormSubmit activation required for ${recipient}`,
        provider: sent.provider,
        recipient,
      };
    }
    if (sent.client_fallback) {
      await pool.query(
        `UPDATE owner_email_notifications
         SET status = 'pending',
             provider_message_id = $1,
             error_message = $2
         WHERE notification_type = 'sale' AND order_id = $3`,
        [
          sent.messageId,
          sent.response || 'Awaiting browser delivery confirmation',
          order.id,
        ]
      );
      // success stays false until the browser confirms FormSubmit AJAX success.
      return {
        success: false,
        duplicate: false,
        client_fallback: true,
        message: `Confirming sale email to ${recipient}…`,
        provider: sent.provider,
        recipient,
        fallback: {
          to: sent.to,
          subject: sent.subject,
          message: sent.message,
        },
        notification_type: 'sale',
        order_id: order.id,
        serverErrors: sent.serverErrors || [],
      };
    }
    if (!sent.delivered) {
      throw new Error(sent.response || 'Email provider did not confirm delivery');
    }
    const updated = await pool.query(
      `UPDATE owner_email_notifications
       SET status = 'sent',
           provider_message_id = $1,
           error_message = NULL,
           sent_at = NOW()
       WHERE notification_type = 'sale' AND order_id = $2
       RETURNING *`,
      [sent.messageId, order.id]
    );
    return {
      success: true,
      duplicate: false,
      message: `Sale notification emailed to ${recipient}`,
      provider: sent.provider,
      transport: sent.transport || null,
      data: updated.rows[0],
      recipient,
    };
  } catch (err) {
    await pool.query(
      `UPDATE owner_email_notifications
       SET status = 'failed', error_message = $1
       WHERE notification_type = 'sale' AND order_id = $2`,
      [err.message, order.id]
    );
    return { success: false, error: err.message, recipient };
  }
}

/**
 * Send owner shift closing email once per shift (deduped).
 */
async function notifyOwnerShiftClose(shiftReport) {
  if (!(await isOwnerEmailEnabled())) {
    return { success: false, skipped: true, reason: 'disabled' };
  }
  if (!shiftReport?.id) return { success: false, skipped: true, reason: 'missing_shift' };

  const recipient = await resolveOwnerEmail();
  const existing = await pool.query(
    `SELECT * FROM owner_email_notifications
     WHERE notification_type = 'shift_close' AND shift_id = $1
     LIMIT 1`,
    [shiftReport.id]
  );
  if (existing.rows[0]?.status === 'sent') {
    return {
      success: true,
      duplicate: true,
      message: 'Owner shift closing email already sent',
      data: existing.rows[0],
    };
  }

  const { subject, html } = buildShiftCloseEmail(shiftReport);
  if (existing.rows[0]) {
    await pool.query(
      `UPDATE owner_email_notifications
       SET status = 'pending',
           error_message = NULL,
           subject = $1,
           payload = $2,
           recipient = $3
       WHERE id = $4`,
      [subject, html, recipient, existing.rows[0].id]
    );
  } else {
    await pool.query(
      `INSERT INTO owner_email_notifications
        (notification_type, shift_id, recipient, subject, status, payload)
       VALUES ('shift_close', $1, $2, $3, 'pending', $4)`,
      [shiftReport.id, recipient, subject, html]
    );
  }

  try {
    const sent = await sendMail({ to: recipient, subject, html });
    if (sent.needsActivation) {
      await pool.query(
        `UPDATE owner_email_notifications
         SET status = 'pending',
             provider_message_id = $1,
             error_message = $2
         WHERE notification_type = 'shift_close' AND shift_id = $3`,
        [
          sent.messageId,
          'Waiting for FormSubmit activation — check owner Gmail and click Activate Form',
          shiftReport.id,
        ]
      );
      return {
        success: false,
        duplicate: false,
        needsActivation: true,
        error: `FormSubmit activation required for ${recipient}. Check Gmail for “Activate Form” and click it.`,
        message: `FormSubmit activation required for ${recipient}`,
        provider: sent.provider,
        recipient,
      };
    }
    if (sent.client_fallback) {
      await pool.query(
        `UPDATE owner_email_notifications
         SET status = 'pending',
             provider_message_id = $1,
             error_message = $2
         WHERE notification_type = 'shift_close' AND shift_id = $3`,
        [
          sent.messageId,
          sent.response || 'Awaiting browser delivery confirmation',
          shiftReport.id,
        ]
      );
      return {
        success: false,
        duplicate: false,
        client_fallback: true,
        message: `Confirming closing email to ${recipient}…`,
        provider: sent.provider,
        recipient,
        fallback: {
          to: sent.to,
          subject: sent.subject,
          message: sent.message,
        },
        notification_type: 'shift_close',
        shift_id: shiftReport.id,
        serverErrors: sent.serverErrors || [],
      };
    }
    if (!sent.delivered) {
      throw new Error(sent.response || 'Email provider did not confirm delivery');
    }
    const updated = await pool.query(
      `UPDATE owner_email_notifications
       SET status = 'sent',
           provider_message_id = $1,
           error_message = NULL,
           sent_at = NOW()
       WHERE notification_type = 'shift_close' AND shift_id = $2
       RETURNING *`,
      [sent.messageId, shiftReport.id]
    );
    return {
      success: true,
      duplicate: false,
      message: `Shift closing report emailed to ${recipient}`,
      provider: sent.provider,
      transport: sent.transport || null,
      data: updated.rows[0],
      recipient,
    };
  } catch (err) {
    await pool.query(
      `UPDATE owner_email_notifications
       SET status = 'failed', error_message = $1
       WHERE notification_type = 'shift_close' AND shift_id = $2`,
      [err.message, shiftReport.id]
    );
    return { success: false, error: err.message, recipient };
  }
}

module.exports = {
  notifyOwnerSale,
  notifyOwnerShiftClose,
  resolveOwnerEmail,
  isOwnerEmailEnabled,
};
