-- Migration: Add order_tracking_numbers table for multiple tracking numbers per order
-- Date: 2025-12-04

-- Create table for tracking numbers (one-to-many relationship with orders)
CREATE TABLE IF NOT EXISTS order_tracking_numbers (
  id SERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  tracking_number TEXT NOT NULL,
  carrier TEXT,
  status TEXT,
  shippo_transaction_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (uuid),
  UNIQUE (order_id, tracking_number) -- Prevent duplicate tracking numbers for same order
);

-- Add indexes for efficient lookups
CREATE INDEX IF NOT EXISTS idx_order_tracking_order_id ON order_tracking_numbers(order_id);
CREATE INDEX IF NOT EXISTS idx_order_tracking_number ON order_tracking_numbers(tracking_number);
CREATE INDEX IF NOT EXISTS idx_order_tracking_shippo_transaction ON order_tracking_numbers(shippo_transaction_id);

-- Comments for documentation
COMMENT ON TABLE order_tracking_numbers IS 'Stores multiple tracking numbers per order. One order can have multiple packages/labels, each with its own tracking number.';
COMMENT ON COLUMN order_tracking_numbers.order_id IS 'The order this tracking number belongs to';
COMMENT ON COLUMN order_tracking_numbers.tracking_number IS 'The tracking number from the carrier';
COMMENT ON COLUMN order_tracking_numbers.carrier IS 'Carrier name (e.g., USPS, FedEx, UPS)';
COMMENT ON COLUMN order_tracking_numbers.status IS 'Tracking status from Shippo (e.g., PRE_TRANSIT, IN_TRANSIT, DELIVERED)';
COMMENT ON COLUMN order_tracking_numbers.shippo_transaction_id IS 'Shippo transaction object_id that this tracking number came from';

