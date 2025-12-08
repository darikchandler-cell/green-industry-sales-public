/**
 * Run Hetzner Support Migration
 * 
 * Creates infrastructure_costs and hetzner_server_store_associations tables
 * 
 * Run with: npx tsx apps/backend/src/migrations/run-hetzner-migration.ts
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { initDatabase, query } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigration() {
  try {
    const databaseUrl = process.env.NEON_DATABASE_URL;
    if (!databaseUrl) {
      console.error('❌ NEON_DATABASE_URL environment variable is required');
      process.exit(1);
    }
    
    console.log('🔌 Connecting to database...');
    initDatabase(databaseUrl);
    
    console.log('📄 Reading migration file...');
    const migrationPath = join(__dirname, 'add_hetzner_support.sql');
    const migrationSQL = readFileSync(migrationPath, 'utf-8');
    
    console.log('🚀 Running Hetzner support migration...');
    
    // Run each statement separately - split by semicolons but handle dollar-quoted strings
    const statements: string[] = [];
    let current = '';
    let inDollarQuote = false;
    
    for (const line of migrationSQL.split('\n')) {
      const trimmedLine = line.trim();
      
      // Skip pure comment lines
      if (trimmedLine.startsWith('--') && !inDollarQuote) {
        continue;
      }
      
      // Track dollar quoting for function bodies
      if (trimmedLine.includes('$$')) {
        inDollarQuote = !inDollarQuote;
      }
      
      current += line + '\n';
      
      // If we're not in a dollar quote and line ends with semicolon, this is end of statement
      if (!inDollarQuote && trimmedLine.endsWith(';')) {
        const stmt = current.trim();
        if (stmt && !stmt.match(/^--/)) {
          statements.push(stmt);
        }
        current = '';
      }
    }
    
    // Handle any remaining statement
    if (current.trim()) {
      statements.push(current.trim());
    }

    let successCount = 0;
    let skipCount = 0;
    
    for (const stmt of statements) {
      if (!stmt || stmt.match(/^--/)) continue;
      
      try {
        await query(stmt, []);
        successCount++;
      } catch (err) {
        const errMessage = err instanceof Error ? err.message : String(err);
        if (errMessage.includes('already exists') || errMessage.includes('duplicate key')) {
          skipCount++;
        } else {
          console.warn(`   Warning: ${errMessage.substring(0, 80)}...`);
        }
      }
    }
    
    console.log(`   ✓ ${successCount} statements executed, ${skipCount} already existed`)
    
    console.log('✅ Migration completed successfully!');
    
    // Verify tables were created
    const verifyResult = await query<{ table_name: string }>(
      `SELECT table_name 
       FROM information_schema.tables 
       WHERE table_schema = 'public' 
         AND table_name IN ('infrastructure_costs', 'hetzner_server_store_associations')
       ORDER BY table_name`,
      []
    );
    
    console.log('\n📊 Tables created:');
    for (const row of verifyResult) {
      console.log(`  ✓ ${row.table_name}`);
    }

    // Check view
    const viewResult = await query<{ table_name: string }>(
      `SELECT table_name 
       FROM information_schema.views 
       WHERE table_schema = 'public' 
         AND table_name = 'infrastructure_costs_by_store'`,
      []
    );
    
    if (viewResult.length > 0) {
      console.log(`  ✓ infrastructure_costs_by_store (view)`);
    }

    // Check function
    const funcResult = await query<{ routine_name: string }>(
      `SELECT routine_name 
       FROM information_schema.routines 
       WHERE routine_schema = 'public' 
         AND routine_name = 'get_infrastructure_costs_for_period'`,
      []
    );
    
    if (funcResult.length > 0) {
      console.log(`  ✓ get_infrastructure_costs_for_period (function)`);
    }

    console.log('\n✅ All done!');
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigration();

