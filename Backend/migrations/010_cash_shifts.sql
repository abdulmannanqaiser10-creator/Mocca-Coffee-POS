-- Cashier shift opening / closing with linked sales & expenses

CREATE TABLE IF NOT EXISTS cash_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  cashier_id UUID NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
  cashier_name VARCHAR(150) NOT NULL,
  opening_cash NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  cash_sales NUMERIC(12, 2),
  card_sales NUMERIC(12, 2),
  other_sales NUMERIC(12, 2),
  total_sales NUMERIC(12, 2),
  total_expenses NUMERIC(12, 2),
  expected_cash NUMERIC(12, 2),
  actual_cash NUMERIC(12, 2),
  cash_difference NUMERIC(12, 2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS cash_shifts_one_open_per_cashier
  ON cash_shifts (cashier_id)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS cash_shifts_opened_at_idx ON cash_shifts (opened_at DESC);
CREATE INDEX IF NOT EXISTS cash_shifts_status_idx ON cash_shifts (status);

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS shift_id UUID REFERENCES cash_shifts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS orders_shift_id_idx ON orders (shift_id);

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS shift_id UUID REFERENCES cash_shifts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS expenses_shift_id_idx ON expenses (shift_id);
