-- SRB (Sindh Revenue Board) POS e-invoicing integration

CREATE TABLE IF NOT EXISTS srb_invoice_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  invoice_id VARCHAR(80) NOT NULL,
  srb_invoice_id VARCHAR(80),
  qr_code_link TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'submitted', 'failed', 'skipped', 'duplicate')),
  res_code VARCHAR(20),
  mode VARCHAR(20),
  trans_type VARCHAR(10),
  request_payload JSONB,
  response_payload JSONB,
  error_message TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS srb_invoice_submissions_status_idx
  ON srb_invoice_submissions (status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS srb_invoice_submissions_invoice_id_idx
  ON srb_invoice_submissions (invoice_id);

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS srb_invoice_id VARCHAR(80),
  ADD COLUMN IF NOT EXISTS srb_qr_code_link TEXT,
  ADD COLUMN IF NOT EXISTS srb_status VARCHAR(30);

CREATE INDEX IF NOT EXISTS orders_srb_invoice_id_idx
  ON orders (srb_invoice_id)
  WHERE srb_invoice_id IS NOT NULL;

INSERT INTO settings (key, value, updated_at) VALUES
  ('srb_enabled', 'false', NOW()),
  ('srb_mode', 'cloud', NOW()),
  ('srb_pos_id', '', NOW()),
  ('srb_pos_key', '', NOW()),
  ('srb_pos_user', '', NOW()),
  ('srb_pos_pass', '', NOW()),
  ('srb_api_url', 'https://pos.srb.gos.pk/ePOSGateway/v1/SalesInvoiceService.api', NOW()),
  ('srb_trans_type', 'Test', NOW()),
  ('srb_fallback_tax_rate', '15', NOW()),
  ('srb_ntn', '', NOW())
ON CONFLICT (key) DO NOTHING;
