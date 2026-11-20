-- Notification recipient for Confirm Bill & KOT new-sale alerts
UPDATE settings
SET value = '03425994489', updated_at = NOW()
WHERE key = 'whatsapp_notify_number';

INSERT INTO settings (key, value)
VALUES ('whatsapp_notify_number', '03425994489')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value, updated_at = NOW();

-- POS / contact number associated with this business (display / reference)
INSERT INTO settings (key, value)
VALUES ('whatsapp_business_display_number', '03282849239')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value, updated_at = NOW();
