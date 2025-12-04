/**
 * Test Amazon Order Sync
 * 
 * This script tests the Amazon order sync to verify:
 * 1. Credentials are loaded correctly from database
 * 2. Amazon SP-API endpoint is correct
 * 3. Orders can be fetched successfully
 * 4. Orders are saved to database
 */

import { initDatabase } from './db.js';
import { loadCredentialsFromDB } from './utils/loadCredentialsFromDB.js';
import { loadConfig } from './config.js';
import { syncAllStores } from './sync/syncOrders.js';
import { logger } from './utils/logger.js';
import { query } from './db.js';

async function testAmazonSync() {
  const log = logger.child({ operation: 'test_amazon_sync' });
  
  try {
    log.info('Starting Amazon sync test');
    
    // Load config
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Check for Amazon stores in database
    const amazonStores = await query<{
      id: number;
      code: string;
      name: string;
      platform: string;
      is_active: boolean;
    }>(
      `SELECT id, code, name, platform, is_active
       FROM stores
       WHERE platform = 'amazon'
       ORDER BY name`
    );
    
    console.log(`\n📦 Found ${amazonStores.length} Amazon store(s) in database:\n`);
    for (const store of amazonStores) {
      console.log(`  - ${store.name} (${store.code}) - ${store.is_active ? 'Active' : 'Inactive'}`);
    }
    
    // Load credentials from database
    log.info('Loading credentials from database...');
    const dbCredentials = await loadCredentialsFromDB();
    
    console.log(`\n🔑 Loaded ${dbCredentials.amazonStores.length} Amazon store(s) from credentials:\n`);
    for (const store of dbCredentials.amazonStores) {
      console.log(`  - ${store.name} (${store.code})`);
      console.log(`    Region: ${store.region}`);
      console.log(`    Marketplace IDs: ${store.marketplaceIds.join(', ')}`);
      console.log(`    Env Prefix: ${store.credentialsEnvPrefix}`);
      
      // Check if credentials are set in env
      const clientId = process.env[`${store.credentialsEnvPrefix}_CLIENT_ID`];
      const clientSecret = process.env[`${store.credentialsEnvPrefix}_CLIENT_SECRET`];
      const refreshToken = process.env[`${store.credentialsEnvPrefix}_REFRESH_TOKEN`];
      
      console.log(`    Credentials Status:`);
      console.log(`      CLIENT_ID: ${clientId ? '✅ Set' : '❌ Missing'}`);
      console.log(`      CLIENT_SECRET: ${clientSecret ? '✅ Set' : '❌ Missing'}`);
      console.log(`      REFRESH_TOKEN: ${refreshToken ? '✅ Set' : '❌ Missing'}`);
    }
    
    if (dbCredentials.amazonStores.length === 0) {
      console.log('\n⚠️  No Amazon stores found in credentials. Please add Amazon credentials to the database.');
      return;
    }
    
    // Check current order count
    const currentOrders = await query<{
      count: string;
      latest_order: Date | null;
    }>(
      `SELECT 
        COUNT(DISTINCT o.id) as count,
        MAX(o.placed_at) as latest_order
       FROM orders o
       JOIN stores s ON s.id = o.store_id
       WHERE s.platform = 'amazon'`
    );
    
    const orderCount = parseInt(currentOrders[0]?.count || '0');
    const latestOrder = currentOrders[0]?.latest_order;
    
    console.log(`\n📊 Current Amazon Orders in Database:\n`);
    console.log(`  Total Orders: ${orderCount}`);
    if (latestOrder) {
      console.log(`  Latest Order: ${new Date(latestOrder).toLocaleString()}`);
    } else {
      console.log(`  Latest Order: None`);
    }
    
    // Check sync checkpoints
    const checkpoints = await query<{
      store_id: number;
      store_name: string;
      last_synced_at: Date | null;
    }>(
      `SELECT 
        sc.store_id,
        s.name as store_name,
        sc.last_synced_at
       FROM sync_checkpoint sc
       JOIN stores s ON s.id = sc.store_id
       WHERE s.platform = 'amazon'`
    );
    
    if (checkpoints.length > 0) {
      console.log(`\n🔄 Sync Checkpoints:\n`);
      for (const cp of checkpoints) {
        if (cp.last_synced_at) {
          console.log(`  - ${cp.store_name}: Last synced ${new Date(cp.last_synced_at).toLocaleString()}`);
        } else {
          console.log(`  - ${cp.store_name}: Never synced`);
        }
      }
    }
    
    // Run sync for Amazon stores only
    console.log(`\n🔄 Running Amazon sync...\n`);
    const summaries = await syncAllStores(config, true);
    
    const amazonSummaries = summaries.filter(s => s.platform === 'amazon');
    
    console.log(`\n=== Amazon Sync Results ===\n`);
    
    if (amazonSummaries.length === 0) {
      console.log('⚠️  No Amazon stores were synced. Check credentials configuration.');
      return;
    }
    
    for (const summary of amazonSummaries) {
      console.log(`Store: ${summary.storeName} (${summary.storeCode})`);
      console.log(`  Orders Processed: ${summary.ordersProcessed}`);
      console.log(`  Items Processed: ${summary.itemsProcessed}`);
      console.log(`  Success: ${summary.success ? '✅' : '❌'}`);
      
      if (summary.errors.length > 0) {
        console.log(`  Errors (${summary.errors.length}):`);
        for (const error of summary.errors.slice(0, 5)) {
          console.log(`    - ${error}`);
        }
        if (summary.errors.length > 5) {
          console.log(`    ... and ${summary.errors.length - 5} more errors`);
        }
      }
      console.log('');
    }
    
    // Check new order count
    const newOrders = await query<{
      count: string;
      latest_order: Date | null;
    }>(
      `SELECT 
        COUNT(DISTINCT o.id) as count,
        MAX(o.placed_at) as latest_order
       FROM orders o
       JOIN stores s ON s.id = o.store_id
       WHERE s.platform = 'amazon'`
    );
    
    const newOrderCount = parseInt(newOrders[0]?.count || '0');
    const newLatestOrder = newOrders[0]?.latest_order;
    
    console.log(`\n📊 Updated Amazon Orders in Database:\n`);
    console.log(`  Total Orders: ${newOrderCount} ${newOrderCount > orderCount ? `(+${newOrderCount - orderCount} new)` : ''}`);
    if (newLatestOrder) {
      console.log(`  Latest Order: ${new Date(newLatestOrder).toLocaleString()}`);
    }
    
    // Show recent orders
    if (newOrderCount > 0) {
      const recentOrders = await query<{
        id: number;
        external_order_id: string;
        order_number: string;
        placed_at: Date;
        total_gross: number | null;
        status: string;
        store_name: string;
      }>(
        `SELECT 
          o.id,
          o.external_order_id,
          o.order_number,
          o.placed_at,
          o.total_gross,
          o.status,
          s.name as store_name
         FROM orders o
         JOIN stores s ON s.id = o.store_id
         WHERE s.platform = 'amazon'
         ORDER BY o.placed_at DESC
         LIMIT 10`
      );
      
      console.log(`\n🛒 Recent Amazon Orders (last 10):\n`);
      for (const order of recentOrders) {
        const date = new Date(order.placed_at).toLocaleString();
        const amount = order.total_gross ? `$${order.total_gross.toFixed(2)}` : '—';
        console.log(`  - ${order.order_number || order.external_order_id} | ${date} | ${amount} | ${order.status} | ${order.store_name}`);
      }
    }
    
    log.info('Amazon sync test completed');
    
  } catch (error) {
    log.error('Amazon sync test failed', error as Error);
    console.error('\n❌ Error:', error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.stack) {
      console.error('\nStack trace:');
      console.error(error.stack);
    }
    process.exit(1);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('test-amazon-sync.ts')) {
  testAmazonSync()
    .then(() => {
      console.log('\n✅ Test completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Test failed:', error);
      process.exit(1);
    });
}


