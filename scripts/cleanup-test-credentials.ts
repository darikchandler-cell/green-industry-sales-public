/**
 * Cleanup Test Credentials
 * 
 * Removes test credentials from the database that were left behind
 * from running test-credentials-flow.ts
 * 
 * Usage: 
 *   cd apps/web && npx tsx ../../scripts/cleanup-test-credentials.ts
 */

import { config } from 'dotenv';
import { resolve } from 'path';
import { neon } from '@neondatabase/serverless';

// Load .env from apps/web
config({ path: resolve(process.cwd(), '.env') });
config({ path: resolve(process.cwd(), 'apps/web/.env') });
config({ path: resolve(process.cwd(), '../.env') });

async function cleanup() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  
  if (!databaseUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }

  const sql = neon(databaseUrl);

  console.log('🧹 Cleaning up test credentials...\n');

  try {
    // First, show what will be deleted
    const testCredentials = await sql(
      `SELECT id, provider_type, name, code, created_at 
       FROM credentials 
       WHERE code LIKE 'test-%'
       ORDER BY provider_type, name`
    );

    if (testCredentials.length === 0) {
      console.log('✅ No test credentials found. Database is clean!');
      process.exit(0);
    }

    console.log(`Found ${testCredentials.length} test credential(s) to remove:\n`);
    
    for (const cred of testCredentials) {
      console.log(`  - [${cred.provider_type}] ${cred.name} (code: ${cred.code})`);
    }

    // Delete test credentials
    const result = await sql(
      `DELETE FROM credentials WHERE code LIKE 'test-%' RETURNING id, name`
    );

    console.log(`\n✅ Deleted ${result.length} test credential(s)`);
    
    // Also check for and clean up any orphaned stores created by test credentials
    const orphanedStores = await sql(
      `SELECT id, platform, code, name 
       FROM stores 
       WHERE code LIKE 'test-%' AND is_active = true`
    );

    if (orphanedStores.length > 0) {
      console.log(`\nFound ${orphanedStores.length} test store(s):`);
      for (const store of orphanedStores) {
        console.log(`  - [${store.platform}] ${store.name} (code: ${store.code})`);
      }

      // Deactivate test stores (don't delete to preserve referential integrity)
      await sql(
        `UPDATE stores SET is_active = false WHERE code LIKE 'test-%'`
      );
      console.log(`✅ Deactivated ${orphanedStores.length} test store(s)`);
    }

    console.log('\n🎉 Cleanup complete!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Cleanup failed:', error);
    process.exit(1);
  }
}

cleanup();

