-- Google Ads Credentials and Ad Spend Tracking
-- This migration adds support for Google Ads credentials, store associations, and ad spend tracking

-- 1. Update credentials table comment to include google-ads
COMMENT ON TABLE credentials IS 'Stores encrypted API credentials for all integrations. Use encryption utilities to encrypt/decrypt data. Provider types: woocommerce, shopify, walmart, amazon, shippo, stripe, google-ads';

-- 2. Create table to associate Google Ads accounts with stores
-- Many-to-many relationship: one Google Ads account can be associated with multiple stores
CREATE TABLE IF NOT EXISTS google_ads_store_associations (
  id SERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  credential_id INTEGER NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (credential_id, store_id),
  UNIQUE (uuid)
);

CREATE INDEX idx_google_ads_store_assoc_credential ON google_ads_store_associations(credential_id);
CREATE INDEX idx_google_ads_store_assoc_store ON google_ads_store_associations(store_id);

COMMENT ON TABLE google_ads_store_associations IS 'Associates Google Ads accounts (credentials) with stores. Not all stores have Google Ads accounts.';

-- 3. Create table for ad spend tracking
-- Tracks daily ad spend per Google Ads account and store
CREATE TABLE IF NOT EXISTS google_ads_spend (
  id BIGSERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  credential_id INTEGER NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  spend NUMERIC(12,2) NOT NULL DEFAULT 0, -- Total ad spend in USD
  impressions BIGINT DEFAULT 0,
  clicks BIGINT DEFAULT 0,
  conversions NUMERIC(10,2) DEFAULT 0,
  cost_per_click NUMERIC(10,4), -- Calculated: spend / clicks
  click_through_rate NUMERIC(5,4), -- Calculated: clicks / impressions * 100
  conversion_rate NUMERIC(5,4), -- Calculated: conversions / clicks * 100
  metadata JSONB, -- Additional metrics or campaign data
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (credential_id, store_id, date),
  UNIQUE (uuid)
);

CREATE INDEX idx_google_ads_spend_credential ON google_ads_spend(credential_id);
CREATE INDEX idx_google_ads_spend_store ON google_ads_spend(store_id);
CREATE INDEX idx_google_ads_spend_date ON google_ads_spend(date);
CREATE INDEX idx_google_ads_spend_cred_store_date ON google_ads_spend(credential_id, store_id, date DESC);

COMMENT ON TABLE google_ads_spend IS 'Daily ad spend tracking for Google Ads accounts associated with stores. Tracks spend, impressions, clicks, conversions, and calculated metrics.';

