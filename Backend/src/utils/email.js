const nodemailer = require('nodemailer');

const DEFAULT_OWNER_EMAIL = 'moccadaraz@gmail.com';

function money(n) {
  return `Rs. ${Number(n || 0).toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function whenPk(value) {
  return new Date(value || Date.now()).toLocaleString('en-PK', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function getOwnerEmail() {
  return (
    process.env.OWNER_EMAIL ||
    process.env.SMTP_OWNER_EMAIL ||
    DEFAULT_OWNER_EMAIL
  )
    .trim()
    .toLowerCase();
}

function toPlainText(html, text) {
  if (text) return String(text);
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function loadSettingsMap() {
  try {
    const pool = require('../db/pool');
    const res = await pool.query(
      `SELECT key, value FROM settings
       WHERE key IN (
         'owner_email', 'smtp_user', 'smtp_pass', 'smtp_host', 'smtp_port', 'smtp_secure', 'smtp_from'
       )`
    );
    return Object.fromEntries(res.rows.map((r) => [r.key, r.value]));
  } catch {
    return {};
  }
}

async function resolveMailConfig() {
  const settings = await loadSettingsMap();
  // Production env vars win over DB settings so Vercel secrets are authoritative.
  // Admin Settings smtp_* are used only when the matching env var is unset.
  const user = String(
    process.env.SMTP_USER || settings.smtp_user || getOwnerEmail()
  ).trim();
  const pass = String(process.env.SMTP_PASS || settings.smtp_pass || '')
    .replace(/[\r\n]+/g, '')
    .trim();
  const host = String(
    process.env.SMTP_HOST || settings.smtp_host || 'smtp.gmail.com'
  ).trim();
  const port = Number(process.env.SMTP_PORT || settings.smtp_port || 465);
  const secure =
    String(
      process.env.SMTP_SECURE ||
        settings.smtp_secure ||
        (port === 465 ? 'true' : 'false')
    ).toLowerCase() === 'true';
  const from =
    process.env.SMTP_FROM ||
    settings.smtp_from ||
    `"Mocca POS" <${user}>`;
  const owner = String(
    process.env.OWNER_EMAIL || settings.owner_email || getOwnerEmail()
  )
    .trim()
    .toLowerCase();

  return {
    user,
    pass,
    host,
    port,
    secure,
    from,
    owner,
    smtpConfigured: Boolean(user && pass),
  };
}

function smtpConfiguredSync() {
  return Boolean(
    (process.env.SMTP_USER || process.env.SMTP_HOST || process.env.SMTP_PASS) &&
      process.env.SMTP_PASS &&
      String(process.env.SMTP_PASS).trim()
  );
}

function oauth2Configured() {
  return Boolean(
    String(process.env.GMAIL_CLIENT_ID || '').trim() &&
      String(process.env.GMAIL_CLIENT_SECRET || '').trim() &&
      String(process.env.GMAIL_REFRESH_TOKEN || '').trim()
  );
}

function buildSmtpTransports(cfg) {
  const timeouts = {
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 30000,
  };
  const transports = [];

  // Preferred: Gmail OAuth2 (no account password). Requires env:
  // GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN
  if (oauth2Configured() && cfg.host.includes('gmail.com')) {
    const oauth2 = {
      type: 'OAuth2',
      user: cfg.user,
      clientId: process.env.GMAIL_CLIENT_ID.trim(),
      clientSecret: process.env.GMAIL_CLIENT_SECRET.trim(),
      refreshToken: process.env.GMAIL_REFRESH_TOKEN.trim(),
    };
    if (process.env.GMAIL_ACCESS_TOKEN) {
      oauth2.accessToken = process.env.GMAIL_ACCESS_TOKEN.trim();
    }
    transports.push({
      label: 'gmail-oauth2-465',
      transporter: nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: oauth2,
        tls: { minVersion: 'TLSv1.2' },
        ...timeouts,
      }),
    });
  }

  if (cfg.pass) {
    const auth = { user: cfg.user, pass: cfg.pass };
    if (cfg.host.includes('gmail.com')) {
      transports.push({
        label: 'gmail-465',
        transporter: nodemailer.createTransport({
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          auth,
          tls: { minVersion: 'TLSv1.2' },
          ...timeouts,
        }),
      });
      transports.push({
        label: 'gmail-587',
        transporter: nodemailer.createTransport({
          host: 'smtp.gmail.com',
          port: 587,
          secure: false,
          requireTLS: true,
          auth,
          tls: { minVersion: 'TLSv1.2' },
          ...timeouts,
        }),
      });
    } else {
      transports.push({
        label: `${cfg.host}:${cfg.port}`,
        transporter: nodemailer.createTransport({
          host: cfg.host,
          port: cfg.port,
          secure: cfg.secure,
          auth,
          requireTLS: !cfg.secure && cfg.port === 587,
          tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
          ...timeouts,
        }),
      });
    }
  }

  return transports;
}

/**
 * Only treat SMTP as successful when the server accepts the recipient.
 */
async function sendViaSmtp(cfg, { to, subject, html, text }) {
  if (!cfg.smtpConfigured && !oauth2Configured()) {
    const err = new Error(
      'SMTP is not configured. Set Gmail OAuth2 (GMAIL_CLIENT_ID/SECRET/REFRESH_TOKEN) or a Gmail App Password as SMTP_PASS.'
    );
    err.code = 'SMTP_NOT_CONFIGURED';
    throw err;
  }

  const transports = buildSmtpTransports(cfg);
  if (!transports.length) {
    const err = new Error('No SMTP transport available');
    err.code = 'SMTP_NOT_CONFIGURED';
    throw err;
  }

  const recipient = (to || cfg.owner).trim().toLowerCase();
  const payload = {
    from: cfg.from,
    to: recipient,
    subject,
    html,
    text: toPlainText(html, text),
    replyTo: cfg.user,
  };

  const errors = [];
  for (const { label, transporter } of transports) {
    try {
      const info = await transporter.sendMail(payload);
      const accepted = (info.accepted || []).map((v) => String(v).toLowerCase());
      const rejected = info.rejected || [];
      const ok =
        rejected.length === 0 &&
        (accepted.length === 0 ||
          accepted.some((a) => a.includes(recipient) || a === recipient));

      // Nodemailer may list bare addresses or angle-addr forms.
      const acceptedOk =
        rejected.length === 0 &&
        Boolean(info.messageId) &&
        (accepted.length === 0 ||
          accepted.some(
            (a) =>
              a.replace(/[<>]/g, '') === recipient ||
              a.includes(recipient)
          ));

      if (!acceptedOk && !ok) {
        throw new Error(
          `SMTP did not accept recipient ${recipient} (${label}): ${info.response || 'no response'}`
        );
      }

      return {
        provider: 'smtp',
        transport: label,
        messageId: info.messageId || null,
        accepted: info.accepted || [recipient],
        response: info.response || null,
        delivered: true,
      };
    } catch (err) {
      errors.push(`${label}: ${err.message}`);
    }
  }

  const combined = new Error(errors.join(' | ') || 'SMTP send failed');
  combined.code = 'SMTP_SEND_FAILED';
  throw combined;
}

/**
 * FormSubmit AJAX only — requires explicit success:true.
 * Never treat HTML redirects as delivery proof (that caused false POS toasts).
 */
async function sendViaFormSubmitAjax(cfg, { to, subject, html, text }) {
  const recipient = (to || cfg.owner).trim();
  const plain = toPlainText(html, text);
  const origin = process.env.CORS_ORIGIN || 'https://mocca-pos.vercel.app';

  const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(recipient)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Origin: origin,
      Referer: `${origin}/`,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
    body: JSON.stringify({
      _subject: subject,
      _template: 'table',
      _captcha: 'false',
      _honey: '',
      _replyto: cfg.user || 'noreply@mocca-pos.vercel.app',
      name: 'Mocca POS',
      email: cfg.user || 'noreply@mocca-pos.vercel.app',
      subject,
      message: plain,
    }),
  });

  const data = await res.json().catch(() => ({}));
  const message = String(data.message || data.error || '');
  const needsActivation = /activat/i.test(message);
  const okFlag = data.success === true || data.success === 'true';

  if (needsActivation) {
    return {
      provider: 'formsubmit',
      messageId: `formsubmit-activation-${Date.now()}`,
      accepted: [recipient],
      response: JSON.stringify(data),
      needsActivation: true,
      delivered: false,
      hint: message,
    };
  }

  if (!res.ok || !okFlag) {
    const err = new Error(message || `FormSubmit failed (${res.status})`);
    err.code = 'FORMSUBMIT_ERROR';
    err.status = res.status;
    err.details = data;
    throw err;
  }

  return {
    provider: 'formsubmit',
    messageId: `formsubmit-${Date.now()}`,
    accepted: [recipient],
    response: JSON.stringify(data),
    delivered: true,
  };
}

async function sendViaResend(cfg, { to, subject, html, text }) {
  const key = String(process.env.RESEND_API_KEY || '').trim();
  if (!key) {
    const err = new Error('RESEND_API_KEY not configured');
    err.code = 'RESEND_NOT_CONFIGURED';
    throw err;
  }
  const recipient = (to || cfg.owner).trim();
  const from =
    process.env.RESEND_FROM || cfg.from || 'Mocca POS <onboarding@resend.dev>';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject,
      html,
      text: toPlainText(html, text),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) {
    const err = new Error(data.message || data.error || `Resend failed (${res.status})`);
    err.code = 'RESEND_ERROR';
    throw err;
  }
  return {
    provider: 'resend',
    messageId: data.id,
    accepted: [recipient],
    response: JSON.stringify(data),
    delivered: true,
  };
}

function buildClientFallback(cfg, { to, subject, html, text }, errors) {
  return {
    provider: 'client_formsubmit',
    client_fallback: true,
    delivered: false,
    to: (to || cfg.owner).trim(),
    subject,
    message: toPlainText(html, text),
    html,
    messageId: `client-fallback-${Date.now()}`,
    accepted: [(to || cfg.owner).trim()],
    response: errors.join(' | '),
    serverErrors: errors,
  };
}

async function sendMail({ to, subject, html, text }) {
  const cfg = await resolveMailConfig();
  const errors = [];
  const allowFallback =
    String(process.env.EMAIL_FALLBACK || 'true').toLowerCase() !== 'false';

  if (cfg.smtpConfigured) {
    try {
      return await sendViaSmtp(cfg, { to, subject, html, text });
    } catch (err) {
      errors.push(`SMTP: ${err.message}`);
      if (!allowFallback) throw err;
    }
  } else {
    errors.push('SMTP: not configured (missing SMTP_USER/SMTP_PASS)');
  }

  if (String(process.env.RESEND_API_KEY || '').trim()) {
    try {
      return await sendViaResend(cfg, { to, subject, html, text });
    } catch (err) {
      errors.push(`Resend: ${err.message}`);
    }
  }

  if (allowFallback) {
    try {
      const sent = await sendViaFormSubmitAjax(cfg, { to, subject, html, text });
      if (sent.needsActivation) return sent;
      if (sent.delivered) return sent;
    } catch (err) {
      errors.push(`FormSubmit: ${err.message}`);
    }

    // Browser FormSubmit often works when Vercel IPs are blocked (403).
    return buildClientFallback(cfg, { to, subject, html, text }, errors);
  }

  const combined = new Error(errors.join(' | ') || 'Email send failed');
  combined.code = 'EMAIL_SEND_FAILED';
  throw combined;
}

async function emailStatus() {
  const cfg = await resolveMailConfig();
  return {
    owner_email: cfg.owner,
    smtp_configured: cfg.smtpConfigured || oauth2Configured(),
    oauth2_configured: oauth2Configured(),
    resend_configured: Boolean(String(process.env.RESEND_API_KEY || '').trim()),
    fallback_enabled: String(process.env.EMAIL_FALLBACK || 'true').toLowerCase() !== 'false',
    smtp_user_set: Boolean(cfg.user),
    smtp_pass_set: Boolean(cfg.pass),
    smtp_host: cfg.host,
    smtp_port: cfg.port,
  };
}

function buildSaleEmail(order) {
  const items = order.items || [];
  const itemRows = items
    .map((item) => {
      const name = String(item.item_name || 'Item');
      const qty = Number(item.quantity || 0);
      const unit = Number(item.unit_price || 0);
      const line = Number(item.line_total || qty * unit);
      return `<tr>
        <td style="padding:8px;border-bottom:1px solid #eee">${name}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${qty}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(unit)}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(line)}</td>
      </tr>`;
    })
    .join('');

  const subject = `Mocca New Sale · ${order.order_number} · ${money(order.total)}`;
  const html = `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#1c1612;background:#f7f3ee;padding:20px">
  <div style="max-width:640px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #eadfce">
    <div style="background:#6b4632;color:#fff;padding:18px 22px">
      <h1 style="margin:0;font-size:20px">Mocca POS · New Sale</h1>
      <p style="margin:6px 0 0;opacity:.9">${whenPk(order.created_at)}</p>
    </div>
    <div style="padding:22px">
      <p><strong>Order ID:</strong> ${order.id}</p>
      <p><strong>Invoice:</strong> ${order.order_number}</p>
      <p><strong>Date / time:</strong> ${whenPk(order.created_at)}</p>
      <p><strong>Cashier:</strong> ${order.cashier_name || '—'}</p>
      <p><strong>Customer:</strong> ${order.customer_name || 'Walk-in'}</p>
      <p><strong>Payment method:</strong> ${String(order.payment_method || 'cash').toUpperCase()}</p>
      <p><strong>Total amount:</strong> ${money(order.total)}</p>
      <table style="width:100%;border-collapse:collapse;margin-top:16px">
        <thead>
          <tr style="background:#f3e7da">
            <th style="padding:8px;text-align:left">Item</th>
            <th style="padding:8px;text-align:center">Qty</th>
            <th style="padding:8px;text-align:right">Price</th>
            <th style="padding:8px;text-align:right">Line</th>
          </tr>
        </thead>
        <tbody>${itemRows || '<tr><td colspan="4" style="padding:8px">No items</td></tr>'}</tbody>
      </table>
      <table style="width:100%;margin-top:18px">
        <tr><td>Subtotal</td><td style="text-align:right">${money(order.subtotal)}</td></tr>
        <tr><td>Discount</td><td style="text-align:right">${money(order.discount_amount)}</td></tr>
        <tr><td>Tax (${(Number(order.tax_rate || 0) * 100).toFixed(0)}%)</td><td style="text-align:right">${money(order.tax_amount)}</td></tr>
        <tr><td style="padding-top:10px"><strong>Total</strong></td><td style="text-align:right;padding-top:10px"><strong>${money(order.total)}</strong></td></tr>
      </table>
    </div>
  </div>
  </body></html>`;

  return { subject, html };
}

function buildShiftCloseEmail(shift) {
  const subject = `Mocca Shift Closing · ${shift.cashier_name || 'Cashier'} · ${money(shift.total_sales)}`;
  const html = `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#1c1612;background:#f7f3ee;padding:20px">
  <div style="max-width:640px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #eadfce">
    <div style="background:#6b4632;color:#fff;padding:18px 22px">
      <h1 style="margin:0;font-size:20px">Mocca POS · Shift Closing Report</h1>
      <p style="margin:6px 0 0;opacity:.9">Complete sales summary</p>
    </div>
    <div style="padding:22px">
      <p><strong>Cashier:</strong> ${shift.cashier_name || '—'}</p>
      <p><strong>Opening time:</strong> ${whenPk(shift.opened_at)}</p>
      <p><strong>Closing time:</strong> ${whenPk(shift.closed_at)}</p>
      <table style="width:100%;border-collapse:collapse;margin-top:14px">
        <tr><td style="padding:8px;border-bottom:1px solid #eee">Opening cash</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(shift.opening_cash)}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #eee">Cash sales (${shift.cash_orders ?? '—'} orders)</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(shift.cash_sales)}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #eee">Card sales (${shift.card_orders ?? '—'} orders)</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(shift.card_sales)}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #eee">Other sales</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(shift.other_sales)}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #eee"><strong>Total sales</strong> (${shift.order_count ?? 0} orders)</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right"><strong>${money(shift.total_sales)}</strong></td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #eee">Total discount</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(shift.total_discounts)}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #eee">Total tax</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(shift.total_tax)}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #eee">Total expenses</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(shift.total_expenses)}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #eee">Expected cash</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(shift.expected_cash)}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #eee">Actual cash count</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(Math.round(Number(shift.actual_cash || 0)))}</td></tr>
        <tr><td style="padding:8px"><strong>Cash difference</strong></td><td style="padding:8px;text-align:right"><strong>${money(shift.cash_difference)} (${shift.difference_label || '—'})</strong></td></tr>
      </table>
      ${shift.notes ? `<p style="margin-top:16px"><strong>Notes:</strong> ${shift.notes}</p>` : ''}
    </div>
  </div>
  </body></html>`;
  return { subject, html };
}

module.exports = {
  DEFAULT_OWNER_EMAIL,
  getOwnerEmail,
  smtpConfigured: smtpConfiguredSync,
  emailStatus,
  sendMail,
  buildSaleEmail,
  buildShiftCloseEmail,
  money,
  whenPk,
};
