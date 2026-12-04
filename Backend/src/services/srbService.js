const pool = require('../db/pool');
const { roundMoney: money } = require('../utils/money');
const { encryptSecret, decryptSecret } = require('../utils/secretCrypto');

const CLOUD_URL = 'https://pos.srb.gos.pk/ePOSGateway/v1/SalesInvoiceService.api';
const LOCAL_URL = 'http://localhost:8282/pos/SalesInvoiceServices';

const SECRET_KEYS = new Set(['srb_pos_key', 'srb_pos_pass']);
const SRB_SETTING_KEYS = [
  'srb_enabled',
  'srb_mode',
  'srb_pos_id',
  'srb_pos_key',
  'srb_pos_user',
  'srb_pos_pass',
  'srb_api_url',
  'srb_trans_type',
  'srb_fallback_tax_rate',
  'srb_ntn',
];

function sanitizeNtn(ntn) {
  let value = String(ntn || '').trim();
  value = value.replace(/^[Ss]/, '');
  value = value.replace(/-.*$/, '');
  return value.trim();
}

function stripBusinessName(name) {
  return String(name || '')
    .replace(/[^A-Za-z0-9 ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function defaultApiUrl(mode) {
  return mode === 'local' ? LOCAL_URL : CLOUD_URL;
}

function optionalField(value) {
  const v = value != null ? String(value).trim() : '';
  return v === '' ? 'N/A' : v;
}

function modeOfPay(paymentMethod) {
  const m = String(paymentMethod || 'cash').toLowerCase();
  if (m === 'card') return 'Card';
  if (m === 'mobile' || m === 'online') return 'Online';
  if (m === 'other') return 'Other';
  return 'Cash';
}

function formatInvoiceDateTime(value) {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return now.toISOString().slice(0, 19).replace('T', ' ');
  }
  // Asia/Karachi wall clock via en-CA parts
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

async function loadSettingsMap(client = pool) {
  const result = await client.query(
    `SELECT key, value FROM settings WHERE key = ANY($1::text[])`,
    [SRB_SETTING_KEYS]
  );
  return Object.fromEntries(result.rows.map((r) => [r.key, r.value]));
}

async function loadRestaurantName(client = pool) {
  const result = await client.query(
    `SELECT value FROM settings WHERE key = 'restaurant_name' LIMIT 1`
  );
  return stripBusinessName(result.rows[0]?.value || 'Mocca');
}

function publicConfigFromMap(map) {
  const mode = String(map.srb_mode || 'cloud').toLowerCase() === 'local' ? 'local' : 'cloud';
  const transType =
    String(map.srb_trans_type || 'Test').toLowerCase() === 'live' ? 'Live' : 'Test';
  return {
    enabled: String(map.srb_enabled || 'false') === 'true',
    mode,
    pos_id: map.srb_pos_id || '',
    pos_user: map.srb_pos_user || '',
    api_url: map.srb_api_url || defaultApiUrl(mode),
    trans_type: transType,
    fallback_tax_rate: String(map.srb_fallback_tax_rate ?? '15'),
    ntn: map.srb_ntn || '',
    pos_key_set: Boolean(decryptSecret(map.srb_pos_key || '')),
    pos_pass_set: Boolean(decryptSecret(map.srb_pos_pass || '')),
    // Never return secrets
    pos_key: '',
    pos_pass: '',
  };
}

async function getPublicConfig(client = pool) {
  const map = await loadSettingsMap(client);
  return publicConfigFromMap(map);
}

async function getPrivateConfig(client = pool) {
  const map = await loadSettingsMap(client);
  const publicCfg = publicConfigFromMap(map);
  return {
    ...publicCfg,
    pos_key: decryptSecret(map.srb_pos_key || ''),
    pos_pass: decryptSecret(map.srb_pos_pass || ''),
    restaurant_name: await loadRestaurantName(client),
  };
}

async function saveConfig(body, client = pool) {
  const current = await loadSettingsMap(client);
  const next = { ...current };

  if (body.enabled != null) next.srb_enabled = body.enabled ? 'true' : 'false';
  if (body.mode != null) {
    next.srb_mode = String(body.mode).toLowerCase() === 'local' ? 'local' : 'cloud';
  }
  if (body.pos_id != null) next.srb_pos_id = String(body.pos_id).trim();
  if (body.pos_user != null) next.srb_pos_user = String(body.pos_user).trim();
  if (body.api_url != null) next.srb_api_url = String(body.api_url).trim();
  if (body.trans_type != null) {
    next.srb_trans_type =
      String(body.trans_type).toLowerCase() === 'live' ? 'Live' : 'Test';
  }
  if (body.fallback_tax_rate != null) {
    const rate = Number(body.fallback_tax_rate);
    if (Number.isNaN(rate) || rate < 0 || rate > 100) {
      const err = new Error('Fallback tax rate must be between 0 and 100');
      err.status = 400;
      throw err;
    }
    next.srb_fallback_tax_rate = String(rate);
  }
  if (body.ntn != null) next.srb_ntn = sanitizeNtn(body.ntn);

  // Keep existing secrets when blank password fields are submitted.
  if (body.pos_key != null && String(body.pos_key).trim()) {
    next.srb_pos_key = encryptSecret(String(body.pos_key).trim());
  }
  if (body.pos_pass != null && String(body.pos_pass).trim()) {
    next.srb_pos_pass = encryptSecret(String(body.pos_pass).trim());
  }

  // If API URL empty, fill default for mode.
  if (!next.srb_api_url) {
    next.srb_api_url = defaultApiUrl(next.srb_mode === 'local' ? 'local' : 'cloud');
  }

  for (const key of SRB_SETTING_KEYS) {
    if (!(key in next)) continue;
    let value = next[key] ?? '';
    if (SECRET_KEYS.has(key) && value && !String(value).startsWith('enc:v1:')) {
      value = encryptSecret(value);
    }
    await client.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, String(value)]
    );
  }

  return getPublicConfig(client);
}

function validateConfig(cfg, { forSubmit = false } = {}) {
  const errors = [];
  const posId = Number(cfg.pos_id);
  if (!posId || posId <= 0) errors.push('POS ID is required');
  if (!sanitizeNtn(cfg.ntn)) errors.push('Registered NTN is required');
  if (!stripBusinessName(cfg.restaurant_name || 'Mocca')) {
    errors.push('Restaurant name is required in Settings');
  }
  if (cfg.mode === 'cloud') {
    if (!cfg.pos_user) errors.push('POS_USER is required for Cloud API mode');
    if (!cfg.pos_pass) errors.push('POS_PASS is required for Cloud API mode');
  }
  if (forSubmit && !cfg.enabled) errors.push('SRB Integration is disabled');
  if (!cfg.api_url) errors.push('API URL is required');
  return errors;
}

function resolveRatePercent(order, cfg) {
  const orderRate = Number(order.tax_rate);
  if (!Number.isNaN(orderRate) && orderRate > 0) {
    return money(orderRate * 100);
  }
  const fallback = Number(cfg.fallback_tax_rate);
  if (!Number.isNaN(fallback) && fallback >= 0) return money(fallback);
  return 0;
}

function buildPayload(order, cfg, { forceTransType = null } = {}) {
  const saleValue = money(Number(order.subtotal || 0));
  const discountAmount = money(Number(order.discount_amount || 0));
  const serviceCharges = 0;
  const extraCharges = 0;
  const rateValue = resolveRatePercent(order, cfg);
  // Official SRB formula (§8): tax on (sale + service + extra), discount applied after tax.
  const taxAmount = money((saleValue + serviceCharges + extraCharges) * (rateValue / 100));
  const netAmount = money(
    saleValue + serviceCharges + extraCharges + taxAmount - discountAmount
  );

  const payload = {
    posId: Number(cfg.pos_id),
    name: stripBusinessName(cfg.restaurant_name || 'Mocca'),
    ntn: sanitizeNtn(cfg.ntn),
    invoiceDateTime: formatInvoiceDateTime(order.created_at),
    invoiceType: 1,
    invoiceId: String(order.order_number || order.id).slice(0, 40),
    rateValue,
    saleValue,
    taxAmount,
    discountAmount,
    serviceCharges,
    extraCharges,
    netAmount,
    consumerName: optionalField(
      order.customer_name && String(order.customer_name).toLowerCase() !== 'walk-in'
        ? order.customer_name
        : null
    ),
    consumerMobile: 'N/A',
    consumerEmail: 'N/A',
    consumerNTN: 'N/A',
    address: 'N/A',
    cpcCode: 'N/A',
    extraInf: 'N/A',
    modeOfPay: modeOfPay(order.payment_method),
    transType: forceTransType || cfg.trans_type || 'Test',
  };

  if (cfg.mode === 'cloud') {
    payload.posUser = String(cfg.pos_user || '');
    payload.posPass = String(cfg.pos_pass || '');
  }

  return payload;
}

function redactPayload(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const copy = { ...payload };
  if (copy.posPass) copy.posPass = '***';
  if (copy.posKey) copy.posKey = '***';
  return copy;
}

async function postToSrb(apiUrl, payload, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await response.text();
    let body = {};
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      body = { rawText: text?.slice(0, 500) || '' };
    }
    return { httpStatus: response.status, body };
  } finally {
    clearTimeout(timer);
  }
}

function parseSrbResponse(httpStatus, body) {
  const resCode = body?.resCode != null ? String(body.resCode) : null;
  const srbInvoiceId = body?.srbInvoiceId || null;
  const qrCodeLink = body?.QRCodeLink || body?.qrCodeLink || null;
  const valid = resCode === '00' && httpStatus === 200 && Boolean(srbInvoiceId);
  let error = null;
  if (!valid) {
    if (body?.error) error = String(body.error);
    else if (body?.['Required Parameter(s) Missing']) {
      error = `Missing required parameter(s): ${body['Required Parameter(s) Missing']}`;
    } else if (httpStatus >= 500) error = `SRB service error (HTTP ${httpStatus})`;
    else error = `SRB rejected the invoice (resCode ${resCode || '?'})`;
  }
  return { valid, resCode, srbInvoiceId, qrCodeLink, error, body };
}

async function testConnection() {
  const cfg = await getPrivateConfig();
  const errors = validateConfig(cfg);
  if (errors.length) {
    return {
      success: false,
      connected: false,
      message: errors.join(' '),
      errors,
    };
  }

  const probeOrder = {
    id: null,
    order_number: `CONN${Date.now().toString().slice(-10)}`,
    created_at: new Date().toISOString(),
    subtotal: 100,
    discount_amount: 0,
    tax_rate: Number(cfg.fallback_tax_rate || 15) / 100,
    payment_method: 'cash',
    customer_name: null,
  };

  const payload = buildPayload(probeOrder, cfg, { forceTransType: 'Test' });
  try {
    const { httpStatus, body } = await postToSrb(cfg.api_url, payload, 15000);
    const parsed = parseSrbResponse(httpStatus, body);
    if (parsed.valid) {
      return {
        success: true,
        connected: true,
        message: `Connected to SRB successfully (Test). Invoice ${parsed.srbInvoiceId}`,
        res_code: parsed.resCode,
        srb_invoice_id: parsed.srbInvoiceId,
        mode: cfg.mode,
        api_url: cfg.api_url,
      };
    }
    // Reachable but rejected — still useful connectivity signal when auth/format issues.
    const authFail =
      /credential|posuser|pospass|not register|unauthorized/i.test(parsed.error || '') ||
      parsed.resCode === '01';
    return {
      success: false,
      connected: httpStatus > 0 && httpStatus < 500,
      message: parsed.error || 'SRB connection test failed',
      res_code: parsed.resCode,
      http_status: httpStatus,
      mode: cfg.mode,
      api_url: cfg.api_url,
      auth_error: authFail,
    };
  } catch (err) {
    const aborted = err.name === 'AbortError';
    return {
      success: false,
      connected: false,
      message: aborted
        ? 'SRB connection timed out. Check API URL / local connector.'
        : err.message || 'Unable to reach SRB API',
      mode: cfg.mode,
      api_url: cfg.api_url,
    };
  }
}

async function upsertSubmission(orderId, patch, client = pool) {
  const existing = await client.query(
    `SELECT id FROM srb_invoice_submissions WHERE order_id = $1 LIMIT 1`,
    [orderId]
  );
  if (existing.rows[0]) {
    const fields = [];
    const params = [];
    for (const [key, value] of Object.entries(patch)) {
      params.push(value);
      fields.push(`${key} = $${params.length}`);
    }
    params.push(orderId);
    await client.query(
      `UPDATE srb_invoice_submissions
       SET ${fields.join(', ')}, updated_at = NOW()
       WHERE order_id = $${params.length}`,
      params
    );
    return existing.rows[0].id;
  }

  const result = await client.query(
    `INSERT INTO srb_invoice_submissions (
       order_id, invoice_id, srb_invoice_id, qr_code_link, status, res_code,
       mode, trans_type, request_payload, response_payload, error_message,
       attempt_count, submitted_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING id`,
    [
      orderId,
      patch.invoice_id,
      patch.srb_invoice_id || null,
      patch.qr_code_link || null,
      patch.status || 'pending',
      patch.res_code || null,
      patch.mode || null,
      patch.trans_type || null,
      patch.request_payload ? JSON.stringify(patch.request_payload) : null,
      patch.response_payload ? JSON.stringify(patch.response_payload) : null,
      patch.error_message || null,
      patch.attempt_count || 1,
      patch.submitted_at || null,
    ]
  );
  return result.rows[0].id;
}

async function submitOrderToSrb(order, { client = pool, force = false } = {}) {
  const cfg = await getPrivateConfig(client);

  if (!cfg.enabled) {
    return {
      success: false,
      skipped: true,
      status: 'skipped',
      message: 'SRB Integration is disabled',
    };
  }

  // Duplicate prevention: already submitted successfully.
  if (!force && order.srb_invoice_id && order.srb_status === 'submitted') {
    return {
      success: true,
      duplicate: true,
      status: 'submitted',
      srb_invoice_id: order.srb_invoice_id,
      qr_code_link: order.srb_qr_code_link,
      message: 'SRB invoice already submitted for this order',
    };
  }

  const prior = await client.query(
    `SELECT * FROM srb_invoice_submissions WHERE order_id = $1 LIMIT 1`,
    [order.id]
  );
  if (!force && prior.rows[0]?.status === 'submitted' && prior.rows[0].srb_invoice_id) {
    await client.query(
      `UPDATE orders
       SET srb_invoice_id = COALESCE(srb_invoice_id, $2),
           srb_qr_code_link = COALESCE(srb_qr_code_link, $3),
           srb_status = 'submitted',
           updated_at = NOW()
       WHERE id = $1`,
      [order.id, prior.rows[0].srb_invoice_id, prior.rows[0].qr_code_link]
    );
    return {
      success: true,
      duplicate: true,
      status: 'submitted',
      srb_invoice_id: prior.rows[0].srb_invoice_id,
      qr_code_link: prior.rows[0].qr_code_link,
      message: 'SRB invoice already submitted for this order',
    };
  }

  const errors = validateConfig(cfg, { forSubmit: true });
  if (errors.length) {
    await upsertSubmission(
      order.id,
      {
        invoice_id: String(order.order_number || order.id),
        status: 'failed',
        error_message: errors.join(' '),
        attempt_count: (prior.rows[0]?.attempt_count || 0) + 1,
        mode: cfg.mode,
        trans_type: cfg.trans_type,
      },
      client
    );
    await client.query(
      `UPDATE orders SET srb_status = 'failed', updated_at = NOW() WHERE id = $1`,
      [order.id]
    );
    return { success: false, status: 'failed', message: errors.join(' '), errors };
  }

  const payload = buildPayload(order, cfg);
  const attempt = (prior.rows[0]?.attempt_count || 0) + 1;

  try {
    const { httpStatus, body } = await postToSrb(cfg.api_url, payload, 12000);
    const parsed = parseSrbResponse(httpStatus, body);

    if (parsed.valid) {
      await upsertSubmission(
        order.id,
        {
          invoice_id: payload.invoiceId,
          srb_invoice_id: parsed.srbInvoiceId,
          qr_code_link: parsed.qrCodeLink,
          status: 'submitted',
          res_code: parsed.resCode,
          mode: cfg.mode,
          trans_type: payload.transType,
          request_payload: redactPayload(payload),
          response_payload: parsed.body,
          error_message: null,
          attempt_count: attempt,
          submitted_at: new Date().toISOString(),
        },
        client
      );
      await client.query(
        `UPDATE orders
         SET srb_invoice_id = $2,
             srb_qr_code_link = $3,
             srb_status = 'submitted',
             updated_at = NOW()
         WHERE id = $1`,
        [order.id, parsed.srbInvoiceId, parsed.qrCodeLink]
      );
      return {
        success: true,
        status: 'submitted',
        srb_invoice_id: parsed.srbInvoiceId,
        qr_code_link: parsed.qrCodeLink,
        res_code: parsed.resCode,
        message: 'SRB invoice submitted',
      };
    }

    // Duplicate invoice id at SRB — treat as non-fatal duplicate if we can recover.
    const isDuplicate = /duplicate/i.test(parsed.error || '');
    await upsertSubmission(
      order.id,
      {
        invoice_id: payload.invoiceId,
        srb_invoice_id: parsed.srbInvoiceId || null,
        qr_code_link: parsed.qrCodeLink || null,
        status: isDuplicate ? 'duplicate' : 'failed',
        res_code: parsed.resCode,
        mode: cfg.mode,
        trans_type: payload.transType,
        request_payload: redactPayload(payload),
        response_payload: parsed.body,
        error_message: parsed.error,
        attempt_count: attempt,
        submitted_at: null,
      },
      client
    );
    await client.query(
      `UPDATE orders SET srb_status = $2, updated_at = NOW() WHERE id = $1`,
      [order.id, isDuplicate ? 'duplicate' : 'failed']
    );
    return {
      success: false,
      status: isDuplicate ? 'duplicate' : 'failed',
      message: parsed.error || 'SRB submission failed',
      res_code: parsed.resCode,
    };
  } catch (err) {
    const message =
      err.name === 'AbortError'
        ? 'SRB request timed out'
        : err.message || 'SRB request failed';
    await upsertSubmission(
      order.id,
      {
        invoice_id: payload.invoiceId,
        status: 'failed',
        mode: cfg.mode,
        trans_type: payload.transType,
        request_payload: redactPayload(payload),
        error_message: message,
        attempt_count: attempt,
      },
      client
    );
    await client.query(
      `UPDATE orders SET srb_status = 'failed', updated_at = NOW() WHERE id = $1`,
      [order.id]
    );
    return { success: false, status: 'failed', message };
  }
}

module.exports = {
  SRB_SETTING_KEYS,
  SECRET_KEYS,
  CLOUD_URL,
  LOCAL_URL,
  getPublicConfig,
  getPrivateConfig,
  saveConfig,
  testConnection,
  submitOrderToSrb,
  validateConfig,
  publicConfigFromMap,
  sanitizeNtn,
};
