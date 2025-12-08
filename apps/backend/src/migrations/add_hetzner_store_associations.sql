-- Hetzner Store Associations
-- This migration adds support for linking Hetzner accounts (credentials) to stores
-- Many-to-many relationship: one Hetzner account can be associated with multiple stores
-- Costs are divided equally among linked stores for P&L reports

-- Create table to associate Hetzner accounts with stores
CREATE TABLE IF NOT EXISTS hetzner_store_associations (
  id SERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  credential_id INTEGER NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (credential_id, store_id),
  UNIQUE (uuid)
);

CREATE INDEX IF NOT EXISTS idx_hetzner_store_assoc_credential ON hetzner_store_associations(credential_id);
CREATE INDEX IF NOT EXISTS idx_hetzner_store_assoc_store ON hetzner_store_associations(store_id);

COMMENT ON TABLE hetzner_store_associations IS 'Associates Hetzner Cloud accounts (credentials) with stores. One Hetzner account can serve multiple stores, and costs are divided equally among linked stores for P&L reports.';

