-- Migration: Add brand field to sku_catalog table
-- This migration adds a brand column to track product brands for sales analysis

-- Add brand column to sku_catalog table
ALTER TABLE sku_catalog 
ADD COLUMN IF NOT EXISTS brand TEXT;

-- Create index on brand for query performance
CREATE INDEX IF NOT EXISTS idx_sku_catalog_brand ON sku_catalog(brand);


