-- Configurable reward redemption offers + ensure dining tables can grow beyond 1–4

CREATE TABLE IF NOT EXISTS reward_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  points_required INTEGER NOT NULL CHECK (points_required > 0),
  discount_percent NUMERIC(6,2) NOT NULL CHECK (discount_percent > 0 AND discount_percent <= 100),
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reward_offers_active_sort
  ON reward_offers (is_active, sort_order ASC, points_required ASC);

INSERT INTO reward_offers (name, points_required, discount_percent, description, sort_order)
SELECT '10% Discount', 20, 10, 'Redeem 20 points for 10% off', 1
WHERE NOT EXISTS (SELECT 1 FROM reward_offers LIMIT 1);

INSERT INTO reward_offers (name, points_required, discount_percent, description, sort_order)
SELECT '20% Discount', 40, 20, 'Redeem 40 points for 20% off', 2
WHERE (SELECT COUNT(*) FROM reward_offers) = 1;
