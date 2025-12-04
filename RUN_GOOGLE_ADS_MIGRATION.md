# Run Google Ads Migration

The Google Ads tables need to be created in your Neon database. Here's how to run the migration:

## Option 1: Using the Migration Script (Recommended)

```bash
cd apps/backend
NEON_DATABASE_URL="your-neon-database-url" npx tsx src/migrations/run-google-ads-migration.ts
```

## Option 2: Using psql Directly

```bash
psql "$NEON_DATABASE_URL" -f apps/backend/src/migrations/add_google_ads_support.sql
```

## Option 3: Using Neon Console

1. Go to your Neon project dashboard
2. Navigate to SQL Editor
3. Copy the contents of `apps/backend/src/migrations/add_google_ads_support.sql`
4. Paste and run in the SQL Editor

## What Gets Created

The migration creates:

1. **`google_ads_store_associations` table**
   - Links Google Ads credentials to stores
   - Columns: id, uuid, credential_id, store_id, created_at, updated_at

2. **`google_ads_spend` table**
   - Daily ad spend tracking
   - Columns: id, uuid, credential_id, store_id, date, spend, impressions, clicks, conversions, cost_per_click, click_through_rate, conversion_rate, metadata, created_at, updated_at

3. **Indexes** for performance
4. **Updated credentials table comment** to include google-ads

## Verify Tables Were Created

After running the migration, verify in Neon Console:

```sql
-- Check if tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('google_ads_store_associations', 'google_ads_spend');

-- Check table structure
\d google_ads_store_associations
\d google_ads_spend
```

## Troubleshooting

**Error: "relation already exists"**
- Tables already exist, migration can be safely skipped
- Or drop tables first if you want to recreate:
  ```sql
  DROP TABLE IF EXISTS google_ads_spend CASCADE;
  DROP TABLE IF EXISTS google_ads_store_associations CASCADE;
  ```

**Error: "permission denied"**
- Make sure your database user has CREATE TABLE permissions
- Check your NEON_DATABASE_URL has the correct credentials

**Error: "NEON_DATABASE_URL not set"**
- Set the environment variable:
  ```bash
  export NEON_DATABASE_URL="your-neon-database-url"
  ```

