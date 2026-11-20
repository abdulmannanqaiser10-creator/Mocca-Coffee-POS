-- Point owner notifications to Lexcore Solutions inbox
INSERT INTO settings (key, value, updated_at) VALUES
  ('owner_email', 'lexcoresolutions@gmail.com', NOW()),
  ('owner_email_enabled', 'true', NOW())
ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value,
      updated_at = NOW();
