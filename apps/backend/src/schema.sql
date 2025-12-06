-- Multi-Channel Sales Intelligence Platform Database Schema
-- Neon Postgres Database

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Stores table: tracks all sales channels
CREATE TABLE IF NOT EXISTS stores (
  id SERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  platform TEXT NOT NULL,         -- 'woocommerce' | 'shopify' | 'amazon' | 'walmart'
  code TEXT NOT NULL,             -- 'bigirrigation', 'lightingdisty', 'amazon-us', 'walmart-us'
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (platform, code),
  UNIQUE (uuid)
);

CREATE INDEX idx_stores_platform ON stores(platform);
CREATE INDEX idx_stores_active ON stores(is_active);

-- Customers table: tracks all customers across platforms
CREATE TABLE IF NOT EXISTS customers (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  email TEXT,
  phone TEXT,
  first_name TEXT,
  last_name TEXT,
  company TEXT,
  billing_country TEXT,
  billing_state TEXT,
  billing_city TEXT,
  billing_postcode TEXT,
  shipping_country TEXT,
  shipping_state TEXT,
  shipping_city TEXT,
  shipping_postcode TEXT,
  total_orders INTEGER NOT NULL DEFAULT 0,
  total_revenue NUMERIC(12,2) NOT NULL DEFAULT 0,
  first_order_date TIMESTAMPTZ,
  last_order_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (uuid)
);

CREATE INDEX idx_customers_email ON customers(email);
CREATE INDEX idx_customers_phone ON customers(phone);
CREATE INDEX idx_customers_name ON customers(first_name, last_name);
CREATE INDEX idx_customers_revenue ON customers(total_revenue DESC);

-- Customers table: tracks customer information across all platforms
CREATE TABLE IF NOT EXISTS customers (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  email TEXT,
  phone TEXT,
  first_name TEXT,
  last_name TEXT,
  company TEXT,
  billing_country TEXT,
  billing_state TEXT,
  billing_city TEXT,
  billing_postcode TEXT,
  shipping_country TEXT,
  shipping_state TEXT,
  shipping_city TEXT,
  shipping_postcode TEXT,
  total_orders INTEGER NOT NULL DEFAULT 0,
  total_revenue NUMERIC(12,2) NOT NULL DEFAULT 0,
  first_order_date TIMESTAMPTZ,
  last_order_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (uuid)
);

CREATE INDEX idx_customers_email ON customers(email);
CREATE INDEX idx_customers_phone ON customers(phone);
CREATE INDEX idx_customers_total_revenue ON customers(total_revenue DESC);
CREATE INDEX idx_customers_total_orders ON customers(total_orders DESC);
CREATE INDEX idx_customers_shipping_country ON customers(shipping_country);
CREATE INDEX idx_customers_shipping_state ON customers(shipping_state);

-- Orders table: captures all essential sales data
CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
  external_order_id TEXT NOT NULL,
  order_number TEXT,
  status TEXT NOT NULL, -- normalized status
  placed_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  currency TEXT,
  total_gross NUMERIC(12,2),
  total_tax NUMERIC(12,2),
  total_shipping NUMERIC(12,2), -- Customer paid shipping
  total_discount NUMERIC(12,2),
  shipping_cost_actual NUMERIC(12,2), -- Actual cost from Shippo
  shipping_profit NUMERIC(12,2), -- Overpaid shipping (profit) = total_shipping - shipping_cost_actual
  platform_fee NUMERIC(12,2) DEFAULT 0, -- Platform referral fee (15% for Amazon/Walmart)
  total_cogs NUMERIC(12,2), -- Total COGS for all items in the order
  net_margin NUMERIC(12,2), -- Net margin = gross_profit + shipping_profit - return_cost - platform_fee - payment_processing_fee
  customer_email TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  shipping_country TEXT,
  shipping_state TEXT,
  shipping_city TEXT,
  shipping_postcode TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_row_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (store_id, external_order_id),
  UNIQUE (uuid)
);

-- Unique constraint: order_number must be unique per store (when not NULL)
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_store_order_number_unique 
ON orders (store_id, order_number) 
WHERE order_number IS NOT NULL;

CREATE INDEX idx_orders_store_id ON orders(store_id);
CREATE INDEX idx_orders_customer_id ON orders(customer_id);
CREATE INDEX idx_orders_placed_at ON orders(placed_at);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_customer_email ON orders(customer_email);
CREATE INDEX idx_orders_customer_phone ON orders(customer_phone);
CREATE INDEX idx_orders_shipping_country ON orders(shipping_country);
CREATE INDEX idx_orders_shipping_state ON orders(shipping_state);

-- SKU Catalog: canonical normalized SKUs
CREATE TABLE IF NOT EXISTS sku_catalog (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  normalized_sku TEXT NOT NULL UNIQUE,
  raw_example_sku TEXT,        -- example original SKU
  title TEXT,
  category TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (uuid)
);

CREATE INDEX idx_sku_catalog_title ON sku_catalog(title);

-- SKU Aliases: maps raw SKUs to normalized SKUs
CREATE TABLE IF NOT EXISTS sku_aliases (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  raw_sku TEXT NOT NULL,
  normalized_sku TEXT NOT NULL REFERENCES sku_catalog(normalized_sku) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (raw_sku, normalized_sku),
  UNIQUE (uuid)
);

CREATE INDEX idx_sku_aliases_raw ON sku_aliases(raw_sku);
CREATE INDEX idx_sku_aliases_normalized ON sku_aliases(normalized_sku);

-- Order Items: captures item title, quantity, and all order line details
CREATE TABLE IF NOT EXISTS order_items (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  raw_sku TEXT NOT NULL,
  normalized_sku TEXT NOT NULL REFERENCES sku_catalog(normalized_sku) ON DELETE RESTRICT,
  title TEXT,
  quantity INTEGER NOT NULL,
  price_per_unit NUMERIC(12,2) NOT NULL,
  line_subtotal NUMERIC(12,2),
  line_total NUMERIC(12,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (uuid),
  -- Prevent duplicate items in same order (same raw_sku)
  UNIQUE (order_id, raw_sku)
);

CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_order_items_normalized_sku ON order_items(normalized_sku);
CREATE INDEX idx_order_items_raw_sku ON order_items(raw_sku);

-- Versioned COGS & Price History
CREATE TABLE IF NOT EXISTS sku_price_history (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  normalized_sku TEXT NOT NULL REFERENCES sku_catalog(normalized_sku) ON DELETE CASCADE,
  effective_from TIMESTAMPTZ NOT NULL,
  effective_to TIMESTAMPTZ,
  cost_of_goods NUMERIC(12,2),   -- COGS
  list_price NUMERIC(12,2),      -- MSRP or standard price
  source TEXT,                   -- 'csv', 'manual', 'api'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (normalized_sku, effective_from),
  UNIQUE (uuid)
);

CREATE INDEX idx_sku_price_history_sku ON sku_price_history(normalized_sku);
CREATE INDEX idx_sku_price_history_dates ON sku_price_history(effective_from, effective_to);

-- Function: Get lowest COGS from sku_price_history at order time
-- Uses MIN to ensure we get the lowest price when multiple prices exist for the same date range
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

-- Current Price View
CREATE OR REPLACE VIEW sku_current_price AS
SELECT DISTINCT ON (normalized_sku)
  normalized_sku,
  cost_of_goods,
  list_price,
  effective_from,
  effective_to
FROM sku_price_history
WHERE effective_from <= NOW()
  AND (effective_to IS NULL OR effective_to > NOW())
ORDER BY normalized_sku, effective_from DESC;

-- Sync Logging
CREATE TABLE IF NOT EXISTS sync_log (
  id BIGSERIAL PRIMARY KEY,
  run_type TEXT NOT NULL,    -- 'nightly_sync', 'summary_email', 'cogs_import'
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  status TEXT NOT NULL,      -- 'success' | 'partial' | 'failed'
  details JSONB
);

CREATE INDEX idx_sync_log_run_type ON sync_log(run_type);
CREATE INDEX idx_sync_log_started_at ON sync_log(started_at);

-- Sync Checkpoints: track last sync time per store
CREATE TABLE IF NOT EXISTS sync_checkpoint (
  id SERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  last_synced_at TIMESTAMPTZ NOT NULL,
  UNIQUE (store_id),
  UNIQUE (uuid)
);

-- Materialized View: Daily SKU Sales with Profit Calculations
-- Uses sku_pricing table with lowest price per vendor and date-based 5% reduction for 2020-2024
CREATE MATERIALIZED VIEW IF NOT EXISTS sku_sales_daily AS
SELECT
  date_trunc('day', o.placed_at)::date AS day,
  oi.normalized_sku,
  SUM(oi.quantity) AS units_sold,
  SUM(oi.line_total) AS revenue,
  SUM(
    COALESCE(
      get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at),
      0
    ) * oi.quantity
  ) AS cogs,
  SUM(oi.line_total) -
  SUM(
    COALESCE(
      get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at),
      0
    ) * oi.quantity
  ) AS gross_profit
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
GROUP BY day, oi.normalized_sku;

CREATE UNIQUE INDEX idx_sku_sales_daily_unique ON sku_sales_daily(day, normalized_sku);
CREATE INDEX idx_sku_sales_daily_day ON sku_sales_daily(day);
CREATE INDEX idx_sku_sales_daily_sku ON sku_sales_daily(normalized_sku);

-- Function to refresh materialized view (call this periodically)
-- REFRESH MATERIALIZED VIEW CONCURRENTLY sku_sales_daily;

-- Custom Orders table: Stripe paylinks and invoices (no SKU-level detail)
CREATE TABLE IF NOT EXISTS custom_orders (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
  stripe_payment_intent_id TEXT,
  stripe_invoice_id TEXT,
  stripe_payment_link_id TEXT,
  order_type TEXT NOT NULL, -- 'paylink' | 'invoice'
  status TEXT NOT NULL, -- 'paid' | 'pending' | 'failed' | 'refunded'
  placed_at TIMESTAMPTZ NOT NULL,
  paid_at TIMESTAMPTZ,
  currency TEXT NOT NULL DEFAULT 'USD',
  total_customer_paid NUMERIC(12,2) NOT NULL, -- What customer paid
  total_custom_paid NUMERIC(12,2) NOT NULL, -- Custom amount (may differ from customer paid)
  description TEXT,
  customer_email TEXT, -- Denormalized
  customer_name TEXT, -- Denormalized
  customer_phone TEXT, -- Denormalized
  shipping_country TEXT,
  shipping_state TEXT,
  shipping_city TEXT,
  shipping_postcode TEXT,
  metadata JSONB, -- Additional Stripe metadata
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (uuid)
);

CREATE INDEX idx_custom_orders_customer_id ON custom_orders(customer_id);
CREATE INDEX idx_custom_orders_stripe_payment_intent ON custom_orders(stripe_payment_intent_id);
CREATE INDEX idx_custom_orders_stripe_invoice ON custom_orders(stripe_invoice_id);
CREATE INDEX idx_custom_orders_stripe_payment_link ON custom_orders(stripe_payment_link_id);
CREATE INDEX idx_custom_orders_placed_at ON custom_orders(placed_at);
CREATE INDEX idx_custom_orders_status ON custom_orders(status);
CREATE INDEX idx_custom_orders_type ON custom_orders(order_type);
CREATE INDEX idx_custom_orders_customer_email ON custom_orders(customer_email);
CREATE INDEX idx_custom_orders_customer_phone ON custom_orders(customer_phone);
CREATE INDEX idx_custom_orders_shipping_country ON custom_orders(shipping_country);
CREATE INDEX idx_custom_orders_shipping_state ON custom_orders(shipping_state);

-- Custom Order Items table: Line items for custom orders with SKU-level detail
CREATE TABLE IF NOT EXISTS custom_order_items (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  custom_order_id BIGINT NOT NULL REFERENCES custom_orders(id) ON DELETE CASCADE,
  raw_sku TEXT NOT NULL,
  normalized_sku TEXT NOT NULL REFERENCES sku_catalog(normalized_sku) ON DELETE RESTRICT,
  title TEXT,
  quantity INTEGER NOT NULL DEFAULT 1,
  price_per_unit NUMERIC(12,2) NOT NULL,
  line_total NUMERIC(12,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (uuid),
  -- Prevent duplicate items in same order (same raw_sku)
  UNIQUE (custom_order_id, raw_sku)
);

CREATE INDEX idx_custom_order_items_custom_order_id ON custom_order_items(custom_order_id);
CREATE INDEX idx_custom_order_items_normalized_sku ON custom_order_items(normalized_sku);
CREATE INDEX idx_custom_order_items_raw_sku ON custom_order_items(raw_sku);

-- Customer Total Spend View: Aggregates total spend per customer across all stores
CREATE OR REPLACE VIEW customer_total_spend_view AS
SELECT 
  c.id AS customer_id,
  c.email,
  c.phone,
  COALESCE(SUM(o.total_gross), 0) + COALESCE(SUM(co.total_customer_paid), 0) AS total_revenue,
  COUNT(DISTINCT o.id) + COUNT(DISTINCT co.id) AS order_count,
  COALESCE(
    ARRAY_AGG(DISTINCT s.name) FILTER (WHERE s.name IS NOT NULL),
    ARRAY[]::TEXT[]
  ) AS store_list
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id 
  AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
LEFT JOIN custom_orders co ON co.customer_id = c.id 
  AND co.status = 'paid'
LEFT JOIN stores s ON s.id = o.store_id
GROUP BY c.id, c.email, c.phone;

