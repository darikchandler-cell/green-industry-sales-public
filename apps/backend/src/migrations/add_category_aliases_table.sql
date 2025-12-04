-- Migration: Add category_aliases table for category normalization
-- This migration creates a table to map raw categories from different stores to normalized categories
-- Similar to how sku_aliases maps raw SKUs to normalized SKUs

-- Create category_aliases table
CREATE TABLE IF NOT EXISTS category_aliases (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  raw_category TEXT NOT NULL,
  normalized_category TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (raw_category, normalized_category),
  UNIQUE (uuid)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_category_aliases_raw ON category_aliases(raw_category);
CREATE INDEX IF NOT EXISTS idx_category_aliases_normalized ON category_aliases(normalized_category);

-- Function to get normalized category (with fallback to raw if no alias exists)
CREATE OR REPLACE FUNCTION get_normalized_category(raw_cat TEXT)
RETURNS TEXT AS $$
BEGIN
  IF raw_cat IS NULL THEN
    RETURN 'Uncategorized';
  END IF;
  
  RETURN COALESCE(
    (SELECT normalized_category FROM category_aliases WHERE raw_category = raw_cat LIMIT 1),
    raw_cat
  );
END;
$$ LANGUAGE plpgsql STABLE;


