/**
 * Check Shopify data in database
 */
import { config } from 'dotenv';
config({ path: '.env' });

import { initDatabase, query } from './src/db.js';
import { loadConfig } from './src/config.js';

async function check() {
  const appConfig = loadConfig();
  initDatabase(appConfig.databaseUrl);
  
  // Check orders
  const orders = await query<{
    id: number;
    external_order_id: string;
    order_number: string;
    status: string;
    placed_at: Date;
    total_gross: number;
  }>(`
    SELECT id, external_order_id, order_number, status, placed_at, total_gross 
    FROM orders 
    WHERE store_id = (SELECT id FROM stores WHERE platform = 'shopify' AND code = 'lighting-disty') 
    ORDER BY placed_at DESC
  `);
  
  console.log('\n📊 Shopify Orders in DB:');
  orders.forEach(order => {
    console.log(`  - ${order.order_number} (${order.external_order_id}): ${order.status} - $${order.total_gross?.toFixed(2) || '0.00'}`);
    console.log(`    Date: ${new Date(order.placed_at).toLocaleString()}`);
  });
  console.log(`  Total: ${orders.length} orders`);
  
  // Check checkpoint
  const checkpoint = await query<{
    id: number;
    store_id: number;
    last_synced_at: Date;
    name: string;
  }>(`
    SELECT sc.*, s.name 
    FROM sync_checkpoint sc 
    JOIN stores s ON s.id = sc.store_id 
    WHERE s.platform = 'shopify'
  `);
  
  console.log('\n📊 Sync Checkpoints:');
  checkpoint.forEach(cp => {
    console.log(`  - ${cp.name}: Last synced ${new Date(cp.last_synced_at).toLocaleString()}`);
  });
  
  process.exit(0);
}

check();

