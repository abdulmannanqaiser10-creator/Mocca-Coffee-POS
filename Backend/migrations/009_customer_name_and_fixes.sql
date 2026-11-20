-- Denormalized customer name on orders (survives customer delete; shown on receipts/admin)
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS customer_name VARCHAR(150);

-- Backfill from linked customers
UPDATE orders o
SET customer_name = c.name
FROM customers c
WHERE o.customer_id = c.id
  AND (o.customer_name IS NULL OR o.customer_name = '');

CREATE INDEX IF NOT EXISTS orders_customer_name_idx ON orders (customer_name);

-- Merge obvious duplicate inactive/empty categories that block edits (keep oldest with items preferred)
WITH ranked AS (
  SELECT
    id,
    LOWER(name) AS n,
    (SELECT COUNT(*) FROM menu_items m WHERE m.category_id = categories.id) AS item_count,
    ROW_NUMBER() OVER (
      PARTITION BY LOWER(name)
      ORDER BY
        (SELECT COUNT(*) FROM menu_items m WHERE m.category_id = categories.id) DESC,
        created_at ASC NULLS LAST,
        id ASC
    ) AS rn
  FROM categories
),
dups AS (
  SELECT id FROM ranked WHERE rn > 1 AND item_count = 0
)
UPDATE categories
SET
  name = name || ' (archived ' || SUBSTRING(id::text, 1, 8) || ')',
  is_active = FALSE,
  updated_at = NOW()
WHERE id IN (SELECT id FROM dups);
