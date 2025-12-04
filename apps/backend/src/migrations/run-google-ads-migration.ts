/**
 * Run Google Ads Migration
 * 
 * Run: cd apps/backend && NEON_DATABASE_URL=your-url npx tsx src/migrations/run-google-ads-migration.ts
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
import { join } from 'path';

async function runMigration() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('NEON_DATABASE_URL environment variable is required');
  }

  const sql = neon(databaseUrl);
  const migrationPath = join(process.cwd(), 'src', 'migrations', 'add_google_ads_support.sql');
  const migrationSQL = readFileSync(migrationPath, 'utf-8');

  console.log('🚀 Running Google Ads migration...');
  console.log('   File: add_google_ads_support.sql');
  
  // Split SQL into statements (simple approach - split by semicolon)
  const statements = migrationSQL
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));

  console.log(`   Found ${statements.length} statements to execute\n`);

  try {
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (statement.trim()) {
        try {
          await sql(statement);
          console.log(`   ✅ Statement ${i + 1}/${statements.length} completed`);
        } catch (error) {
          // Some statements might fail if they already exist
          if (error instanceof Error && (
            error.message.includes('already exists') ||
            error.message.includes('duplicate')
          )) {
            console.log(`   ⚠️  Statement ${i + 1} skipped (already exists)`);
          } else {
            console.error(`   ❌ Statement ${i + 1} failed:`, error);
            throw error;
          }
        }
      }
    }
    
    console.log('\n✅ Migration completed successfully!');
    console.log('   Created tables:');
    console.log('   - google_ads_store_associations');
    console.log('   - google_ads_spend');
    console.log('   Updated: credentials table comment');
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    throw error;
  }
}

runMigration()
  .then(() => {
    console.log('\n✨ All done!');
    process.exit(0);
  })
  .catch(error => {
    console.error('\n💥 Migration error:', error);
    process.exit(1);
  });

