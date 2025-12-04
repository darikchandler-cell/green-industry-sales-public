/**
 * Backfill Walmart Orders Status
 * 
 * Updates all Walmart orders with status 'processing' to 'paid'
 * This ensures Walmart orders are included in paid revenue calculations.
 */

import 'dotenv/config';
import { initDatabase, query, queryOne } from '../db.js';
import { loadConfig } from '../config.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'backfill_walmart_status' });

async function backfillWalmartStatus() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  log.info('Starting Walmart status backfill');

  // Get all Walmart stores
  const walmartStores = await query<{
    id: number;
    code: string;
    name: string;
  }>(
    `SELECT id, code, name
     FROM stores
     WHERE platform = 'walmart'`
  );

  if (walmartStores.length === 0) {
    log.info('No Walmart stores found');
    console.log('\n⚠️  No Walmart stores found in database.');
    return;
  }

  console.log(`\n🔄 Found ${walmartStores.length} Walmart store(s)\n`);

  let totalUpdated = 0;
  let totalChecked = 0;

  for (const store of walmartStores) {
    // Count orders with 'processing' status
    const countResult = await queryOne<{ count: string }>(
      `SELECT COUNT(*) as count
       FROM orders
       WHERE store_id = $1 AND status = 'processing'`,
      [store.id]
    );

    const count = parseInt(countResult?.count || '0');
    totalChecked += count;

    if (count === 0) {
      console.log(`  ${store.name} (${store.code}): No orders to update`);
      continue;
    }

    console.log(`  ${store.name} (${store.code}): Found ${count} orders with 'processing' status`);

    if (count === 0) {
      continue;
    }

    // Update orders from 'processing' to 'paid'
    // Exclude orders that are refunded or cancelled (they should stay as is)
    const updateResult = await query<{ id: number }>(
      `UPDATE orders
       SET status = 'paid',
           updated_at = NOW(),
           updated_row_at = NOW()
       WHERE store_id = $1 
         AND status = 'processing'
         AND status NOT IN ('refunded', 'cancelled', 'canceled')
       RETURNING id`,
      [store.id]
    );

    const updated = updateResult.length;
    totalUpdated += updated;

    console.log(`    ✅ Updated ${updated} orders to 'paid' status\n`);

    log.info('Updated Walmart orders', {
      store: store.code,
      updated,
    });
  }

  console.log('\n✅ Backfill Complete!');
  console.log(`   Total orders checked: ${totalChecked}`);
  console.log(`   Total orders updated: ${totalUpdated}`);

  log.info('Walmart status backfill completed', {
    totalChecked,
    totalUpdated,
  });
}

backfillWalmartStatus()
  .then(() => {
    console.log('\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Backfill failed:', error instanceof Error ? error.message : 'Unknown error');
    log.error('Walmart status backfill failed', error as Error);
    process.exit(1);
  });

