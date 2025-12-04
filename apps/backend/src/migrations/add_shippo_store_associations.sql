-- Shippo Store Associations
-- This migration adds support for linking Shippo accounts (credentials) to stores
-- Many-to-many relationship: one Shippo account can be associated with multiple stores

-- Create table to associate Shippo accounts with stores
-- Many-to-many relationship: one Shippo account can be associated with multiple stores
CREATE TABLE IF NOT EXISTS shippo_store_associations (
  id SERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  credential_id INTEGER NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (credential_id, store_id),
  UNIQUE (uuid)
);

CREATE INDEX idx_shippo_store_assoc_credential ON shippo_store_associations(credential_id);
CREATE INDEX idx_shippo_store_assoc_store ON shippo_store_associations(store_id);

COMMENT ON TABLE shippo_store_associations IS 'Associates Shippo accounts (credentials) with stores. One Shippo account can serve multiple stores, but each store typically has one Shippo account.';

