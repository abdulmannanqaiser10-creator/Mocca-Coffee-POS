-- Printer roles for Bill / KOT routing
ALTER TABLE printer_settings
  ADD COLUMN IF NOT EXISTS printer_role VARCHAR(20) NOT NULL DEFAULT 'both'
    CHECK (printer_role IN ('bill', 'kot', 'both'));

ALTER TABLE printer_settings
  ADD COLUMN IF NOT EXISTS device_label VARCHAR(200);

-- Print preferences in settings
INSERT INTO settings (key, value) VALUES
  ('bill_printer_id', ''),
  ('kot_printer_id', ''),
  ('print_mode', 'separate'),
  ('whatsapp_notify_number', '03425994489'),
  ('whatsapp_enabled', 'true')
ON CONFLICT (key) DO NOTHING;

-- Deduplicate WhatsApp sale notifications per order/document
CREATE TABLE IF NOT EXISTS whatsapp_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  order_number VARCHAR(50) NOT NULL,
  document_type VARCHAR(20) NOT NULL CHECK (document_type IN ('bill', 'kot', 'sale')),
  phone VARCHAR(30) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  provider_message_id VARCHAR(120),
  error_message TEXT,
  payload TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, document_type)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_notifications_order
  ON whatsapp_notifications(order_id);
