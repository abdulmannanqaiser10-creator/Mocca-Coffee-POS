INSERT INTO settings (key, value) VALUES
  ('whatsapp_business_display_number', '+923282849239'),
  ('whatsapp_notify_number', '03425994489'),
  ('whatsapp_enabled', 'true'),
  ('tax_cash_rate', '0.15'),
  ('tax_card_rate', '0.08')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value, updated_at = NOW();
