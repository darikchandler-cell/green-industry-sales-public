/**
 * Test Shopify Integration
 * 
 * Tests:
 * 1. Credentials loading from database
 * 2. API connection test
 * 3. Fetch recent orders
 */

import { config } from 'dotenv';

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from './src/db.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { loadConfig } from './src/config.js';
import { fetchOrders } from './src/sources/shopify.js';
import { testShopifyConnection } from './src/utils/connectionTest.js';

async function testShopify() {
  console.log('🔍 Testing Shopify Integration\n');
  console.log('='.repeat(50));

  try {
    // Step 1: Load configuration and initialize DB
    console.log('\n📋 Step 1: Loading configuration...');
    const appConfig = loadConfig();
    initDatabase(appConfig.databaseUrl);
    console.log('✅ Database initialized');

    // Step 2: Check for Shopify credentials in database
    console.log('\n📋 Step 2: Checking Shopify credentials in database...');
    const credentials = await query<{
      id: number;
      name: string;
      code: string;
      is_active: boolean;
      metadata: Record<string, unknown>;
      updated_at: Date;
    }>(`
      SELECT id, name, code, is_active, metadata, updated_at
      FROM credentials
      WHERE provider_type = 'shopify'
      ORDER BY name
    `);

    if (credentials.length === 0) {
      console.log('⚠️  No Shopify credentials found in database');
      console.log('   Please add Shopify credentials via the dashboard at /dashboard/credentials');
      process.exit(1);
    }

    console.log(`✅ Found ${credentials.length} Shopify credential(s):`);
    credentials.forEach(cred => {
      console.log(`   - ${cred.name} (${cred.code})`);
      console.log(`     Active: ${cred.is_active}`);
      console.log(`     Shop: ${cred.metadata?.shop || cred.metadata?.baseUrl || 'Not set'}`);
      console.log(`     Last Updated: ${cred.updated_at ? new Date(cred.updated_at).toLocaleString() : 'N/A'}`);
    });

    // Step 3: Load and decrypt credentials
    console.log('\n📋 Step 3: Loading and decrypting credentials...');
    const loadedCreds = await loadCredentialsFromDB();
    
    if (loadedCreds.shopifyStores.length === 0) {
      console.log('⚠️  No Shopify stores loaded (credentials may be incomplete or decryption failed)');
      process.exit(1);
    }

    console.log(`✅ Loaded ${loadedCreds.shopifyStores.length} Shopify store(s):`);
    loadedCreds.shopifyStores.forEach(store => {
      console.log(`   - ${store.name} (${store.code})`);
      console.log(`     Shop Domain: ${store.shop}`);
      console.log(`     Access Token: ${store.accessToken ? '***' + store.accessToken.slice(-4) : 'Not set'}`);
    });

    // Step 4: Test connection for each store
    console.log('\n📋 Step 4: Testing API connections...');
    for (const store of loadedCreds.shopifyStores) {
      console.log(`\n   Testing ${store.name}...`);
      try {
        const result = await testShopifyConnection(store.shop, store.accessToken);
        if (result.connected) {
          console.log(`   ✅ Connection successful!`);
        } else {
          console.log(`   ❌ Connection failed: ${result.error}`);
        }
      } catch (error) {
        console.log(`   ❌ Connection error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    // Step 5: Try to fetch recent orders
    console.log('\n📋 Step 5: Fetching recent orders...');
    for (const store of loadedCreds.shopifyStores) {
      console.log(`\n   Fetching orders from ${store.name}...`);
      try {
        // Fetch orders from last 7 days
        const since = new Date();
        since.setDate(since.getDate() - 7);
        
        const orders = await fetchOrders(store, since, undefined);
        console.log(`   ✅ Fetched ${orders.length} orders from the last 7 days`);
        
        if (orders.length > 0) {
          console.log('\n   📊 Sample orders:');
          orders.slice(0, 3).forEach(({ order }) => {
            console.log(`      - Order ${order.orderNumber}: ${order.status} - $${order.totalGross?.toFixed(2) || '0.00'}`);
            console.log(`        Customer: ${order.customerName || 'N/A'}`);
            console.log(`        Date: ${order.placedAt.toLocaleString()}`);
          });
          if (orders.length > 3) {
            console.log(`      ... and ${orders.length - 3} more orders`);
          }
        }
      } catch (error) {
        console.log(`   ❌ Failed to fetch orders: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    // Step 6: Check sync status
    console.log('\n📋 Step 6: Checking sync status...');
    const syncStatus = await query<{
      store_name: string;
      platform: string;
      last_synced_at: Date | null;
      order_count: number;
    }>(`
      SELECT 
        s.name as store_name,
        s.platform,
        sc.last_synced_at,
        COUNT(o.id) as order_count
      FROM stores s
      LEFT JOIN sync_checkpoint sc ON sc.store_id = s.id
      LEFT JOIN orders o ON o.store_id = s.id
      WHERE s.platform = 'shopify'
      GROUP BY s.id, s.name, s.platform, sc.last_synced_at
      ORDER BY s.name
    `);

    if (syncStatus.length === 0) {
      console.log('   ⚠️  No Shopify stores in stores table - sync may not have run yet');
    } else {
      console.log('   📊 Sync Status:');
      syncStatus.forEach(status => {
        console.log(`   - ${status.store_name}:`);
        console.log(`     Orders in DB: ${status.order_count}`);
        console.log(`     Last Synced: ${status.last_synced_at ? new Date(status.last_synced_at).toLocaleString() : 'Never'}`);
      });
    }

    console.log('\n' + '='.repeat(50));
    console.log('🎉 Shopify integration test complete!');
    console.log('='.repeat(50) + '\n');

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Test failed:', error);
    process.exit(1);
  }
}

testShopify();

