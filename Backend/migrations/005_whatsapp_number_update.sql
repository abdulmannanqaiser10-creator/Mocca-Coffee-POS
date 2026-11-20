UPDATE settings
SET value = '03202100438', updated_at = NOW()
WHERE key = 'whatsapp_notify_number';

INSERT INTO settings (key, value)
VALUES ('whatsapp_notify_number', '03202100438')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value, updated_at = NOW();
