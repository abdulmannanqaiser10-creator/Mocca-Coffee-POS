-- Remove WhatsApp and owner-email notification tables/settings.
-- Tax settings are intentionally preserved.

DROP TABLE IF EXISTS whatsapp_notifications;
DROP TABLE IF EXISTS owner_email_notifications;

DELETE FROM settings
WHERE key LIKE 'whatsapp%'
   OR key LIKE 'owner_email%'
   OR key LIKE 'smtp_%';
