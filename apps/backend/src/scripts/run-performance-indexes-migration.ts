/**
 * Run Performance Indexes Migration
 * 
 * This script adds critical composite indexes to improve query performance.
 * Expected impact: 50-70% faster queries on dashboard metrics.
 * 
 * Usage:
 *   npx tsx apps/backend/src/scripts/run-performance-indexes-migration.ts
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

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { loadDbOnlyConfig } from '../utils/dbOnlyConfig.js';
import { initDatabase, query } from '../db.js';
import { logger } from '../utils/logger.js';

async function runMigration() {
  try {
    logger.info('Starting performance indexes migration...', {
      context: 'migration',
    });

    // Load database configuration
    const config = loadDbOnlyConfig();
    
    // Initialize database connection
    initDatabase(config.databaseUrl);

    // Read migration SQL file
    // Get the directory of this script, then go up to migrations
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = dirname(__filename);
    const migrationPath = join(
      __dirname,
      '../migrations/add_performance_indexes.sql'
    );
    const sql = readFileSync(migrationPath, 'utf-8');

    // Execute migration
    logger.info('Executing performance indexes migration...', {
      context: 'migration',
    });

    // Execute CREATE INDEX statements directly (they use IF NOT EXISTS)
    const indexStatements = [
      `CREATE INDEX IF NOT EXISTS idx_sku_price_history_lookup 
       ON sku_price_history(normalized_sku, effective_from, effective_to) 
       WHERE cost_of_goods IS NOT NULL`,
      `CREATE INDEX IF NOT EXISTS idx_orders_placed_at_status 
       ON orders(placed_at, status) 
       WHERE status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      `CREATE INDEX IF NOT EXISTS idx_order_items_order_sku 
       ON order_items(order_id, normalized_sku)`,
      `CREATE INDEX IF NOT EXISTS idx_orders_profitability_covering 
       ON orders(placed_at, status, total_gross, shipping_cost_actual, total_shipping, shipping_profit, total_tax, total_discount, payment_processing_fee, return_cost) 
       WHERE status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      `CREATE INDEX IF NOT EXISTS idx_order_items_aggregation 
       ON order_items(order_id, quantity, line_total, normalized_sku)`,
      `CREATE INDEX IF NOT EXISTS idx_custom_orders_placed_at_status 
       ON custom_orders(placed_at, status) 
       WHERE status = 'paid'`,
    ];

    for (const statement of indexStatements) {
      try {
        await query(statement);
        logger.info('Created index', {
          context: 'migration',
          index: statement.match(/idx_\w+/)?.[0] || 'unknown',
        });
      } catch (error) {
        // Ignore "already exists" errors
        if (error instanceof Error && error.message.includes('already exists')) {
          logger.warn('Index already exists, skipping', {
            context: 'migration',
            index: statement.match(/idx_\w+/)?.[0] || 'unknown',
          });
        } else {
          throw error;
        }
      }
    }

    // Run ANALYZE to update statistics
    logger.info('Updating database statistics...', {
      context: 'migration',
    });

    await query('ANALYZE orders');
    await query('ANALYZE order_items');
    await query('ANALYZE sku_price_history');
    await query('ANALYZE custom_orders');

    logger.info('Performance indexes migration completed successfully!', {
      context: 'migration',
    });

    logger.info('Next steps:', {
      context: 'migration',
      steps: [
        '1. Monitor query performance in dashboard',
        '2. Check EXPLAIN ANALYZE on slow queries to verify index usage',
        '3. Expected improvement: 50-70% faster queries',
      ],
    });

    process.exit(0);
  } catch (error) {
    logger.error('Migration failed', error as Error, {
      context: 'migration',
    });
    process.exit(1);
  }
}

// Run migration
runMigration();

