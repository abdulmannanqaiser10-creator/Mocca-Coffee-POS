-- Soft-reset dashboard stats without deleting historical orders
INSERT INTO settings (key, value)
VALUES ('dashboard_reset_at', NOW()::text)
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value, updated_at = NOW();

UPDATE settings SET value = '0.15' WHERE key = 'tax_cash_rate';
UPDATE settings SET value = '0.08' WHERE key = 'tax_card_rate';
INSERT INTO settings (key, value) VALUES
  ('tax_cash_rate', '0.15'),
  ('tax_card_rate', '0.08')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  category VARCHAR(100) DEFAULT 'general',
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  notes TEXT,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by UUID REFERENCES staff(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date DESC);
