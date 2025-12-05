/**
 * Migration Runner: Add Return Labels Support
 * 
 * This script runs the migrations to add:
 * 1. label_type column to order_tracking_numbers table
 * 2. return_cost column to orders table
 * 
 * Usage: npx tsx src/migrations/run-return-labels-migration.ts
 */

import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const DATABASE_URL = process.env.NEON_DATABASE_URL;

if (!DATABASE_URL) {
  console.error('❌ NEON_DATABASE_URL environment variable is required');
  process.exit(1);
}

const sql = neon(DATABASE_URL);

async function runMigration() {
  console.log('🚀 Starting return labels migration...\n');

  try {
    // Migration 1: Add label_type to order_tracking_numbers
    console.log('📝 Running migration: add_label_type_to_tracking.sql');
    const migration1Path = join(__dirname, 'add_label_type_to_tracking.sql');
    const migration1SQL = readFileSync(migration1Path, 'utf-8');
    
    // Split by semicolon and execute each statement
    const statements1 = migration1SQL
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));
    
    for (const statement of statements1) {
      try {
        await sql(statement);
      } catch (error: any) {
        // Ignore "already exists" errors
        if (error.message?.includes('already exists') || error.message?.includes('duplicate')) {
          console.log('  ⚠️  Statement already applied (skipping)');
        } else {
          throw error;
        }
      }
    }
    
    console.log('  ✅ Migration 1 completed\n');

    // Migration 2: Add return_cost to orders
    console.log('📝 Running migration: add_return_cost_to_orders.sql');
    const migration2Path = join(__dirname, 'add_return_cost_to_orders.sql');
    const migration2SQL = readFileSync(migration2Path, 'utf-8');
    
    // Split by semicolon and execute each statement
    const statements2 = migration2SQL
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));
    
    for (const statement of statements2) {
      try {
        await sql(statement);
      } catch (error: any) {
        // Ignore "already exists" errors
        if (error.message?.includes('already exists') || error.message?.includes('duplicate')) {
          console.log('  ⚠️  Statement already applied (skipping)');
        } else {
          throw error;
        }
      }
    }
    
    console.log('  ✅ Migration 2 completed\n');

    // Backfill: Set existing tracking numbers to 'outbound'
    // This needs to run after the column is created, so we do it separately
    console.log('🔄 Backfilling existing tracking numbers with label_type="outbound"...');
    try {
      // Check if column exists first
      const checkColumn = await sql`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'order_tracking_numbers' 
          AND column_name = 'label_type'
      `;
      
      if (checkColumn.length > 0) {
        const backfillResult = await sql`
          UPDATE order_tracking_numbers
          SET label_type = 'outbound'
          WHERE label_type IS NULL OR label_type = ''
        `;
        console.log(`  ✅ Backfilled ${backfillResult.rowCount || 0} tracking numbers\n`);
      } else {
        console.log(`  ⚠️  Column not found, skipping backfill\n`);
      }
    } catch (error: any) {
      console.log(`  ⚠️  Backfill skipped: ${error.message}\n`);
    }

    console.log('✅ All migrations completed successfully!');
    console.log('\n📊 Summary:');
    console.log('  - Added label_type column to order_tracking_numbers');
    console.log('  - Added return_cost column to orders');
    console.log('  - Backfilled existing tracking numbers with label_type="outbound"');
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigration()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  });

