-- Migration: Setup Dashboard Requirements
-- This migration ensures all database structures needed for the dashboard are in place
-- Run this if the dashboard is showing loading/blank screens

-- 1. Add payment_processing_fee column to orders table (if missing)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orders' AND column_name = 'payment_processing_fee'
  ) THEN
    ALTER TABLE orders
    ADD COLUMN payment_processing_fee NUMERIC(12,2) DEFAULT 0;
    
    COMMENT ON COLUMN orders.payment_processing_fee IS 'Payment processing fee: 2.9% + $0.30 for WooCommerce/Shopify orders, 0 for others';
    
    CREATE INDEX IF NOT EXISTS idx_orders_payment_processing_fee 
    ON orders(payment_processing_fee) 
    WHERE payment_processing_fee > 0;
    
    RAISE NOTICE 'Added payment_processing_fee column to orders table';
  ELSE
    RAISE NOTICE 'payment_processing_fee column already exists';
  END IF;
END $$;

-- 2. Add return_cost column to orders table (if missing)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orders' AND column_name = 'return_cost'
  ) THEN
    ALTER TABLE orders
    ADD COLUMN return_cost NUMERIC(12,2);
    
    CREATE INDEX IF NOT EXISTS idx_orders_return_cost 
    ON orders(return_cost) 
    WHERE return_cost IS NOT NULL;
    
    COMMENT ON COLUMN orders.return_cost IS 'Total cost of return labels from Shippo for this order. Separate from shipping_cost_actual which tracks outbound shipping costs.';
    
    RAISE NOTICE 'Added return_cost column to orders table';
  ELSE
    RAISE NOTICE 'return_cost column already exists';
  END IF;
END $$;

-- 3. Create monthly_operational_costs table (if missing)
CREATE TABLE IF NOT EXISTS monthly_operational_costs (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  month DATE NOT NULL, -- First day of the month (YYYY-MM-01 format)
  cost_type TEXT NOT NULL, -- e.g., 'shopify_subscription', 'platform_fee', etc.
  amount NUMERIC(12,2) NOT NULL,
  description TEXT,
  metadata JSONB, -- Additional details
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (store_id, month, cost_type),
  UNIQUE (uuid)
);

CREATE INDEX IF NOT EXISTS idx_monthly_operational_costs_store 
ON monthly_operational_costs(store_id);

CREATE INDEX IF NOT EXISTS idx_monthly_operational_costs_month 
ON monthly_operational_costs(month);

CREATE INDEX IF NOT EXISTS idx_monthly_operational_costs_type 
ON monthly_operational_costs(cost_type);

CREATE INDEX IF NOT EXISTS idx_monthly_operational_costs_store_month 
ON monthly_operational_costs(store_id, month DESC);

COMMENT ON TABLE monthly_operational_costs IS 'Monthly operational costs per store (e.g., Shopify subscription $30/month)';
COMMENT ON COLUMN monthly_operational_costs.month IS 'First day of the month (YYYY-MM-01)';
COMMENT ON COLUMN monthly_operational_costs.cost_type IS 'Type of cost: shopify_subscription, platform_fee, etc.';

-- 4. Create get_lowest_cogs_from_history function (if missing)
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

COMMENT ON FUNCTION get_lowest_cogs_from_history IS 'Returns the lowest COGS price from sku_price_history for a SKU at a specific order date. Uses MIN to ensure we get the lowest price when multiple prices exist for the same date range.';

-- 5. Add margin columns to orders table (if missing)
DO $$ 
BEGIN
  -- Add platform_fee column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orders' AND column_name = 'platform_fee'
  ) THEN
    ALTER TABLE orders
    ADD COLUMN platform_fee NUMERIC(12,2) DEFAULT 0;
    
    CREATE INDEX IF NOT EXISTS idx_orders_platform_fee 
    ON orders(platform_fee) 
    WHERE platform_fee > 0;
    
    COMMENT ON COLUMN orders.platform_fee IS 'Platform referral fee: 15% of revenue for Amazon/Walmart orders, 0 for others';
    
    RAISE NOTICE 'Added platform_fee column to orders table';
  ELSE
    RAISE NOTICE 'platform_fee column already exists';
  END IF;
  
  -- Add net_margin column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orders' AND column_name = 'net_margin'
  ) THEN
    ALTER TABLE orders
    ADD COLUMN net_margin NUMERIC(12,2);
    
    CREATE INDEX IF NOT EXISTS idx_orders_net_margin 
    ON orders(net_margin) 
    WHERE net_margin IS NOT NULL;
    
    COMMENT ON COLUMN orders.net_margin IS 'Net margin = revenue - platform_fee - payment_processing_fee - total_cogs - shipping_cost_actual - return_cost';
    
    RAISE NOTICE 'Added net_margin column to orders table';
  ELSE
    RAISE NOTICE 'net_margin column already exists';
  END IF;
  
  -- Add total_cogs column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orders' AND column_name = 'total_cogs'
  ) THEN
    ALTER TABLE orders
    ADD COLUMN total_cogs NUMERIC(12,2);
    
    COMMENT ON COLUMN orders.total_cogs IS 'Total COGS for all items in the order';
    
    RAISE NOTICE 'Added total_cogs column to orders table';
  ELSE
    RAISE NOTICE 'total_cogs column already exists';
  END IF;
END $$;

-- 6. Verify google_ads_spend table exists (for ROAS/ROI calculations)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_name = 'google_ads_spend'
  ) THEN
    RAISE WARNING 'google_ads_spend table does not exist. ROAS/ROI calculations will show 0.';
    RAISE WARNING 'This is optional - dashboard will work without it.';
  ELSE
    RAISE NOTICE 'google_ads_spend table exists';
  END IF;
END $$;

-- Summary
DO $$
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Dashboard Requirements Check Complete';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'If you see warnings above, those features may not work correctly.';
  RAISE NOTICE 'The dashboard should now load properly.';
END $$;

