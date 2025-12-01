# Credentials Management Setup

This document describes how to set up and use the secure credentials management system.

## Overview

The credentials management system provides:
- **Encrypted storage** of API credentials at rest (AES-256-GCM)
- **GUI interface** for managing credentials
- **Organized by provider type** (WooCommerce, Shopify, Walmart, Amazon, Shippo, Stripe)
- **Audit trail** (tracks who created/updated credentials)

## Security

All sensitive credential data is encrypted using AES-256-GCM before being stored in the database. The encryption key is stored in an environment variable and never in code.

## Setup

### 1. Run Database Migration

First, create the credentials table:

```bash
cd apps/backend
psql "$NEON_DATABASE_URL" -f src/migrations/add_credentials_table.sql
```

### 2. Set Encryption Key

**CRITICAL**: Set the encryption key environment variable in both backend and frontend:

```bash
# Generate a secure random key (64 hex characters = 32 bytes)
openssl rand -hex 32

# Add to apps/backend/.env
CREDENTIALS_ENCRYPTION_KEY=<your-generated-key>

# Add to apps/web/.env.local
CREDENTIALS_ENCRYPTION_KEY=<same-key>
```

**Important**: 
- Use the SAME key in both backend and frontend
- Never commit this key to version control
- In production, use AWS Secrets Manager or similar

### 3. Seed Initial Credentials (Optional)

To populate the database with the initial credentials:

```bash
cd apps/backend
tsx src/migrations/seedCredentials.ts
```

This will add all the credentials from the provided list.

## Usage

### Accessing the GUI

1. Log into the dashboard
2. Navigate to "Credentials" in the sidebar
3. View, create, edit, or delete credentials

### Provider Types

#### WooCommerce
- **Base URL**: Store URL (e.g., https://example.com)
- **Consumer Key**: WooCommerce API consumer key (ck_...)
- **Consumer Secret**: WooCommerce API consumer secret (cs_...)

#### Shopify
- **Shop Domain**: Shopify shop domain (e.g., example.myshopify.com)
- **Access Token**: Shopify admin API access token (shpat_...)

#### Walmart
- **Client ID**: Walmart API client ID
- **Client Secret**: Walmart API client secret
- **Environment**: sandbox or production

#### Amazon
- **Client ID**: Amazon SP-API client ID
- **Client Secret**: Amazon SP-API client secret
- **Refresh Token**: Amazon SP-API refresh token
- **Seller ID**: Amazon seller ID

#### Shippo
- **API Key**: Shippo API key (shippo_live_...)

#### Stripe
- **API Key**: Stripe API key (sk_live_...)

## API Endpoints

### Backend API (Express)

- `GET /credentials` - List all credentials (without decrypted data)
- `GET /credentials/:id` - Get single credential with decrypted data
- `POST /credentials` - Create new credential
- `PUT /credentials/:id` - Update credential
- `DELETE /credentials/:id` - Soft delete credential

### Frontend API (Next.js)

- `GET /api/credentials` - List all credentials
- `GET /api/credentials/:id` - Get single credential with decrypted data
- `POST /api/credentials` - Create new credential
- `PUT /api/credentials/:id` - Update credential
- `DELETE /api/credentials/:id` - Soft delete credential

All endpoints require authentication.

## Database Schema

```sql
CREATE TABLE credentials (
  id SERIAL PRIMARY KEY,
  uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
  provider_type TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  encrypted_data TEXT NOT NULL,  -- Base64-encoded encrypted credentials
  metadata JSONB,                 -- Non-sensitive config (baseUrl, shop, etc.)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by TEXT,
  UNIQUE (provider_type, code),
  UNIQUE (uuid)
);
```

## Security Best Practices

1. **Encryption Key Management**
   - Use a strong, randomly generated key
   - Store in environment variables or secrets manager
   - Rotate keys periodically (requires re-encrypting all credentials)

2. **Access Control**
   - Only authenticated users can access credentials
   - Consider adding role-based access control for production

3. **Audit Trail**
   - All credential changes are logged with `created_by` field
   - Monitor credential access in production

4. **Backup**
   - Encrypted credentials are included in database backups
   - Ensure backup encryption is also enabled

## Troubleshooting

### "CREDENTIALS_ENCRYPTION_KEY environment variable is required"

Make sure you've set the encryption key in both:
- `apps/backend/.env`
- `apps/web/.env.local`

### "Failed to decrypt credentials"

This usually means:
- The encryption key has changed
- The encrypted data is corrupted
- The key in backend and frontend don't match

**Solution**: Ensure both backend and frontend use the same encryption key.

### Credentials not appearing

1. Check database connection
2. Verify credentials table exists
3. Check if credentials are marked as `is_active = true`

## Migration from Environment Variables

If you're currently storing credentials in environment variables, you can migrate them:

1. Export current credentials from environment
2. Use the GUI to create new credentials
3. Verify functionality
4. Remove old environment variables

## Production Deployment

1. Set `CREDENTIALS_ENCRYPTION_KEY` in production environment
2. Run database migration
3. Seed credentials or add via GUI
4. Verify encryption is working (check `encrypted_data` column is populated)
5. Monitor credential access logs

