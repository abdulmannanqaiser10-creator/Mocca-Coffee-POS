-- Additive: POS popup acknowledgement + link to completed POS sale

ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ;
ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS pos_order_id UUID;
ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS source VARCHAR(40) DEFAULT 'digital_menu';
ALTER TABLE digital_menu_orders ADD COLUMN IF NOT EXISTS item_count INTEGER DEFAULT 0;

UPDATE digital_menu_orders SET source = 'digital_menu' WHERE source IS NULL;
UPDATE digital_menu_orders SET item_count = 0 WHERE item_count IS NULL;

CREATE INDEX IF NOT EXISTS idx_digital_menu_orders_unacked
  ON digital_menu_orders (created_at DESC);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS source VARCHAR(40);

CREATE INDEX IF NOT EXISTS idx_orders_source ON orders (source);
