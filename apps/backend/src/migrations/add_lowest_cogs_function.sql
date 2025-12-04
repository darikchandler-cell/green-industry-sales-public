-- Migration: Add standardized COGS lookup function
-- Gets lowest COGS from sku_price_history at order time

CREATE OR REPLACE FUNCTION get_lowest_cogs_from_history(
  p_normalized_sku TEXT,
  p_order_date TIMESTAMPTZ
) RETURNS NUMERIC(12,2) AS $$
DECLARE
  v_lowest_price NUMERIC(12,2);
BEGIN
  SELECT MIN(cost_of_goods)
  INTO v_lowest_price
  FROM sku_price_history
  WHERE normalized_sku = p_normalized_sku
    AND effective_from <= p_order_date
    AND (effective_to IS NULL OR effective_to > p_order_date)
    AND cost_of_goods IS NOT NULL;
  
  RETURN COALESCE(v_lowest_price, 0);
END;
$$ LANGUAGE plpgsql STABLE;

-- Add comment
COMMENT ON FUNCTION get_lowest_cogs_from_history IS 'Returns the lowest COGS price from sku_price_history for a SKU at a specific order date. Uses MIN to ensure we get the lowest price when multiple prices exist for the same date range.';

