/**
 * Master Data Fix Script
 * 
 * Runs all data integrity fixes:
 * 1. Backfill customer_ids for orders
 * 2. Refresh materialized view
 * 3. Recalculate customer stats
 * 
 * Usage:
 *   npm run fix:data-issues          # Run all fixes
 *   npm run fix:data-issues --dry-run # Preview changes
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

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { logger } from '../utils/logger.js';
import { backfillCustomerIds } from './backfill-customer-ids.js';

const log = logger.child({ operation: 'fix_data_issues' });

interface FixResults {
  customerIds: {
    ordersProcessed: number;
    ordersUpdated: number;
    customersCreated: number;
    errors: string[];
  };
  materializedView: {
    refreshed: boolean;
    error?: string;
  };
  customerStats: {
    customersUpdated: number;
    error?: string;
  };
}

async function refreshMaterializedView(dryRun: boolean): Promise<{ refreshed: boolean; error?: string }> {
  try {
    // Check if view exists
    const viewExists = await query<{ exists: boolean }>(
      `SELECT EXISTS (
        SELECT 1 FROM pg_matviews WHERE matviewname = 'sku_sales_daily'
      ) as exists`
    );

    if (!viewExists[0]?.exists) {
      log.warn('Materialized view does not exist, skipping refresh');
      return { refreshed: false, error: 'Materialized view does not exist' };
    }

    if (dryRun) {
      log.info('Would refresh materialized view');
      return { refreshed: false };
    }

    log.info('Refreshing materialized view...');
    await query('REFRESH MATERIALIZED VIEW CONCURRENTLY sku_sales_daily');
    log.info('Materialized view refreshed');
    return { refreshed: true };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    log.error('Failed to refresh materialized view', error as Error);
    return { refreshed: false, error: errorMsg };
  }
}

async function recalculateCustomerStats(dryRun: boolean): Promise<{ customersUpdated: number; error?: string }> {
  try {
    if (dryRun) {
      log.info('Would recalculate customer stats');
      return { customersUpdated: 0 };
    }

    log.info('Recalculating customer stats...');
    
    // Get all customer IDs
    const customers = await query<{ id: number }>(
      `SELECT id FROM customers ORDER BY id`
    );

    let updated = 0;
    const errors: string[] = [];

    for (const customer of customers) {
      try {
        await query(
          `UPDATE customers
           SET total_orders = (
             SELECT COUNT(*) FROM orders 
             WHERE customer_id = $1 
             AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
           ) + (
             SELECT COUNT(*) FROM custom_orders 
             WHERE customer_id = $1 
             AND status = 'paid'
           ),
           total_revenue = (
             SELECT COALESCE(SUM(total_gross), 0) FROM orders 
             WHERE customer_id = $1 
             AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
           ) + (
             SELECT COALESCE(SUM(total_customer_paid), 0) FROM custom_orders 
             WHERE customer_id = $1 
             AND status = 'paid'
           ),
           first_order_date = (
             SELECT MIN(placed_at) FROM (
               SELECT placed_at FROM orders 
               WHERE customer_id = $1 
               AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
               UNION ALL
               SELECT placed_at FROM custom_orders 
               WHERE customer_id = $1 
               AND status = 'paid'
             ) AS all_orders
           ),
           last_order_date = (
             SELECT MAX(placed_at) FROM (
               SELECT placed_at FROM orders 
               WHERE customer_id = $1 
               AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
               UNION ALL
               SELECT placed_at FROM custom_orders 
               WHERE customer_id = $1 
               AND status = 'paid'
             ) AS all_orders
           ),
           updated_at = NOW()
           WHERE id = $1`,
          [customer.id]
        );
        updated++;
      } catch (error) {
        errors.push(`Customer ${customer.id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    if (errors.length > 0) {
      log.warn('Some customer stats updates failed', { errorCount: errors.length });
      return { customersUpdated: updated, error: `${errors.length} errors (see logs)` };
    }

    log.info('Customer stats recalculated', { customersUpdated: updated });
    return { customersUpdated: updated };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    log.error('Failed to recalculate customer stats', error as Error);
    return { customersUpdated: 0, error: errorMsg };
  }
}

async function fixAllDataIssues(dryRun: boolean = false): Promise<FixResults> {
  log.info('Starting data fixes', { dryRun });

  const results: FixResults = {
    customerIds: {
      ordersProcessed: 0,
      ordersUpdated: 0,
      customersCreated: 0,
      errors: [],
    },
    materializedView: {
      refreshed: false,
    },
    customerStats: {
      customersUpdated: 0,
    },
  };

  try {
    // 1. Backfill customer IDs
    console.log('\n1️⃣  Backfilling customer IDs...');
    results.customerIds = await backfillCustomerIds(dryRun);

    // 2. Refresh materialized view
    console.log('\n2️⃣  Refreshing materialized view...');
    results.materializedView = await refreshMaterializedView(dryRun);

    // 3. Recalculate customer stats
    console.log('\n3️⃣  Recalculating customer stats...');
    results.customerStats = await recalculateCustomerStats(dryRun);

    return results;
  } catch (error) {
    log.error('Data fixes failed', error as Error);
    throw error;
  }
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);

    const dryRun = process.argv.includes('--dry-run') || process.argv.includes('-d');

    console.log('\n' + '='.repeat(80));
    console.log('DATA FIX SCRIPT');
    console.log('='.repeat(80));

    if (dryRun) {
      console.log('\n🔍 DRY RUN MODE - No changes will be made\n');
    } else {
      console.log('\n⚠️  LIVE MODE - Changes will be applied\n');
    }

    const results = await fixAllDataIssues(dryRun);

    console.log('\n' + '='.repeat(80));
    console.log('FIX RESULTS');
    console.log('='.repeat(80) + '\n');

    // Customer IDs
    console.log('📋 Customer ID Backfill:');
    console.log(`   Orders processed: ${results.customerIds.ordersProcessed}`);
    console.log(`   Orders updated: ${results.customerIds.ordersUpdated}`);
    console.log(`   Customers created: ${results.customerIds.customersCreated}`);
    if (results.customerIds.errors.length > 0) {
      console.log(`   ⚠️  Errors: ${results.customerIds.errors.length}`);
      results.customerIds.errors.slice(0, 5).forEach(err => console.log(`      - ${err}`));
    }
    console.log('');

    // Materialized View
    console.log('📊 Materialized View:');
    if (results.materializedView.refreshed) {
      console.log('   ✅ Refreshed successfully');
    } else if (results.materializedView.error) {
      console.log(`   ❌ Error: ${results.materializedView.error}`);
    } else {
      console.log('   ⏭️  Skipped (dry run)');
    }
    console.log('');

    // Customer Stats
    console.log('👥 Customer Stats:');
    if (results.customerStats.customersUpdated > 0) {
      console.log(`   ✅ Updated ${results.customerStats.customersUpdated} customers`);
    } else if (results.customerStats.error) {
      console.log(`   ❌ Error: ${results.customerStats.error}`);
    } else {
      console.log('   ⏭️  Skipped (dry run)');
    }
    console.log('');

    console.log('='.repeat(80));

    if (dryRun) {
      console.log('\n⚠️  This was a dry run. No changes were made.');
      console.log('Run without --dry-run to apply changes.\n');
    } else {
      const totalErrors = results.customerIds.errors.length;
      if (totalErrors === 0) {
        console.log('\n✅ All fixes completed successfully!\n');
      } else {
        console.log(`\n⚠️  Fixes completed with ${totalErrors} error(s). See details above.\n`);
      }
    }

    process.exit(0);
  } catch (error) {
    log.error('Fix script failed', error as Error);
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('fix-data-issues.ts')) {
  main();
}

export { fixAllDataIssues };

