-- Migration: Add tracking number and Shippo credential tracking to orders
-- Date: 2025

-- Add tracking number column to orders table
ALTER TABLE orders 
ADD COLUMN IF NOT EXISTS tracking_number TEXT;

-- Add Shippo credential ID to track which Shippo account was used for this order
ALTER TABLE orders 
ADD COLUMN IF NOT EXISTS shippo_credential_id INTEGER REFERENCES credentials(id) ON DELETE SET NULL;

-- Add indexes for tracking number lookups
CREATE INDEX IF NOT EXISTS idx_orders_tracking_number ON orders(tracking_number);
CREATE INDEX IF NOT EXISTS idx_orders_shippo_credential_id ON orders(shippo_credential_id);

-- Comments for documentation
COMMENT ON COLUMN orders.tracking_number IS 'Tracking number from Shippo (fetched from Shippo API)';
COMMENT ON COLUMN orders.shippo_credential_id IS 'Which Shippo credential/account was used to fetch shipping costs for this order';

