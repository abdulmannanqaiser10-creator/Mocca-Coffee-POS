-- Point owner sale/shift notifications to Mocca Daraz Gmail
INSERT INTO settings (key, value, updated_at) VALUES
  ('owner_email', 'moccadaraz@gmail.com', NOW()),
  ('owner_email_enabled', 'true', NOW()),
  ('smtp_user', 'moccadaraz@gmail.com', NOW())
ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value,
      updated_at = NOW();
