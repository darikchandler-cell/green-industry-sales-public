-- Migration: Add Shippo shipping cost tracking and sales tax reporting support
-- Date: 2024

-- Add shipping cost columns to orders table
ALTER TABLE orders 
ADD COLUMN IF NOT EXISTS shipping_cost_actual NUMERIC(12,2),
ADD COLUMN IF NOT EXISTS shipping_profit NUMERIC(12,2);

-- Add indexes for tax reporting
CREATE INDEX IF NOT EXISTS idx_orders_shipping_country ON orders(shipping_country);
CREATE INDEX IF NOT EXISTS idx_orders_shipping_state ON orders(shipping_state);

-- Comments for documentation
COMMENT ON COLUMN orders.shipping_cost_actual IS 'Actual shipping cost from Shippo API';
COMMENT ON COLUMN orders.shipping_profit IS 'Overpaid shipping (profit) = total_shipping - shipping_cost_actual';

