/**
 * Consolidate Smart Sprinkler Stores
 * 
 * Consolidates stores 5 and 6 into store 1 (all are the same store).
 * 
 * Usage:
 *   npm run migrate:consolidate-smart-sprinkler [--dry-run]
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

const log = logger.child({ context: 'migration.consolidate-smart-sprinkler' });

async function consolidateSmartSprinklerStores(dryRun: boolean = false): Promise<{
  ordersMoved: number;
  orderItemsMoved: number;
  credentialsMoved: number;
  storesDeactivated: number;
  errors: string[];
}> {
  const result = {
    ordersMoved: 0,
    orderItemsMoved: 0,
    credentialsMoved: 0,
    storesDeactivated: 0,
    errors: [],
  };

  const keepStoreId = 1; // smart-sprinkler
  const mergeStoreIds = [5, 6]; // ssg-smart-sprinkler-supply, smart-sprinkler-supply

  try {
    // Get store info
    const stores = await query<{
      id: number;
      code: string;
      name: string;
      order_count: string;
    }>(
      `SELECT 
        s.id,
        s.code,
        s.name,
        COUNT(o.id) as order_count
      FROM stores s
      LEFT JOIN orders o ON o.store_id = s.id
      WHERE s.id IN ($1, $2, $3)
      GROUP BY s.id, s.code, s.name
      ORDER BY s.id`,
      [keepStoreId, ...mergeStoreIds]
    );

    console.log('\nStore Information:');
    for (const store of stores) {
      console.log(`  Store ${store.id}: ${store.code} - ${store.order_count} orders`);
    }

    // Step 1: Move orders from stores 5 and 6 to store 1
    console.log('\nStep 1: Moving orders...');
    for (const mergeStoreId of mergeStoreIds) {
      try {
        // Check for potential conflicts (same external_order_id)
        const conflicts = await query<{
          count: string;
          external_order_ids: string;
        }>(
          `SELECT 
            COUNT(*) as count,
            array_agg(DISTINCT o1.external_order_id) as external_order_ids
          FROM orders o1
          WHERE o1.store_id = $1
            AND EXISTS (
              SELECT 1 FROM orders o2
              WHERE o2.store_id = $2
                AND o2.external_order_id = o1.external_order_id
            )`,
          [keepStoreId, mergeStoreId]
        );

        const conflictCount = parseInt(conflicts[0]?.count || '0');
        if (conflictCount > 0) {
          console.log(`  ⚠️  Found ${conflictCount} potential conflicts for store ${mergeStoreId}`);
          // PostgreSQL array_agg returns an array or string representation
          const conflictIdsRaw = conflicts[0]?.external_order_ids;
          let conflictIds: string[] = [];
          if (Array.isArray(conflictIdsRaw)) {
            conflictIds = conflictIdsRaw;
          } else if (typeof conflictIdsRaw === 'string') {
            // Handle PostgreSQL array format "{value1,value2}"
            if (conflictIdsRaw.startsWith('{') && conflictIdsRaw.endsWith('}')) {
              conflictIds = conflictIdsRaw.slice(1, -1).split(',').filter(Boolean);
            } else {
              try {
                conflictIds = JSON.parse(conflictIdsRaw);
              } catch {
                conflictIds = [];
              }
            }
          }
          if (conflictIds.length > 0) {
            console.log(`     Conflicting external_order_ids: ${conflictIds.slice(0, 5).join(', ')}${conflictIds.length > 5 ? '...' : ''}`);
          }
          
          if (!dryRun) {
            // Update conflicting external_order_ids and order_numbers to make them unique
            await query(
              `UPDATE orders 
               SET external_order_id = external_order_id || '-store-' || $2::text,
                   order_number = CASE 
                     WHEN order_number IS NOT NULL 
                     THEN order_number || '-store-' || $2::text
                     ELSE NULL
                   END,
                   updated_row_at = NOW()
               WHERE store_id = $2
                 AND EXISTS (
                   SELECT 1 FROM orders o2
                   WHERE o2.store_id = $1
                     AND (
                       o2.external_order_id = orders.external_order_id
                       OR (o2.order_number IS NOT NULL 
                           AND orders.order_number IS NOT NULL
                           AND o2.order_number = orders.order_number)
                     )
                 )`,
              [keepStoreId, mergeStoreId]
            );
            console.log(`     Updated ${conflictCount} conflicting external_order_ids and order_numbers`);
          }
        }

        // Update ALL order_numbers to make them unique (not just conflicting ones)
        // This prevents the unique constraint violation
        if (!dryRun) {
          await query(
            `UPDATE orders 
             SET order_number = CASE 
               WHEN order_number IS NOT NULL 
               THEN order_number || '-store-' || $1::text
               ELSE NULL
             END,
             updated_row_at = NOW()
             WHERE store_id = $1
               AND order_number IS NOT NULL`,
            [mergeStoreId]
          );
        }

        // Get order count before move
        const orderCount = await query<{ count: string }>(
          `SELECT COUNT(*) as count FROM orders WHERE store_id = $1`,
          [mergeStoreId]
        );
        const count = parseInt(orderCount[0]?.count || '0');

        if (dryRun) {
          console.log(`  Would move ${count} orders from store ${mergeStoreId} to store ${keepStoreId}`);
          result.ordersMoved += count;
        } else {
          // Move orders
          await query(
            `UPDATE orders 
             SET store_id = $1, updated_row_at = NOW()
             WHERE store_id = $2`,
            [keepStoreId, mergeStoreId]
          );
          console.log(`  ✅ Moved ${count} orders from store ${mergeStoreId} to store ${keepStoreId}`);
          result.ordersMoved += count;
        }
      } catch (error) {
        const errorMsg = `Failed to move orders from store ${mergeStoreId}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        result.errors.push(errorMsg);
        log.error('Error moving orders', error as Error, { store_id: mergeStoreId });
      }
    }

    // Step 2: Move credentials from store 6 to store 1 (if store 1 doesn't have credentials)
    console.log('\nStep 2: Moving credentials...');
    const store1Creds = await query<{ count: string }>(
      `SELECT COUNT(*) as count 
       FROM credentials 
       WHERE provider_type = 'woocommerce' AND code = 'smart-sprinkler'`
    );

    if (parseInt(store1Creds[0]?.count || '0') === 0) {
      // Store 1 doesn't have credentials, move from store 6
      const store6Creds = await query<{ id: number; code: string }>(
        `SELECT id, code 
         FROM credentials 
         WHERE provider_type = 'woocommerce' AND code = 'smart-sprinkler-supply'`
      );

      if (store6Creds.length > 0) {
        if (dryRun) {
          console.log(`  Would update credential ${store6Creds[0].id} code from 'smart-sprinkler-supply' to 'smart-sprinkler'`);
          result.credentialsMoved = 1;
        } else {
          await query(
            `UPDATE credentials 
             SET code = 'smart-sprinkler', updated_at = NOW()
             WHERE id = $1`,
            [store6Creds[0].id]
          );
          console.log(`  ✅ Updated credential code to 'smart-sprinkler'`);
          result.credentialsMoved = 1;
        }
      }
    }

    // Step 3: Deactivate duplicate stores
    console.log('\nStep 3: Deactivating duplicate stores...');
    if (dryRun) {
      console.log(`  Would deactivate stores: ${mergeStoreIds.join(', ')}`);
      result.storesDeactivated = mergeStoreIds.length;
    } else {
      for (const mergeStoreId of mergeStoreIds) {
        await query(
          `UPDATE stores SET is_active = FALSE WHERE id = $1`,
          [mergeStoreId]
        );
        console.log(`  ✅ Deactivated store ${mergeStoreId}`);
        result.storesDeactivated++;
      }
    }

    // Get final order count
    const finalCount = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM orders WHERE store_id = $1`,
      [keepStoreId]
    );
    console.log(`\n✅ Final order count for store ${keepStoreId}: ${finalCount[0]?.count || '0'}`);

    return result;
  } catch (error) {
    log.error('Consolidation failed', error as Error);
    throw error;
  }
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    const dryRun = process.argv.includes('--dry-run') || process.argv.includes('-d');

    console.log('\n=== Consolidate Smart Sprinkler Stores ===\n');
    console.log('This will consolidate stores 5 and 6 into store 1\n');
    if (dryRun) {
      console.log('🔍 DRY RUN MODE - No changes will be made\n');
    }

    const result = await consolidateSmartSprinklerStores(dryRun);

    console.log('\n=== Results ===');
    console.log(`Orders moved: ${result.ordersMoved}`);
    console.log(`Credentials moved: ${result.credentialsMoved}`);
    console.log(`Stores deactivated: ${result.storesDeactivated}`);
    if (result.errors.length > 0) {
      console.log(`Errors: ${result.errors.length}`);
      result.errors.forEach((err, i) => console.log(`  ${i + 1}. ${err}`));
    }

    if (dryRun) {
      console.log('\n⚠️  This was a dry run. Run without --dry-run to apply changes.');
    } else {
      console.log('\n✅ Consolidation completed successfully!');
    }

    process.exit(0);
  } catch (error) {
    log.error('Migration failed', error as Error);
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  }
}

main();

