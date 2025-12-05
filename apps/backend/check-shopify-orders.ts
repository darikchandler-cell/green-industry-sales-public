/**
 * Check Shopify Orders - DB and API
 */
import { config as dotenvConfig } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load web env first for correct encryption key
dotenvConfig({ path: resolve(__dirname, '../web/.env.local') });
dotenvConfig({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { fetchOrders } from './src/sources/shopify.js';

async function check() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) throw new Error('NEON_DATABASE_URL not set');
  initDatabase(databaseUrl);

  console.log('📊 Shopify Orders Summary\n');
  console.log('='.repeat(60));

  // Check DB orders
  const dbOrders = await query<{
    id: number;
    external_order_id: string;
    order_number: string;
    status: string;
    placed_at: Date;
    total_gross: number;
    customer_name: string;
  }>(`
    SELECT o.id, o.external_order_id, o.order_number, o.status, o.placed_at, o.total_gross, o.customer_name
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
    ORDER BY o.placed_at DESC
  `);

  console.log('\n📦 Orders in Database:');
  if (dbOrders.length === 0) {
    console.log('   No Shopify orders in database');
  } else {
    dbOrders.forEach(order => {
      console.log(`   - ${order.order_number || order.external_order_id}: ${order.status}`);
      console.log(`     Date: ${new Date(order.placed_at).toLocaleString()}`);
      console.log(`     Amount: $${parseFloat(String(order.total_gross || 0)).toFixed(2)}`);
      console.log(`     Customer: ${order.customer_name || 'N/A'}`);
    });
    console.log(`\n   Total: ${dbOrders.length} orders`);
  }

  // Fetch ALL orders from Shopify API (no date filter)
  console.log('\n📡 Fetching ALL orders from Shopify API...');
  const creds = await loadCredentialsFromDB();
  
  for (const store of creds.shopifyStores) {
    console.log(`\n   Store: ${store.name} (${store.shop})`);
    try {
      const allOrders = await fetchOrders(store, undefined, undefined);
      console.log(`   Found ${allOrders.length} total orders in Shopify`);
      
      if (allOrders.length > 0) {
        console.log('\n   📋 All Shopify Orders:');
        allOrders.forEach(({ order }) => {
          console.log(`      - ${order.orderNumber || order.externalOrderId}: ${order.status}`);
          console.log(`        Date: ${order.placedAt.toLocaleString()}`);
          console.log(`        Amount: $${order.totalGross?.toFixed(2) || '0.00'}`);
        });
      }
    } catch (error) {
      console.log(`   ❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  console.log('\n' + '='.repeat(60));
  process.exit(0);
}

check();

