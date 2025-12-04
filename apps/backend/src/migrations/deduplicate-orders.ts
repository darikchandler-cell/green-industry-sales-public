/**
 * Deduplicate Orders
 * 
 * Removes duplicate orders that were created from the same store.
 * Keeps the order with the lowest ID (original) and deletes duplicates.
 * 
 * Usage:
 *   npm run migrate:deduplicate-orders [--dry-run]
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

const log = logger.child({ context: 'migration.deduplicate-orders' });

async function deduplicateOrders(storeId: number, dryRun: boolean = false): Promise<{
  duplicatesFound: number;
  duplicatesRemoved: number;
  errors: string[];
}> {
  const result = {
    duplicatesFound: 0,
    duplicatesRemoved: 0,
    errors: [],
  };

  try {
    // Find duplicate orders by external_order_id (before we added the -store- suffix)
    // We need to find orders that have the same base external_order_id
    // Orders with -store- suffix are duplicates we created during consolidation
    
    // First, find orders that have the pattern external_order_id-store-X
    const duplicateGroups = await query<{
      base_external_order_id: string;
      count: string;
      order_ids: string;
    }>(
      `SELECT 
        CASE 
          WHEN external_order_id LIKE '%-store-%' 
          THEN SPLIT_PART(external_order_id, '-store-', 1)
          ELSE external_order_id
        END as base_external_order_id,
        COUNT(*) as count,
        array_agg(id ORDER BY id) as order_ids
      FROM orders
      WHERE store_id = $1
      GROUP BY base_external_order_id
      HAVING COUNT(*) > 1
      ORDER BY base_external_order_id`,
      [storeId]
    );

    result.duplicatesFound = duplicateGroups.length;

    log.info('Found duplicate order groups', { 
      storeId, 
      groups: duplicateGroups.length 
    });

    for (const group of duplicateGroups) {
      // PostgreSQL array_agg returns an array or string representation
      let orderIds: number[] = [];
      if (Array.isArray(group.order_ids)) {
        orderIds = group.order_ids;
      } else if (typeof group.order_ids === 'string') {
        // Handle PostgreSQL array format "{value1,value2}"
        if (group.order_ids.startsWith('{') && group.order_ids.endsWith('}')) {
          orderIds = group.order_ids.slice(1, -1).split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id));
        } else {
          try {
            orderIds = JSON.parse(group.order_ids);
          } catch {
            orderIds = [];
          }
        }
      }
      
      const keepOrderId = orderIds[0]; // Keep the one with lowest ID (original)
      const deleteOrderIds = orderIds.slice(1); // Delete the rest

      log.info('Processing duplicate group', {
        base_external_order_id: group.base_external_order_id,
        keep_order_id: keepOrderId,
        delete_order_ids: deleteOrderIds,
      });

      if (dryRun) {
        console.log(`  Would keep order ${keepOrderId} and delete orders: ${deleteOrderIds.join(', ')}`);
        result.duplicatesRemoved += deleteOrderIds.length;
      } else {
        try {
          // Delete order items first (foreign key constraint)
          for (const deleteOrderId of deleteOrderIds) {
            await query(
              `DELETE FROM order_items WHERE order_id = $1`,
              [deleteOrderId]
            );
          }

          // Delete duplicate orders
          await query(
            `DELETE FROM orders WHERE id = ANY($1::bigint[])`,
            [deleteOrderIds]
          );

          log.info('Deleted duplicate orders', {
            kept: keepOrderId,
            deleted: deleteOrderIds,
          });
          result.duplicatesRemoved += deleteOrderIds.length;
        } catch (error) {
          const errorMsg = `Failed to delete duplicates for base_external_order_id ${group.base_external_order_id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
          result.errors.push(errorMsg);
          log.error('Error deleting duplicates', error as Error, {
            base_external_order_id: group.base_external_order_id,
          });
        }
      }
    }

    // Also clean up orders with modified external_order_ids (remove the -store-X suffix)
    // to restore original external_order_id
    if (!dryRun) {
      const modifiedOrders = await query<{
        id: number;
        external_order_id: string;
        new_external_order_id: string;
      }>(
        `SELECT 
          id,
          external_order_id,
          SPLIT_PART(external_order_id, '-store-', 1) as new_external_order_id
        FROM orders
        WHERE store_id = $1
          AND external_order_id LIKE '%-store-%'
          AND NOT EXISTS (
            SELECT 1 FROM orders o2
            WHERE o2.store_id = $1
              AND o2.id != orders.id
              AND o2.external_order_id = SPLIT_PART(orders.external_order_id, '-store-', 1)
          )`,
        [storeId]
      );

      for (const order of modifiedOrders) {
        await query(
          `UPDATE orders 
           SET external_order_id = $1, updated_row_at = NOW()
           WHERE id = $2`,
          [order.new_external_order_id, order.id]
        );
        log.info('Restored original external_order_id', {
          order_id: order.id,
          old: order.external_order_id,
          new: order.new_external_order_id,
        });
      }
    }

    // Also clean up order_numbers (remove -store-X suffix if no conflict)
    if (!dryRun) {
      const modifiedOrderNumbers = await query<{
        id: number;
        order_number: string;
        new_order_number: string;
      }>(
        `SELECT 
          id,
          order_number,
          SPLIT_PART(order_number, '-store-', 1) as new_order_number
        FROM orders
        WHERE store_id = $1
          AND order_number LIKE '%-store-%'
          AND NOT EXISTS (
            SELECT 1 FROM orders o2
            WHERE o2.store_id = $1
              AND o2.id != orders.id
              AND o2.order_number = SPLIT_PART(orders.order_number, '-store-', 1)
          )`,
        [storeId]
      );

      for (const order of modifiedOrderNumbers) {
        await query(
          `UPDATE orders 
           SET order_number = $1, updated_row_at = NOW()
           WHERE id = $2`,
          [order.new_order_number, order.id]
        );
        log.info('Restored original order_number', {
          order_id: order.id,
          old: order.order_number,
          new: order.new_order_number,
        });
      }
    }

    return result;
  } catch (error) {
    log.error('Deduplication failed', error as Error);
    throw error;
  }
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    const dryRun = process.argv.includes('--dry-run') || process.argv.includes('-d');

    console.log('\n=== Deduplicate Orders ===\n');
    console.log('This will remove duplicate orders from store 1\n');
    if (dryRun) {
      console.log('🔍 DRY RUN MODE - No changes will be made\n');
    }

    const storeId = 1; // smart-sprinkler

    // Get current order count
    const currentCount = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM orders WHERE store_id = $1`,
      [storeId]
    );
    console.log(`Current order count for store ${storeId}: ${currentCount[0]?.count || '0'}\n`);

    const result = await deduplicateOrders(storeId, dryRun);

    console.log('\n=== Results ===');
    console.log(`Duplicate groups found: ${result.duplicatesFound}`);
    console.log(`Duplicate orders removed: ${result.duplicatesRemoved}`);
    if (result.errors.length > 0) {
      console.log(`Errors: ${result.errors.length}`);
      result.errors.forEach((err, i) => console.log(`  ${i + 1}. ${err}`));
    }

    // Get final order count
    const finalCount = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM orders WHERE store_id = $1`,
      [storeId]
    );
    console.log(`\nFinal order count for store ${storeId}: ${finalCount[0]?.count || '0'}`);

    if (dryRun) {
      console.log('\n⚠️  This was a dry run. Run without --dry-run to apply changes.');
    } else {
      console.log('\n✅ Deduplication completed successfully!');
    }

    process.exit(0);
  } catch (error) {
    log.error('Migration failed', error as Error);
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  }
}

main();

