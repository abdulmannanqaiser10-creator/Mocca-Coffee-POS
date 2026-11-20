-- Owner email notifications (sales + shift closing) with dedupe

INSERT INTO settings (key, value) VALUES
  ('owner_email', 'ahmad.cvengineering@gmail.com'),
  ('owner_email_enabled', 'true')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();

CREATE TABLE IF NOT EXISTS owner_email_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_type VARCHAR(40) NOT NULL
    CHECK (notification_type IN ('sale', 'shift_close')),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  shift_id UUID REFERENCES cash_shifts(id) ON DELETE CASCADE,
  recipient VARCHAR(200) NOT NULL,
  subject VARCHAR(300) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  provider_message_id VARCHAR(200),
  error_message TEXT,
  payload TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  CONSTRAINT owner_email_notifications_target_chk CHECK (
    (notification_type = 'sale' AND order_id IS NOT NULL AND shift_id IS NULL)
    OR (notification_type = 'shift_close' AND shift_id IS NOT NULL AND order_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS owner_email_notifications_sale_uidx
  ON owner_email_notifications (order_id)
  WHERE notification_type = 'sale';

CREATE UNIQUE INDEX IF NOT EXISTS owner_email_notifications_shift_uidx
  ON owner_email_notifications (shift_id)
  WHERE notification_type = 'shift_close';

CREATE INDEX IF NOT EXISTS owner_email_notifications_created_idx
  ON owner_email_notifications (created_at DESC);
