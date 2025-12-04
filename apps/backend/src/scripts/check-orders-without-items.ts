/**
 * Check Orders Without Items
 */

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';

async function main() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  const orders = await query<{
    id: number;
    order_number: string | null;
    external_order_id: string;
    placed_at: Date;
    status: string;
    store_name: string | null;
  }>(
    `SELECT 
      o.id, 
      o.order_number, 
      o.external_order_id, 
      o.placed_at, 
      o.status,
      s.name as store_name
    FROM orders o
    LEFT JOIN stores s ON s.id = o.store_id
    WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id)
    ORDER BY o.placed_at DESC
    LIMIT 20`
  );

  console.log(`\nFound ${orders.length} orders without items:\n`);
  orders.forEach(o => {
    console.log(`  Order #${o.order_number || o.external_order_id} (${o.store_name || 'Unknown'})`);
    console.log(`    Date: ${o.placed_at.toISOString().split('T')[0]}`);
    console.log(`    Status: ${o.status}`);
    console.log(`    ID: ${o.id}\n`);
  });
}

main().catch(console.error);

