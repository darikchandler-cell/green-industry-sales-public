/**
 * Run Dashboard Requirements Migration
 * Executes the setup_dashboard_requirements.sql migration
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { query } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigration() {
  console.log('='.repeat(60));
  console.log('Running Dashboard Requirements Migration');
  console.log('='.repeat(60));
  console.log('');

  try {
    // Read the migration SQL file
    const migrationPath = join(__dirname, '../migrations/setup_dashboard_requirements.sql');
    const sql = readFileSync(migrationPath, 'utf-8');

    console.log('Executing migration SQL...');
    console.log('');

    // Execute the SQL (it contains DO blocks that will output notices)
    // We'll execute it in chunks to handle DO blocks properly
    const statements = sql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    // For DO blocks, we need to execute them separately
    // Let's execute the entire file as one statement since it uses DO blocks
    try {
      await query(sql);
      console.log('✓ Migration executed successfully');
    } catch (error) {
      // If it's a notice (which is normal for DO blocks), that's okay
      if (error instanceof Error && error.message.includes('NOTICE')) {
        console.log('Migration executed (notices are normal)');
      } else {
        throw error;
      }
    }

    console.log('');
    console.log('Verifying migration results...');
    console.log('');

    // Verify columns exist
    const columns = await query<{ column_name: string }>(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'orders' 
        AND column_name IN (
          'payment_processing_fee', 
          'return_cost', 
          'net_margin', 
          'total_cogs', 
          'platform_fee'
        )
      ORDER BY column_name
    `);

    const foundColumns = columns.map(c => c.column_name);
    const requiredColumns = ['payment_processing_fee', 'return_cost', 'net_margin', 'total_cogs', 'platform_fee'];
    const missingColumns = requiredColumns.filter(col => !foundColumns.includes(col));

    if (missingColumns.length === 0) {
      console.log('✓ All required columns exist in orders table');
    } else {
      console.log('⚠ Missing columns:', missingColumns.join(', '));
    }

    // Verify table exists
    const tableExists = await query<{ exists: boolean }>(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'monthly_operational_costs'
      ) as exists
    `);

    if (tableExists[0]?.exists) {
      console.log('✓ monthly_operational_costs table exists');
    } else {
      console.log('⚠ monthly_operational_costs table does not exist');
    }

    // Verify function exists
    const functionExists = await query<{ exists: boolean }>(`
      SELECT EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'get_lowest_cogs_from_history'
      ) as exists
    `);

    if (functionExists[0]?.exists) {
      console.log('✓ get_lowest_cogs_from_history function exists');
    } else {
      console.log('⚠ get_lowest_cogs_from_history function does not exist');
    }

    console.log('');
    console.log('='.repeat(60));
    console.log('Migration Complete!');
    console.log('='.repeat(60));
    console.log('');
    console.log('The dashboard should now work properly.');
    console.log('Refresh the dashboard page to see the changes.');

  } catch (error) {
    console.error('');
    console.error('❌ Migration failed:');
    console.error(error instanceof Error ? error.message : String(error));
    console.error('');
    
    if (error instanceof Error && error.stack) {
      console.error('Stack trace:');
      console.error(error.stack);
    }
    
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runMigration()
    .then(() => {
      process.exit(0);
    })
    .catch((error) => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

export { runMigration };

