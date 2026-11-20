-- Size variants for menu items + richer order line details

CREATE TABLE IF NOT EXISTS menu_item_sizes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  size_name VARCHAR(80) NOT NULL,
  price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (menu_item_id, size_name)
);

CREATE INDEX IF NOT EXISTS menu_item_sizes_item_idx ON menu_item_sizes(menu_item_id);

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS size_id UUID REFERENCES menu_item_sizes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS size_name VARCHAR(80);

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS client_request_id VARCHAR(100);

CREATE UNIQUE INDEX IF NOT EXISTS orders_client_request_id_uidx
  ON orders(client_request_id)
  WHERE client_request_id IS NOT NULL;
