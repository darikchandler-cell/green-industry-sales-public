-- Credentials table: securely stores API credentials for all integrations
-- Credentials are encrypted at rest using AES-256-GCM

CREATE TABLE IF NOT EXISTS credentials (
  id SERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  provider_type TEXT NOT NULL, -- 'woocommerce' | 'shopify' | 'walmart' | 'amazon' | 'shippo' | 'stripe'
  name TEXT NOT NULL, -- Display name (e.g., "Big Irrigation", "Lighting Disty")
  code TEXT NOT NULL, -- Unique identifier (e.g., "big-irrigation", "lighting-disty")
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  
  -- Encrypted credential fields (stored as base64-encoded encrypted data)
  -- Format: base64(iv:encrypted_data:auth_tag)
  encrypted_data TEXT NOT NULL,
  
  -- Metadata (non-sensitive configuration)
  metadata JSONB, -- Store non-sensitive config like baseUrl, shop domain, etc.
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by TEXT, -- User who created/updated (for audit)
  
  UNIQUE (provider_type, code),
  UNIQUE (uuid)
);

CREATE INDEX idx_credentials_provider_type ON credentials(provider_type);
CREATE INDEX idx_credentials_active ON credentials(is_active);
CREATE INDEX idx_credentials_code ON credentials(code);

-- Add comment
COMMENT ON TABLE credentials IS 'Stores encrypted API credentials for all integrations. Use encryption utilities to encrypt/decrypt data.';
COMMENT ON COLUMN credentials.encrypted_data IS 'Base64-encoded encrypted data: iv:encrypted_data:auth_tag';
COMMENT ON COLUMN credentials.metadata IS 'Non-sensitive configuration (baseUrl, shop domain, etc.)';

