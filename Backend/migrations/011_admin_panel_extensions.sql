-- Inventory extras for Admin inventory management
ALTER TABLE inventory
  ADD COLUMN IF NOT EXISTS purchase_price NUMERIC(12, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS supplier VARCHAR(150),
  ADD COLUMN IF NOT EXISTS expiry_date DATE;

-- Expense extras
ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(40) DEFAULT 'cash',
  ADD COLUMN IF NOT EXISTS receipt_url TEXT;
