/**
 * Run Shippo migrations
 * Run: cd apps/backend && npx tsx src/migrations/run-shippo-migrations.ts
 */

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigration() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }

  const sql = neon(databaseUrl);

  const migrations = [
    {
      name: 'add_shippo_store_associations.sql',
      description: 'Shippo store associations table',
    },
    {
      name: 'add_tracking_and_shippo_credential.sql',
      description: 'Tracking number and Shippo credential ID columns',
    },
  ];

  for (const migration of migrations) {
    try {
      console.log(`\n📝 Running migration: ${migration.name}`);
      console.log(`   ${migration.description}`);

      const migrationPath = join(__dirname, migration.name);
      const migrationSQL = readFileSync(migrationPath, 'utf-8');

      // Split by semicolons and execute each statement
      // Filter out comments and empty lines
      const lines = migrationSQL.split('\n');
      const cleanLines = lines.filter(line => {
        const trimmed = line.trim();
        return trimmed.length > 0 && !trimmed.startsWith('--');
      });
      const cleanSQL = cleanLines.join('\n');
      
      const statements = cleanSQL
        .split(';')
        .map(s => s.trim())
        .filter(s => s.length > 0);

      for (let i = 0; i < statements.length; i++) {
        const statement = statements[i];
        if (statement.trim()) {
          try {
            // Add semicolon back for execution
            await sql(statement + ';');
            console.log(`   ✅ Statement ${i + 1}/${statements.length} completed`);
          } catch (error: any) {
            // Some statements might fail if they already exist
            if (error && (
              error.message?.includes('already exists') ||
              error.message?.includes('duplicate key') ||
              error.message?.includes('relation already exists') ||
              error.code === '42P07' || // relation already exists
              error.code === '42710' || // duplicate object
              error.code === '42P16'    // index already exists
            )) {
              console.log(`   ⚠️  Statement ${i + 1} skipped (already exists)`);
            } else {
              console.error(`   ❌ Statement ${i + 1} failed:`, statement.substring(0, 100));
              throw error;
            }
          }
        }
      }

      console.log(`✅ Migration ${migration.name} completed successfully!`);
    } catch (error) {
      console.error(`❌ Error running migration ${migration.name}:`, error);
      if (error instanceof Error) {
        console.error(`   ${error.message}`);
      }
      process.exit(1);
    }
  }

  console.log('\n✅ All Shippo migrations completed successfully!');
  console.log('\n📋 Summary:');
  console.log('   - shippo_store_associations table created');
  console.log('   - tracking_number column added to orders');
  console.log('   - shippo_credential_id column added to orders');
  console.log('   - Indexes created');
}

runMigration().catch((error) => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});

