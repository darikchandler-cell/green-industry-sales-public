-- Migration: Add platform_fee and net_margin columns to orders table
-- For Amazon and Walmart orders: platform_fee = 15% of revenue
-- net_margin = revenue - platform_fee - COGS - shipping_cost_actual
-- Note: taxes are collected from customer and passed through, not part of margin calculation

-- Add platform_fee column (15% for Amazon/Walmart, 0 for others)
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS platform_fee NUMERIC(12,2) DEFAULT 0;

-- Add net_margin column (stores calculated margin per order)
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS net_margin NUMERIC(12,2);

-- Add total_cogs column (sum of COGS for all items in the order)
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS total_cogs NUMERIC(12,2);

-- Add indexes for reporting
CREATE INDEX IF NOT EXISTS idx_orders_platform_fee ON orders(platform_fee) WHERE platform_fee > 0;
CREATE INDEX IF NOT EXISTS idx_orders_net_margin ON orders(net_margin) WHERE net_margin IS NOT NULL;

-- Comment on columns
COMMENT ON COLUMN orders.platform_fee IS 'Platform referral fee: 15% of revenue for Amazon/Walmart orders, 0 for others';
COMMENT ON COLUMN orders.net_margin IS 'Net margin = revenue - platform_fee - total_cogs - shipping_cost_actual';
COMMENT ON COLUMN orders.total_cogs IS 'Total COGS for all items in the order';

