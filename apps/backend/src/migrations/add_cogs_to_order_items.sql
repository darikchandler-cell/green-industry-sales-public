-- Migration: Add COGS fields to order_items table
-- This allows us to store calculated COGS per item for profit analysis

-- Add COGS columns to order_items
ALTER TABLE order_items
ADD COLUMN IF NOT EXISTS cogs_per_unit NUMERIC(12,2),
ADD COLUMN IF NOT EXISTS line_cogs NUMERIC(12,2),
ADD COLUMN IF NOT EXISTS line_profit NUMERIC(12,2);

-- Create index for COGS queries
CREATE INDEX IF NOT EXISTS idx_order_items_cogs ON order_items(cogs_per_unit) WHERE cogs_per_unit IS NOT NULL;

