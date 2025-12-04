/**
 * Add Unique Constraint for Order Number Per Store
 * 
 * Ensures that order_number is unique per store (within a single store, 
 * order numbers must be unique).
 * 
 * Usage:
 *   npm run migrate:unique-order-number [--dry-run]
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

const log = logger.child({ context: 'migration.unique-order-number' });

interface DuplicateResult {
  store_id: number;
  store_code: string;
  order_number: string;
  count: number;
  order_ids: number[];
}

async function findDuplicateOrderNumbers(): Promise<DuplicateResult[]> {
  const duplicates = await query<{
    store_id: number;
    store_code: string;
    order_number: string;
    count: string;
    order_ids: string;
  }>(
    `SELECT 
      o.store_id,
      s.code as store_code,
      o.order_number,
      COUNT(*) as count,
      array_agg(o.id ORDER BY o.id) as order_ids
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE o.order_number IS NOT NULL
      AND o.order_number != ''
    GROUP BY o.store_id, s.code, o.order_number
    HAVING COUNT(*) > 1
    ORDER BY o.store_id, o.order_number`
  );

  return duplicates.map(d => ({
    store_id: d.store_id,
    store_code: d.store_code,
    order_number: d.order_number,
    count: parseInt(d.count),
    order_ids: JSON.parse(d.order_ids) as number[],
  }));
}

async function fixDuplicates(dryRun: boolean = false): Promise<{
  duplicatesFound: number;
  duplicatesFixed: number;
  errors: string[];
}> {
  const result = {
    duplicatesFound: 0,
    duplicatesFixed: 0,
    errors: [],
  };

  const duplicates = await findDuplicateOrderNumbers();
  result.duplicatesFound = duplicates.length;

  log.info('Found duplicate order numbers', { count: duplicates.length });

  for (const dup of duplicates) {
    log.info('Processing duplicate', {
      store_id: dup.store_id,
      store_code: dup.store_code,
      order_number: dup.order_number,
      count: dup.count,
      order_ids: dup.order_ids,
    });

    // Keep the first order (lowest ID), update others to use external_order_id as order_number
    const [keepOrderId, ...updateOrderIds] = dup.order_ids;

    for (const orderId of updateOrderIds) {
      try {
        // Get the external_order_id for this order
        const orderData = await query<{ external_order_id: string }>(
          `SELECT external_order_id 
           FROM orders 
           WHERE id = $1`,
          [orderId]
        );

        if (orderData.length === 0) {
          result.errors.push(`Order ${orderId} not found`);
          continue;
        }

        const newOrderNumber = `${dup.order_number}-${orderData[0].external_order_id}`;

        if (dryRun) {
          log.info('Would update order', {
            order_id: orderId,
            old_order_number: dup.order_number,
            new_order_number: newOrderNumber,
          });
          result.duplicatesFixed++;
        } else {
          await query(
            `UPDATE orders 
             SET order_number = $1, updated_row_at = NOW()
             WHERE id = $2`,
            [newOrderNumber, orderId]
          );

          log.info('Updated order', {
            order_id: orderId,
            old_order_number: dup.order_number,
            new_order_number: newOrderNumber,
          });
          result.duplicatesFixed++;
        }
      } catch (error) {
        const errorMsg = `Failed to fix duplicate for order ${orderId}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        result.errors.push(errorMsg);
        log.error('Error fixing duplicate', error as Error, { order_id: orderId });
      }
    }
  }

  return result;
}

async function addUniqueConstraint(dryRun: boolean = false): Promise<void> {
  if (dryRun) {
    log.info('Would add unique constraint: UNIQUE (store_id, order_number) WHERE order_number IS NOT NULL');
    return;
  }

  try {
    // Add unique constraint with NULL handling
    // PostgreSQL allows multiple NULLs in a unique constraint, but we want to ensure
    // non-NULL order_numbers are unique per store
    await query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_store_order_number_unique 
      ON orders (store_id, order_number) 
      WHERE order_number IS NOT NULL
    `);

    log.info('Added unique constraint on (store_id, order_number)');
  } catch (error) {
    log.error('Failed to add unique constraint', error as Error);
    throw error;
  }
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    const dryRun = process.argv.includes('--dry-run') || process.argv.includes('-d');

    console.log('\n=== Add Unique Constraint for Order Number Per Store ===\n');
    if (dryRun) {
      console.log('🔍 DRY RUN MODE - No changes will be made\n');
    }

    // Step 1: Find and fix duplicates
    console.log('Step 1: Finding duplicate order numbers...');
    const fixResult = await fixDuplicates(dryRun);

    console.log(`\nFound ${fixResult.duplicatesFound} duplicate order number groups`);
    console.log(`Fixed ${fixResult.duplicatesFixed} duplicate orders`);
    if (fixResult.errors.length > 0) {
      console.log(`Errors: ${fixResult.errors.length}`);
      fixResult.errors.forEach((err, i) => console.log(`  ${i + 1}. ${err}`));
    }

    // Step 2: Add unique constraint
    if (fixResult.duplicatesFound === 0 || fixResult.duplicatesFixed > 0) {
      console.log('\nStep 2: Adding unique constraint...');
      await addUniqueConstraint(dryRun);
      console.log('✅ Unique constraint added');
    } else {
      console.log('\n⚠️  Cannot add constraint until duplicates are fixed');
    }

    if (dryRun) {
      console.log('\n⚠️  This was a dry run. Run without --dry-run to apply changes.');
    } else {
      console.log('\n✅ Migration completed successfully!');
    }

    process.exit(0);
  } catch (error) {
    log.error('Migration failed', error as Error);
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  }
}

main();

