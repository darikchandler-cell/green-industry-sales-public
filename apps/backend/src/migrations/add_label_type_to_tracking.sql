-- Migration: Add label_type to order_tracking_numbers table
-- Date: 2025-12-04

-- Add label_type column to distinguish between outbound and return labels
ALTER TABLE order_tracking_numbers
ADD COLUMN IF NOT EXISTS label_type TEXT DEFAULT 'outbound';

-- Add constraint to ensure valid values
ALTER TABLE order_tracking_numbers
ADD CONSTRAINT check_label_type CHECK (label_type IN ('outbound', 'return'));

-- Update existing records to 'outbound' (default)
UPDATE order_tracking_numbers
SET label_type = 'outbound'
WHERE label_type IS NULL;

-- Add index for filtering by label type
CREATE INDEX IF NOT EXISTS idx_order_tracking_label_type ON order_tracking_numbers(label_type);

-- Add composite index for efficient queries
CREATE INDEX IF NOT EXISTS idx_order_tracking_order_label_type ON order_tracking_numbers(order_id, label_type);

-- Comments for documentation
COMMENT ON COLUMN order_tracking_numbers.label_type IS 'Type of label: outbound (shipping to customer) or return (return from customer)';

