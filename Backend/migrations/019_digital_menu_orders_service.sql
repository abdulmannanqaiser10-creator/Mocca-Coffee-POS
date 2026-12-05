-- Digital menu guest orders + service requests (waiter / bill).
-- Does not alter finished POS order history schema.

CREATE TABLE IF NOT EXISTS digital_menu_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number VARCHAR(40) NOT NULL UNIQUE,
  table_number INTEGER,
  dining_type VARCHAR(20) NOT NULL DEFAULT 'dine-in'
    CHECK (dining_type IN ('dine-in', 'takeaway')),
  payment_method VARCHAR(40) NOT NULL DEFAULT 'counter',
  customer_phone VARCHAR(40),
  customer_name VARCHAR(160),
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(8,4) NOT NULL DEFAULT 0.10,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'seen', 'accepted', 'cancelled')),
  seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_digital_menu_orders_status_created
  ON digital_menu_orders (status, created_at DESC);

CREATE TABLE IF NOT EXISTS digital_service_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type VARCHAR(40) NOT NULL
    CHECK (request_type IN ('call_waiter', 'request_bill')),
  table_number INTEGER,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'seen', 'done')),
  notes TEXT,
  seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_digital_service_requests_status_created
  ON digital_service_requests (status, created_at DESC);

-- Ensure Tables 1–4 exist for checkout chips / QR coverage
INSERT INTO dining_tables (table_number, name, public_path, public_url)
VALUES
  (1, 'Table 1', '/Digitalmenu/t/1', 'https://mocca-pos-lahore.vercel.app/Digitalmenu/t/1'),
  (2, 'Table 2', '/Digitalmenu/t/2', 'https://mocca-pos-lahore.vercel.app/Digitalmenu/t/2'),
  (3, 'Table 3', '/Digitalmenu/t/3', 'https://mocca-pos-lahore.vercel.app/Digitalmenu/t/3'),
  (4, 'Table 4', '/Digitalmenu/t/4', 'https://mocca-pos-lahore.vercel.app/Digitalmenu/t/4')
ON CONFLICT (table_number) DO UPDATE
SET name = EXCLUDED.name,
    public_path = EXCLUDED.public_path,
    is_active = TRUE,
    updated_at = NOW();
