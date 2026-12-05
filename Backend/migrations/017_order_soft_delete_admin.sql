-- Soft-delete support for admin order management

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES staff(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delete_reason TEXT,
  ADD COLUMN IF NOT EXISTS order_type VARCHAR(30) DEFAULT 'takeaway',
  ADD COLUMN IF NOT EXISTS table_number INTEGER NULL,
  ADD COLUMN IF NOT EXISTS payment_status VARCHAR(30) DEFAULT 'paid';

UPDATE orders
SET order_type = 'takeaway'
WHERE order_type IS NULL;

UPDATE orders
SET payment_status = 'paid'
WHERE payment_status IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_order_type_check'
  ) THEN
    ALTER TABLE orders
      ADD CONSTRAINT orders_order_type_check
      CHECK (order_type IN ('dine_in', 'takeaway', 'delivery'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS order_deletion_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  order_number VARCHAR(40),
  deleted_by UUID REFERENCES staff(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT,
  snapshot JSONB
);

CREATE INDEX IF NOT EXISTS idx_orders_not_deleted
  ON orders (deleted_at)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_order_deletion_audit_order
  ON order_deletion_audit (order_id);

CREATE INDEX IF NOT EXISTS idx_order_deletion_audit_deleted_at
  ON order_deletion_audit (deleted_at DESC);
