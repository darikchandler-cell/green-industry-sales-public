/**
 * Migration Runner: Add margin columns to orders table
 * 
 * Run with: npx tsx apps/backend/src/migrations/run-margin-migration.ts
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { loadDbOnlyConfig } from '../utils/dbOnlyConfig.js';
import { initDatabase, query } from '../db.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'margin_migration' });

async function runMigration(): Promise<void> {
  log.info('Starting margin columns migration...');
  
  try {
    // Add platform_fee column
    await query(`
      ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS platform_fee NUMERIC(12,2) DEFAULT 0
    `);
    log.info('Added platform_fee column');
    
    // Add net_margin column
    await query(`
      ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS net_margin NUMERIC(12,2)
    `);
    log.info('Added net_margin column');
    
    // Add total_cogs column
    await query(`
      ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS total_cogs NUMERIC(12,2)
    `);
    log.info('Added total_cogs column');
    
    // Add indexes
    await query(`
      CREATE INDEX IF NOT EXISTS idx_orders_platform_fee ON orders(platform_fee) WHERE platform_fee > 0
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_orders_net_margin ON orders(net_margin) WHERE net_margin IS NOT NULL
    `);
    log.info('Added indexes');
    
    // Add comments
    await query(`
      COMMENT ON COLUMN orders.platform_fee IS 'Platform referral fee: 15% of revenue for Amazon/Walmart orders, 0 for others'
    `);
    await query(`
      COMMENT ON COLUMN orders.net_margin IS 'Net margin = revenue - platform_fee - total_cogs - shipping_cost_actual'
    `);
    await query(`
      COMMENT ON COLUMN orders.total_cogs IS 'Total COGS for all items in the order'
    `);
    
    log.info('Migration completed successfully');
  } catch (error) {
    log.error('Migration failed', error as Error);
    throw error;
  }
}

async function main(): Promise<void> {
  try {
    const config = loadDbOnlyConfig();
    initDatabase(config.databaseUrl);
    
    await runMigration();
    
    console.log('✅ Migration completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('run-margin-migration.ts')) {
  main();
}

export { runMigration };

