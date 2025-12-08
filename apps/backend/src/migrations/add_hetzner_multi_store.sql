-- Migration: Allow multiple stores per Hetzner server
-- This changes the unique constraint from (credential_id, server_id) to (credential_id, server_id, store_id)
-- enabling cost splitting across multiple stores

-- Step 1: Drop existing unique constraint
ALTER TABLE hetzner_server_store_associations 
DROP CONSTRAINT IF EXISTS hetzner_server_store_associations_credential_id_server_id_key;

-- Step 2: Add new unique constraint allowing multiple stores per server
ALTER TABLE hetzner_server_store_associations 
ADD CONSTRAINT hetzner_server_store_associations_unique_server_store 
UNIQUE (credential_id, server_id, store_id);

-- Step 3: Update the table comment
COMMENT ON TABLE hetzner_server_store_associations IS 
  'Associates Hetzner servers with stores for cost allocation. Multiple stores can be linked to one server with allocation_percent split.';

-- Step 4: Update allocation_percent comment
COMMENT ON COLUMN hetzner_server_store_associations.allocation_percent IS 
  'Percentage of server cost allocated to this store. When multiple stores are assigned, percentages should sum to 100%.';

