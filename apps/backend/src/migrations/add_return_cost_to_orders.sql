-- Migration: Add return_cost to orders table
-- Date: 2025-12-04

-- Add return_cost column to track return label costs separately from shipping costs
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS return_cost NUMERIC(12,2);

-- Add index for reporting queries
CREATE INDEX IF NOT EXISTS idx_orders_return_cost ON orders(return_cost) WHERE return_cost IS NOT NULL;

-- Comments for documentation
COMMENT ON COLUMN orders.return_cost IS 'Total cost of return labels from Shippo for this order. Separate from shipping_cost_actual which tracks outbound shipping costs.';

