-- Migration: Add monthly_operational_costs table
-- Tracks monthly operational expenses like Shopify subscription ($30/month)
-- Similar pattern to google_ads_spend but for monthly operational expenses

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

CREATE INDEX idx_monthly_operational_costs_store ON monthly_operational_costs(store_id);
CREATE INDEX idx_monthly_operational_costs_month ON monthly_operational_costs(month);
CREATE INDEX idx_monthly_operational_costs_type ON monthly_operational_costs(cost_type);
CREATE INDEX idx_monthly_operational_costs_store_month ON monthly_operational_costs(store_id, month DESC);

COMMENT ON TABLE monthly_operational_costs IS 'Monthly operational costs per store (e.g., Shopify subscription $30/month)';
COMMENT ON COLUMN monthly_operational_costs.month IS 'First day of the month (YYYY-MM-01)';
COMMENT ON COLUMN monthly_operational_costs.cost_type IS 'Type of cost: shopify_subscription, platform_fee, etc.';

