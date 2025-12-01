-- Migration: Add sku_pricing table for vendor-specific COGS pricing
-- This migration creates a table to store vendor-specific pricing with date ranges
-- and supports 5% reduction for historical orders (2020-2024)

-- Create sku_pricing table
CREATE TABLE IF NOT EXISTS sku_pricing (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  normalized_sku TEXT NOT NULL REFERENCES sku_catalog(normalized_sku) ON DELETE CASCADE,
  vendor TEXT NOT NULL,
  cogs_price NUMERIC(12,2) NOT NULL,
  effective_from TIMESTAMPTZ NOT NULL,
  effective_to TIMESTAMPTZ,
  source TEXT NOT NULL DEFAULT 'csv_import',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (normalized_sku, vendor, effective_from),
  UNIQUE (uuid)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_sku_pricing_sku ON sku_pricing(normalized_sku);
CREATE INDEX IF NOT EXISTS idx_sku_pricing_vendor ON sku_pricing(vendor);
CREATE INDEX IF NOT EXISTS idx_sku_pricing_dates ON sku_pricing(effective_from, effective_to);
CREATE INDEX IF NOT EXISTS idx_sku_pricing_sku_dates ON sku_pricing(normalized_sku, effective_from, effective_to);

-- View: Lowest COGS per SKU with date-based 5% reduction for 2020-2024
CREATE OR REPLACE VIEW sku_lowest_cogs AS
SELECT DISTINCT ON (normalized_sku, order_date)
  normalized_sku,
  order_date,
  CASE 
    WHEN order_date >= '2020-01-01'::date AND order_date <= '2024-12-31'::date 
    THEN MIN(cogs_price) * 0.95  -- 5% reduction for 2020-2024
    ELSE MIN(cogs_price)  -- Regular price for other dates
  END AS lowest_cogs
FROM (
  SELECT 
    sp.normalized_sku,
    o.placed_at::date AS order_date,
    sp.cogs_price
  FROM sku_pricing sp
  CROSS JOIN (
    SELECT DISTINCT placed_at::date AS placed_at
    FROM orders
  ) o
  WHERE sp.effective_from <= o.placed_at
    AND (sp.effective_to IS NULL OR sp.effective_to > o.placed_at)
) AS pricing_with_dates
GROUP BY normalized_sku, order_date
ORDER BY normalized_sku, order_date;

-- Function: Get lowest COGS for a SKU at a specific date
CREATE OR REPLACE FUNCTION get_lowest_cogs_for_sku(
  p_normalized_sku TEXT,
  p_order_date TIMESTAMPTZ
) RETURNS NUMERIC(12,2) AS $$
DECLARE
  v_lowest_price NUMERIC(12,2);
  v_order_date_only DATE;
BEGIN
  v_order_date_only := p_order_date::date;
  
  -- Get minimum price across all vendors for this SKU at this date
  SELECT MIN(cogs_price)
  INTO v_lowest_price
  FROM sku_pricing
  WHERE normalized_sku = p_normalized_sku
    AND effective_from <= p_order_date
    AND (effective_to IS NULL OR effective_to > p_order_date);
  
  -- Apply 5% reduction for 2020-2024 orders
  IF v_lowest_price IS NOT NULL AND v_order_date_only >= '2020-01-01'::date AND v_order_date_only <= '2024-12-31'::date THEN
    v_lowest_price := v_lowest_price * 0.95;
  END IF;
  
  RETURN COALESCE(v_lowest_price, 0);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Index for function performance
CREATE INDEX IF NOT EXISTS idx_sku_pricing_lookup ON sku_pricing(normalized_sku, effective_from, effective_to) 
WHERE effective_to IS NULL OR effective_to > NOW();

