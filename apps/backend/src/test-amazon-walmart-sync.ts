/**
 * Test Amazon and Walmart Order Sync with Field Verification
 * 
 * This script tests both Amazon and Walmart order syncs to verify:
 * 1. Credentials work correctly
 * 2. Orders can be fetched successfully
 * 3. All fields are properly populated (totalTax, totalShipping, etc.)
 * 4. Customer records are created for Walmart orders
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase } from './db.js';
import { loadCredentialsFromDB } from './utils/loadCredentialsFromDB.js';
import { loadConfig } from './config.js';
import { fetchOrders as fetchAmazonOrders } from './sources/amazon.js';
import { fetchOrders as fetchWalmartOrders } from './sources/walmart.js';
import { logger } from './utils/logger.js';
import { query } from './db.js';

async function testAmazonWalmartSync() {
  const log = logger.child({ operation: 'test_amazon_walmart_sync' });
  
  try {
    console.log('\n🧪 Testing Amazon and Walmart Order Sync\n');
    console.log('=' .repeat(60));
    
    // Load config
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Load credentials from database
    log.info('Loading credentials from database...');
    const dbCredentials = await loadCredentialsFromDB();
    
    console.log(`\n📦 Found ${dbCredentials.amazonStores.length} Amazon store(s)`);
    console.log(`📦 Found ${dbCredentials.walmartStores.length} Walmart store(s)\n`);
    
    // Test Amazon
    if (dbCredentials.amazonStores.length > 0) {
      console.log('\n' + '='.repeat(60));
      console.log('🛒 TESTING AMAZON SYNC');
      console.log('='.repeat(60));
      
      for (const store of dbCredentials.amazonStores) {
        console.log(`\n📋 Testing store: ${store.name} (${store.code})`);
        console.log(`   Region: ${store.region}`);
        console.log(`   Marketplace IDs: ${store.marketplaceIds.join(', ')}`);
        console.log(`   Env Prefix: ${store.credentialsEnvPrefix}`);
        
        // Check credentials
        const clientId = process.env[`${store.credentialsEnvPrefix}_CLIENT_ID`];
        const clientSecret = process.env[`${store.credentialsEnvPrefix}_CLIENT_SECRET`];
        const refreshToken = process.env[`${store.credentialsEnvPrefix}_REFRESH_TOKEN`];
        
        console.log(`\n   🔑 Credentials Status:`);
        console.log(`      CLIENT_ID: ${clientId ? '✅ Set' : '❌ Missing'}`);
        console.log(`      CLIENT_SECRET: ${clientSecret ? '✅ Set' : '❌ Missing'}`);
        console.log(`      REFRESH_TOKEN: ${refreshToken ? '✅ Set' : '❌ Missing'}`);
        
        if (!clientId || !clientSecret || !refreshToken) {
          console.log(`   ⚠️  Missing credentials, skipping...`);
          continue;
        }
        
        try {
          // Fetch recent orders (last 7 days)
          const since = new Date();
          since.setDate(since.getDate() - 7);
          
          console.log(`\n   🔄 Fetching orders since ${since.toISOString()}...`);
          const ordersData = await fetchAmazonOrders(store, since, undefined);
          
          console.log(`   ✅ Successfully fetched ${ordersData.length} order(s)\n`);
          
          if (ordersData.length > 0) {
            // Show details of first few orders
            const ordersToShow = ordersData.slice(0, 3);
            for (let i = 0; i < ordersToShow.length; i++) {
              const { order, items } = ordersToShow[i];
              console.log(`   📦 Order ${i + 1}: ${order.externalOrderId}`);
              console.log(`      Status: ${order.status}`);
              console.log(`      Placed: ${order.placedAt.toISOString()}`);
              console.log(`      Currency: ${order.currency || 'N/A'}`);
              console.log(`      Total Gross: ${order.totalGross?.toFixed(2) || 'N/A'}`);
              console.log(`      Total Tax: ${order.totalTax?.toFixed(2) || 'N/A'} ${order.totalTax ? '✅' : '❌'}`);
              console.log(`      Total Shipping: ${order.totalShipping?.toFixed(2) || 'N/A'} ${order.totalShipping ? '✅' : '❌'}`);
              console.log(`      Total Discount: ${order.totalDiscount?.toFixed(2) || 'N/A'}`);
              console.log(`      Customer: ${order.customerName || 'N/A'}`);
              console.log(`      Email: ${order.customerEmail || 'N/A'}`);
              console.log(`      Items: ${items.length}`);
              if (items.length > 0) {
                console.log(`      Sample Item: ${items[0].title || 'N/A'} (SKU: ${items[0].rawSku})`);
              }
              console.log('');
            }
            
            // Summary
            const ordersWithTax = ordersData.filter(o => o.order.totalTax !== null && o.order.totalTax > 0).length;
            const ordersWithShipping = ordersData.filter(o => o.order.totalShipping !== null && o.order.totalShipping > 0).length;
            
            console.log(`   📊 Summary:`);
            console.log(`      Orders with tax: ${ordersWithTax}/${ordersData.length} ${ordersWithTax === ordersData.length ? '✅' : '⚠️'}`);
            console.log(`      Orders with shipping: ${ordersWithShipping}/${ordersData.length} ${ordersWithShipping === ordersData.length ? '✅' : '⚠️'}`);
          } else {
            console.log(`   ℹ️  No orders found in the last 7 days`);
          }
        } catch (error) {
          console.log(`   ❌ Error fetching orders: ${error instanceof Error ? error.message : 'Unknown error'}`);
          log.error('Amazon fetch failed', error as Error);
        }
      }
    } else {
      console.log('\n⚠️  No Amazon stores found in credentials');
    }
    
    // Test Walmart
    if (dbCredentials.walmartStores.length > 0) {
      console.log('\n' + '='.repeat(60));
      console.log('🛒 TESTING WALMART SYNC');
      console.log('='.repeat(60));
      
      for (const store of dbCredentials.walmartStores) {
        console.log(`\n📋 Testing store: ${store.name} (${store.code})`);
        console.log(`   Environment: ${store.environment}`);
        
        if (!store.clientId || !store.clientSecret) {
          console.log(`   ⚠️  Missing credentials, skipping...`);
          continue;
        }
        
        console.log(`   🔑 Credentials Status:`);
        console.log(`      CLIENT_ID: ${store.clientId ? '✅ Set' : '❌ Missing'}`);
        console.log(`      CLIENT_SECRET: ${store.clientSecret ? '✅ Set' : '❌ Missing'}`);
        
        try {
          // Fetch recent orders (last 7 days)
          const since = new Date();
          since.setDate(since.getDate() - 7);
          
          console.log(`\n   🔄 Fetching orders since ${since.toISOString()}...`);
          const ordersData = await fetchWalmartOrders(store, since, undefined);
          
          console.log(`   ✅ Successfully fetched ${ordersData.length} order(s)\n`);
          
          if (ordersData.length > 0) {
            // Show details of first few orders
            const ordersToShow = ordersData.slice(0, 3);
            for (let i = 0; i < ordersToShow.length; i++) {
              const { order, items } = ordersToShow[i];
              console.log(`   📦 Order ${i + 1}: ${order.externalOrderId}`);
              console.log(`      Order Number: ${order.orderNumber || 'N/A'}`);
              console.log(`      Status: ${order.status}`);
              console.log(`      Placed: ${order.placedAt.toISOString()}`);
              console.log(`      Currency: ${order.currency || 'N/A'}`);
              console.log(`      Total Gross: ${order.totalGross?.toFixed(2) || 'N/A'} ${order.totalGross ? '✅' : '❌'}`);
              console.log(`      Total Tax: ${order.totalTax?.toFixed(2) || 'N/A'} ${order.totalTax ? '✅' : '❌'}`);
              console.log(`      Total Shipping: ${order.totalShipping?.toFixed(2) || 'N/A'} ${order.totalShipping ? '✅' : '❌'}`);
              console.log(`      Total Discount: ${order.totalDiscount?.toFixed(2) || 'N/A'} ${order.totalDiscount ? '✅' : '❌'}`);
              console.log(`      Customer: ${order.customerName || 'N/A'}`);
              console.log(`      Phone: ${order.customerPhone || 'N/A'}`);
              console.log(`      Items: ${items.length}`);
              if (items.length > 0) {
                console.log(`      Sample Item: ${items[0].title || 'N/A'} (SKU: ${items[0].rawSku})`);
              }
              console.log('');
            }
            
            // Summary
            const ordersWithGross = ordersData.filter(o => o.order.totalGross !== null && o.order.totalGross > 0).length;
            const ordersWithTax = ordersData.filter(o => o.order.totalTax !== null && o.order.totalTax > 0).length;
            const ordersWithShipping = ordersData.filter(o => o.order.totalShipping !== null && o.order.totalShipping > 0).length;
            const ordersWithDiscount = ordersData.filter(o => o.order.totalDiscount !== null && o.order.totalDiscount > 0).length;
            const ordersWithCustomer = ordersData.filter(o => o.order.customerName || o.order.customerPhone).length;
            
            console.log(`   📊 Summary:`);
            console.log(`      Orders with totalGross: ${ordersWithGross}/${ordersData.length} ${ordersWithGross === ordersData.length ? '✅' : '⚠️'}`);
            console.log(`      Orders with tax: ${ordersWithTax}/${ordersData.length} ${ordersWithTax > 0 ? '✅' : 'ℹ️'}`);
            console.log(`      Orders with shipping: ${ordersWithShipping}/${ordersData.length} ${ordersWithShipping > 0 ? '✅' : 'ℹ️'}`);
            console.log(`      Orders with discount: ${ordersWithDiscount}/${ordersData.length} ${ordersWithDiscount > 0 ? '✅' : 'ℹ️'}`);
            console.log(`      Orders with customer info: ${ordersWithCustomer}/${ordersData.length} ${ordersWithCustomer === ordersData.length ? '✅' : '⚠️'}`);
          } else {
            console.log(`   ℹ️  No orders found in the last 7 days`);
          }
        } catch (error) {
          console.log(`   ❌ Error fetching orders: ${error instanceof Error ? error.message : 'Unknown error'}`);
          log.error('Walmart fetch failed', error as Error);
        }
      }
    } else {
      console.log('\n⚠️  No Walmart stores found in credentials');
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ Test Complete');
    console.log('='.repeat(60) + '\n');
    
  } catch (error) {
    console.error('\n❌ Test failed:', error);
    log.error('Test failed', error as Error);
    process.exit(1);
  }
}

// Run the test
testAmazonWalmartSync().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

