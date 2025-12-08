-- Hetzner Cloud Infrastructure Cost Tracking
-- Tracks monthly server costs from Hetzner API and associates them with stores
-- Created: 2025-01-08

-- 1. Create infrastructure_costs table (not tied to store_id directly)
-- This stores actual costs from infrastructure providers like Hetzner
CREATE TABLE IF NOT EXISTS infrastructure_costs (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  credential_id INTEGER REFERENCES credentials(id) ON DELETE SET NULL, -- Which Hetzner account
  provider VARCHAR(50) NOT NULL, -- 'hetzner', 'aws', 'vercel', etc.
  cost_type VARCHAR(100) NOT NULL, -- 'server', 'floating_ip', 'volume', 'backup', 'load_balancer'
  month DATE NOT NULL, -- First day of the month (YYYY-MM-01 format)
  amount NUMERIC(12,2) NOT NULL, -- Original amount in original currency
  currency VARCHAR(3) DEFAULT 'EUR', -- Original currency (Hetzner uses EUR)
  amount_usd NUMERIC(12,2), -- Converted to USD for reporting
  resource_id VARCHAR(255), -- External resource ID (server ID, etc.)
  resource_name VARCHAR(255), -- Server name, etc.
  description TEXT,
  metadata JSONB, -- Additional details (server specs, datacenter, etc.)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, cost_type, resource_id, month),
  UNIQUE (uuid)
);

CREATE INDEX IF NOT EXISTS idx_infrastructure_costs_provider ON infrastructure_costs(provider);
CREATE INDEX IF NOT EXISTS idx_infrastructure_costs_month ON infrastructure_costs(month);
CREATE INDEX IF NOT EXISTS idx_infrastructure_costs_credential ON infrastructure_costs(credential_id);
CREATE INDEX IF NOT EXISTS idx_infrastructure_costs_provider_month ON infrastructure_costs(provider, month DESC);
CREATE INDEX IF NOT EXISTS idx_infrastructure_costs_resource ON infrastructure_costs(resource_id);

COMMENT ON TABLE infrastructure_costs IS 'Business-wide infrastructure costs from providers like Hetzner, AWS, Vercel. Costs can be associated with stores via hetzner_server_store_associations.';
COMMENT ON COLUMN infrastructure_costs.month IS 'First day of the month (YYYY-MM-01)';
COMMENT ON COLUMN infrastructure_costs.cost_type IS 'Type of cost: server, floating_ip, volume, backup, load_balancer';
COMMENT ON COLUMN infrastructure_costs.amount IS 'Cost in original currency (EUR for Hetzner)';
COMMENT ON COLUMN infrastructure_costs.amount_usd IS 'Cost converted to USD for unified reporting';

-- 2. Create hetzner_server_store_associations table
-- Links Hetzner servers to stores for profitability tracking
CREATE TABLE IF NOT EXISTS hetzner_server_store_associations (
  id SERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  credential_id INTEGER NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
  server_id VARCHAR(255) NOT NULL, -- Hetzner server ID
  server_name VARCHAR(255), -- Server name from Hetzner
  server_ip VARCHAR(50), -- Primary IP address
  store_id INTEGER REFERENCES stores(id) ON DELETE SET NULL, -- Can be NULL for unassigned
  allocation_percent NUMERIC(5,2) DEFAULT 100.00, -- Percentage of cost allocated to this store (for shared servers)
  notes TEXT, -- Optional notes about this assignment
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (credential_id, server_id), -- One entry per server per Hetzner account
  UNIQUE (uuid)
);

CREATE INDEX IF NOT EXISTS idx_hetzner_assoc_credential ON hetzner_server_store_associations(credential_id);
CREATE INDEX IF NOT EXISTS idx_hetzner_assoc_store ON hetzner_server_store_associations(store_id);
CREATE INDEX IF NOT EXISTS idx_hetzner_assoc_server ON hetzner_server_store_associations(server_id);

COMMENT ON TABLE hetzner_server_store_associations IS 'Associates Hetzner servers with stores for cost allocation and profitability tracking';
COMMENT ON COLUMN hetzner_server_store_associations.server_id IS 'Hetzner server ID (e.g., 57934510)';
COMMENT ON COLUMN hetzner_server_store_associations.allocation_percent IS 'Percentage of server cost allocated to this store (default 100%)';

-- 3. Update credentials table comment to include hetzner
COMMENT ON TABLE credentials IS 'Stores encrypted API credentials for all integrations. Provider types: woocommerce, shopify, walmart, amazon, shippo, stripe, google-ads, hetzner';

-- 4. Create a view for easy querying of infrastructure costs with store allocations
CREATE OR REPLACE VIEW infrastructure_costs_by_store AS
SELECT 
  ic.id,
  ic.uuid,
  ic.credential_id,
  ic.provider,
  ic.cost_type,
  ic.month,
  ic.amount,
  ic.currency,
  ic.amount_usd,
  ic.resource_id,
  ic.resource_name,
  ic.description,
  hsa.store_id,
  hsa.allocation_percent,
  COALESCE(hsa.allocation_percent, 100) / 100.0 * ic.amount_usd as allocated_amount_usd,
  s.name as store_name,
  s.code as store_code,
  s.platform as store_platform
FROM infrastructure_costs ic
LEFT JOIN hetzner_server_store_associations hsa 
  ON ic.resource_id = hsa.server_id 
  AND ic.provider = 'hetzner' 
  AND ic.cost_type = 'server'
LEFT JOIN stores s ON s.id = hsa.store_id;

COMMENT ON VIEW infrastructure_costs_by_store IS 'Infrastructure costs with store allocations for profitability reporting';

-- 5. Create function to get infrastructure costs for a date range
CREATE OR REPLACE FUNCTION get_infrastructure_costs_for_period(
  p_from_date DATE,
  p_to_date DATE,
  p_store_id INTEGER DEFAULT NULL
) RETURNS NUMERIC(12,2) AS $$
DECLARE
  v_total NUMERIC(12,2);
BEGIN
  IF p_store_id IS NOT NULL THEN
    -- Get costs allocated to specific store
    SELECT COALESCE(SUM(
      COALESCE(hsa.allocation_percent, 100) / 100.0 * ic.amount_usd
    ), 0)
    INTO v_total
    FROM infrastructure_costs ic
    LEFT JOIN hetzner_server_store_associations hsa 
      ON ic.resource_id = hsa.server_id 
      AND ic.provider = 'hetzner' 
      AND ic.cost_type = 'server'
    WHERE ic.month >= DATE_TRUNC('month', p_from_date)
      AND ic.month <= DATE_TRUNC('month', p_to_date) + INTERVAL '1 month' - INTERVAL '1 day'
      AND hsa.store_id = p_store_id;
  ELSE
    -- Get all infrastructure costs
    SELECT COALESCE(SUM(ic.amount_usd), 0)
    INTO v_total
    FROM infrastructure_costs ic
    WHERE ic.month >= DATE_TRUNC('month', p_from_date)
      AND ic.month <= DATE_TRUNC('month', p_to_date) + INTERVAL '1 month' - INTERVAL '1 day';
  END IF;
  
  RETURN COALESCE(v_total, 0);
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION get_infrastructure_costs_for_period IS 'Returns total infrastructure costs for a date range, optionally filtered by store_id';

