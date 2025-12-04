/**
 * Check orders from store 2 (Big Irrigation) that need Shippo sync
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

async function main() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  console.log('Checking orders from Store 2 (Big Irrigation)...\n');

  // Check orders that need sync
  const ordersNeedingSync = await query<{
    id: number;
    external_order_id: string;
    order_number: string | null;
    total_shipping: number | null;
    shipping_cost_actual: number | null;
  }>(
    `SELECT 
      id, external_order_id, order_number, total_shipping, shipping_cost_actual
    FROM orders
    WHERE store_id = 2
      AND shipping_cost_actual IS NULL
      AND total_shipping IS NOT NULL
      AND total_shipping > 0
    ORDER BY placed_at DESC
    LIMIT 10`
  );

  console.log(`Found ${ordersNeedingSync.length} orders from Store 2 needing sync (showing first 10):\n`);
  for (const order of ordersNeedingSync) {
    console.log(`  Order ${order.id}: ${order.external_order_id} (${order.order_number || 'no number'})`);
    console.log(`    Customer paid shipping: $${order.total_shipping}`);
    console.log(`    Shippo cost: ${order.shipping_cost_actual === null ? 'NULL (needs sync)' : order.shipping_cost_actual}`);
    console.log('');
  }

  // Check total count
  const totalCount = await query<{ count: string }>(
    `SELECT COUNT(*) as count
    FROM orders
    WHERE store_id = 2
      AND shipping_cost_actual IS NULL
      AND total_shipping IS NOT NULL
      AND total_shipping > 0`
  );

  console.log(`Total orders from Store 2 needing sync: ${totalCount[0]?.count || 0}`);
}

main().catch(console.error);

