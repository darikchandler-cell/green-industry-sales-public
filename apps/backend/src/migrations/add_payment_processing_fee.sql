-- Migration: Add payment_processing_fee column to orders table
-- For WooCommerce and Shopify orders: payment_processing_fee = (total_gross * 0.029) + 0.30
-- This represents Stripe/payment processor fees (2.9% + $0.30 per transaction)

-- Add payment_processing_fee column
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS payment_processing_fee NUMERIC(12,2) DEFAULT 0;

-- Update net_margin calculation comment
COMMENT ON COLUMN orders.payment_processing_fee IS 'Payment processing fee: 2.9% + $0.30 for WooCommerce/Shopify orders, 0 for others';
COMMENT ON COLUMN orders.net_margin IS 'Net margin = revenue - platform_fee - payment_processing_fee - total_cogs - shipping_cost_actual';

-- Add index for reporting
CREATE INDEX IF NOT EXISTS idx_orders_payment_processing_fee ON orders(payment_processing_fee) WHERE payment_processing_fee > 0;

