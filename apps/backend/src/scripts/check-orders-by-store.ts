/**
 * Check orders by store that need Shippo sync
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

  console.log('Checking orders by store that need Shippo sync...\n');

  // Get orders grouped by store
  const ordersByStore = await query<{
    store_id: number;
    store_name: string;
    order_count: string;
    has_shippo_assoc: boolean;
  }>(
    `SELECT 
      o.store_id,
      s.name as store_name,
      COUNT(*) as order_count,
      EXISTS(
        SELECT 1 FROM shippo_store_associations ssa 
        WHERE ssa.store_id = o.store_id
      ) as has_shippo_assoc
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE o.shipping_cost_actual IS NULL
      AND o.total_shipping IS NOT NULL
      AND o.total_shipping > 0
    GROUP BY o.store_id, s.name
    ORDER BY o.store_id`
  );

  console.log('Orders needing Shippo sync by store:\n');
  for (const row of ordersByStore) {
    const status = row.has_shippo_assoc ? '✅' : '❌';
    console.log(`${status} Store ${row.store_id} (${row.store_name}): ${row.order_count} orders`);
    if (!row.has_shippo_assoc) {
      console.log(`   ⚠️  No Shippo association - orders will be skipped`);
    }
  }

  const totalOrders = ordersByStore.reduce((sum, row) => sum + parseInt(row.order_count), 0);
  const ordersWithAssoc = ordersByStore
    .filter(row => row.has_shippo_assoc)
    .reduce((sum, row) => sum + parseInt(row.order_count), 0);

  console.log(`\nSummary:`);
  console.log(`  Total orders needing sync: ${totalOrders}`);
  console.log(`  Orders from stores with Shippo associations: ${ordersWithAssoc}`);
  console.log(`  Orders from stores without associations: ${totalOrders - ordersWithAssoc}`);
}

main().catch(console.error);

