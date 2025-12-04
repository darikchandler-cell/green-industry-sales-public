/**
 * Check Order 40721 - Debug duplicate order numbers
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

  console.log('\n=== Checking Order 40721 ===\n');

  // Find all orders with order_number = 40721
  const orders = await query<{
    id: number;
    store_id: number;
    store_code: string;
    platform: string;
    order_number: string | null;
    external_order_id: string;
    customer_name: string | null;
    placed_at: Date;
    status: string;
    total_gross: number | null;
  }>(
    `SELECT 
      o.id,
      o.store_id,
      s.code as store_code,
      s.platform,
      o.order_number,
      o.external_order_id,
      o.customer_name,
      o.placed_at,
      o.status,
      o.total_gross
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE o.order_number = '40721'
    ORDER BY o.id`
  );

  console.log(`Found ${orders.length} orders with order_number = '40721'\n`);

  if (orders.length > 0) {
    console.log('Orders:');
    orders.forEach((order, index) => {
      console.log(`\n${index + 1}. Order ID: ${order.id}`);
      console.log(`   Store: ${order.store_code} (${order.platform}) - Store ID: ${order.store_id}`);
      console.log(`   Order Number: ${order.order_number}`);
      console.log(`   External Order ID: ${order.external_order_id}`);
      console.log(`   Customer: ${order.customer_name || 'N/A'}`);
      console.log(`   Date: ${order.placed_at}`);
      console.log(`   Status: ${order.status}`);
      console.log(`   Total: $${order.total_gross || '0.00'}`);
    });

    // Check if they're from the same store
    const storeIds = new Set(orders.map(o => o.store_id));
    if (storeIds.size === 1) {
      console.log(`\n⚠️  WARNING: All ${orders.length} orders are from the same store (Store ID: ${Array.from(storeIds)[0]})`);
      console.log('   This violates the unique constraint requirement!');
    } else {
      console.log(`\n✅ Orders are from different stores: ${Array.from(storeIds).join(', ')}`);
      console.log('   This is valid - order numbers can be the same across different stores.');
    }
  } else {
    console.log('No orders found with order_number = 40721');
  }

  // Also check for any duplicate order numbers within the same store
  console.log('\n=== Checking for Duplicate Order Numbers Per Store ===\n');
  const duplicates = await query<{
    store_id: number;
    store_code: string;
    order_number: string;
    count: string;
  }>(
    `SELECT 
      o.store_id,
      s.code as store_code,
      o.order_number,
      COUNT(*) as count
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE o.order_number IS NOT NULL
      AND o.order_number != ''
    GROUP BY o.store_id, s.code, o.order_number
    HAVING COUNT(*) > 1
    ORDER BY COUNT(*) DESC, o.store_id, o.order_number
    LIMIT 10`
  );

  if (duplicates.length > 0) {
    console.log(`Found ${duplicates.length} duplicate order number groups:\n`);
    duplicates.forEach((dup, index) => {
      console.log(`${index + 1}. Store: ${dup.store_code} (ID: ${dup.store_id})`);
      console.log(`   Order Number: ${dup.order_number}`);
      console.log(`   Count: ${dup.count} orders\n`);
    });
  } else {
    console.log('✅ No duplicate order numbers found within the same store');
  }

  process.exit(0);
}

main();

