/**
 * Run Hetzner Store Associations Migration
 * 
 * Creates hetzner_store_associations table (credential-level, like Shippo)
 * 
 * Run with: npx tsx apps/backend/src/migrations/run-hetzner-store-associations.ts
 */

import * as dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { neon } from '@neondatabase/serverless';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/backend/.env
dotenv.config({ path: resolve(__dirname, '../../.env') });

async function runMigration() {
  try {
    const databaseUrl = process.env.NEON_DATABASE_URL;
    if (!databaseUrl) {
      console.error('❌ NEON_DATABASE_URL environment variable is required');
      process.exit(1);
    }
    
    console.log('🔌 Connecting to database...');
    const sql = neon(databaseUrl);
    
    console.log('🚀 Running Hetzner store associations migration...');
    
    // Create the table
    await sql`
      CREATE TABLE IF NOT EXISTS hetzner_store_associations (
        id SERIAL PRIMARY KEY,
        uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
        credential_id INTEGER NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
        store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (credential_id, store_id),
        UNIQUE (uuid)
      )
    `;
    console.log('   ✓ Table hetzner_store_associations created');
    
    // Create indexes (may already exist)
    try {
      await sql`CREATE INDEX IF NOT EXISTS idx_hetzner_store_assoc_credential ON hetzner_store_associations(credential_id)`;
      console.log('   ✓ Index idx_hetzner_store_assoc_credential created');
    } catch (e) {
      // Index may already exist
    }
    
    try {
      await sql`CREATE INDEX IF NOT EXISTS idx_hetzner_store_assoc_store ON hetzner_store_associations(store_id)`;
      console.log('   ✓ Index idx_hetzner_store_assoc_store created');
    } catch (e) {
      // Index may already exist
    }
    
    // Add comment
    await sql`COMMENT ON TABLE hetzner_store_associations IS 'Associates Hetzner Cloud accounts (credentials) with stores. One Hetzner account can serve multiple stores, and costs are divided equally among linked stores for P&L reports.'`;
    console.log('   ✓ Table comment added');
    
    // Verify table was created
    const verifyResult = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_name = 'hetzner_store_associations'
    `;
    
    if (verifyResult.length > 0) {
      console.log('\n✅ Migration completed successfully!');
      console.log('   ✓ hetzner_store_associations table ready');
    } else {
      console.error('❌ Table verification failed');
      process.exit(1);
    }
    
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigration();

