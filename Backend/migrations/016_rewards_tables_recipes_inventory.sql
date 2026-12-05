-- Rewards, dining tables, ingredient inventory, recipes, purchases

-- Customers: phone as primary lookup key
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_phone_unique
  ON customers (LOWER(TRIM(phone)))
  WHERE phone IS NOT NULL AND TRIM(phone) <> '';

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS reward_points INTEGER NOT NULL DEFAULT 0;

-- Sync legacy loyalty_points into reward_points once
UPDATE customers
SET reward_points = GREATEST(COALESCE(reward_points, 0), COALESCE(loyalty_points, 0))
WHERE COALESCE(loyalty_points, 0) > COALESCE(reward_points, 0);

CREATE TABLE IF NOT EXISTS reward_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  customer_phone VARCHAR(40) NOT NULL,
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  points INTEGER NOT NULL,
  balance_after INTEGER NOT NULL DEFAULT 0,
  transaction_type VARCHAR(40) NOT NULL
    CHECK (transaction_type IN ('earn', 'redeem', 'adjust', 'refund')),
  reason TEXT,
  created_by UUID REFERENCES staff(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reward_earn_once_per_order
  ON reward_transactions (order_id)
  WHERE transaction_type = 'earn' AND order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reward_redeem_once_per_order
  ON reward_transactions (order_id)
  WHERE transaction_type = 'redeem' AND order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reward_tx_phone ON reward_transactions (customer_phone);
CREATE INDEX IF NOT EXISTS idx_reward_tx_created ON reward_transactions (created_at DESC);

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS customer_phone VARCHAR(40),
  ADD COLUMN IF NOT EXISTS reward_points_earned INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reward_points_redeemed INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reward_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recipe_stock_applied BOOLEAN NOT NULL DEFAULT FALSE;

-- Dining tables / QR digital menu
CREATE TABLE IF NOT EXISTS dining_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_number INTEGER NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  public_path VARCHAR(255) NOT NULL,
  public_url TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO dining_tables (table_number, name, public_path, public_url)
VALUES
  (1, 'Table 1', '/Digitalmenu/t/1', 'https://mocca-pos-lahore.vercel.app/Digitalmenu/t/1'),
  (2, 'Table 2', '/Digitalmenu/t/2', 'https://mocca-pos-lahore.vercel.app/Digitalmenu/t/2')
ON CONFLICT (table_number) DO UPDATE
SET name = EXCLUDED.name,
    public_path = EXCLUDED.public_path,
    public_url = EXCLUDED.public_url,
    updated_at = NOW();

-- Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  contact_name VARCHAR(120),
  phone VARCHAR(40),
  email VARCHAR(160),
  payment_terms VARCHAR(120),
  address TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_name_unique ON suppliers (LOWER(TRIM(name)));

-- Ingredient inventory (separate from finished-goods menu inventory)
CREATE TABLE IF NOT EXISTS ingredients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  category VARCHAR(80),
  sku VARCHAR(80),
  unit VARCHAR(20) NOT NULL DEFAULT 'pcs'
    CHECK (unit IN ('kg', 'g', 'liter', 'ml', 'pcs')),
  quantity NUMERIC(14,4) NOT NULL DEFAULT 0,
  min_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
  purchase_price NUMERIC(12,4) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12,4),
  supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  expiry_date DATE,
  notes VARCHAR(500),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_estimated BOOLEAN NOT NULL DEFAULT FALSE,
  price_unverified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ingredients_name_unique ON ingredients (LOWER(TRIM(name)));
CREATE UNIQUE INDEX IF NOT EXISTS idx_ingredients_sku_unique
  ON ingredients (LOWER(TRIM(sku)))
  WHERE sku IS NOT NULL AND TRIM(sku) <> '';

CREATE TABLE IF NOT EXISTS ingredient_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ingredient_id UUID NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  movement_type VARCHAR(30) NOT NULL
    CHECK (movement_type IN (
      'Opening', 'Purchase', 'Stock In', 'Stock Out', 'Waste',
      'Adjustment', 'Return', 'Sale'
    )),
  quantity_change NUMERIC(14,4) NOT NULL,
  quantity_before NUMERIC(14,4) NOT NULL,
  quantity_after NUMERIC(14,4) NOT NULL,
  unit VARCHAR(20),
  reference VARCHAR(120),
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  purchase_id UUID,
  notes TEXT,
  created_by UUID REFERENCES staff(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ingredient_movements_ing ON ingredient_movements (ingredient_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ingredient_sale_once
  ON ingredient_movements (order_id, ingredient_id)
  WHERE movement_type = 'Sale' AND order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_ingredient_return_once
  ON ingredient_movements (order_id, ingredient_id)
  WHERE movement_type = 'Return' AND order_id IS NOT NULL;

-- Purchases / POs
CREATE TABLE IF NOT EXISTS purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number VARCHAR(40) NOT NULL UNIQUE,
  supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  invoice_number VARCHAR(80),
  purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'Draft'
    CHECK (status IN ('Draft', 'Sent', 'Received', 'Cancelled')),
  notes TEXT,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  received_at TIMESTAMPTZ,
  created_by UUID REFERENCES staff(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  ingredient_id UUID NOT NULL REFERENCES ingredients(id) ON DELETE RESTRICT,
  quantity NUMERIC(14,4) NOT NULL,
  unit VARCHAR(20) NOT NULL,
  unit_cost NUMERIC(12,4) NOT NULL DEFAULT 0,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0
);

ALTER TABLE ingredient_movements
  DROP CONSTRAINT IF EXISTS ingredient_movements_purchase_id_fkey;
ALTER TABLE ingredient_movements
  ADD CONSTRAINT ingredient_movements_purchase_id_fkey
  FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE SET NULL;

-- Recipes
CREATE TABLE IF NOT EXISTS recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  menu_item_id UUID NOT NULL UNIQUE REFERENCES menu_items(id) ON DELETE RESTRICT,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_estimated BOOLEAN NOT NULL DEFAULT FALSE,
  servings INTEGER NOT NULL DEFAULT 1 CHECK (servings >= 1),
  prep_time_minutes INTEGER NOT NULL DEFAULT 0,
  cook_time_minutes INTEGER NOT NULL DEFAULT 0,
  selling_price NUMERIC(12,2),
  instructions TEXT,
  notes VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  ingredient_id UUID NOT NULL REFERENCES ingredients(id) ON DELETE RESTRICT,
  quantity NUMERIC(14,4) NOT NULL CHECK (quantity > 0),
  unit VARCHAR(20) NOT NULL
    CHECK (unit IN ('kg', 'g', 'liter', 'ml', 'pcs')),
  UNIQUE (recipe_id, ingredient_id)
);

CREATE TABLE IF NOT EXISTS supplier_ingredients (
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  ingredient_id UUID NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  PRIMARY KEY (supplier_id, ingredient_id)
);

INSERT INTO settings (key, value, updated_at) VALUES
  ('reward_points_per_order', '5', NOW()),
  ('reward_redeem_points', '10', NOW()),
  ('reward_redeem_discount_percent', '5', NOW()),
  ('digital_menu_base_url', 'https://mocca-pos-lahore.vercel.app', NOW())
ON CONFLICT (key) DO NOTHING;
