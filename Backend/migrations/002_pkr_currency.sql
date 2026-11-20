-- Switch app currency to Pakistani Rupees

INSERT INTO settings (key, value, updated_at) VALUES
  ('currency', 'PKR', NOW()),
  ('currency_symbol', 'Rs.', NOW())
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();

UPDATE settings SET value = 'Rs.', updated_at = NOW() WHERE key = 'currency_symbol';
UPDATE settings SET value = 'PKR', updated_at = NOW() WHERE key = 'currency';

-- Convert USD-scale catalog prices to rounded PKR once
DO $$
BEGIN
  IF (SELECT COALESCE(AVG(price), 0) FROM menu_items) < 100 THEN
    UPDATE menu_items
    SET price = ROUND(price * 280 / 10) * 10,
        updated_at = NOW();
  END IF;
END $$;
