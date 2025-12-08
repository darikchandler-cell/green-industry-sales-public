/**
 * Run Hetzner Multi-Store Migration
 * 
 * Allows multiple stores to be associated with a single Hetzner server
 * 
 * Run with: npx tsx apps/backend/src/migrations/run-hetzner-multi-store.ts
 */

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import { neon } from '@neondatabase/serverless';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config({ path: resolve(__dirname, '../../.env') });

async function runMigration() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  
  if (!databaseUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }

  console.log('🔌 Connecting to database...');
  const sql = neon(databaseUrl);

  try {
    // Read the migration SQL file
    const migrationPath = resolve(__dirname, 'add_hetzner_multi_store.sql');
    const migrationSql = readFileSync(migrationPath, 'utf8');

    console.log('📄 Running Hetzner multi-store migration...');

    // Split into individual statements
    const statements = migrationSql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    for (const statement of statements) {
      try {
        console.log(`  ⏳ ${statement.substring(0, 60)}...`);
        await sql(statement);
        console.log(`  ✅ Done`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        // Ignore "already exists" or "does not exist" errors for idempotency
        if (errorMessage.includes('already exists') || 
            errorMessage.includes('does not exist') ||
            errorMessage.includes('constraint') && errorMessage.includes('does not exist')) {
          console.log(`  ⚠️  Skipped (${errorMessage})`);
        } else {
          throw error;
        }
      }
    }

    console.log('\n🎉 Migration completed successfully!');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigration();

