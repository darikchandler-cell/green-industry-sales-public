/**
 * Test Amazon SP-API Connection
 * 
 * Tests the full integration with actual credentials from database
 */

import { neon } from '@neondatabase/serverless';
import { decryptCredentials } from './src/utils/encryption.js';
import { fetchOrders } from './src/sources/amazon.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { initDatabase } from './src/db.js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env' });

const databaseUrl = process.env.NEON_DATABASE_URL;
const encryptionKey = process.env.CREDENTIALS_ENCRYPTION_KEY;

if (!databaseUrl) {
  console.error('❌ NEON_DATABASE_URL environment variable is required');
  process.exit(1);
}

if (!encryptionKey) {
  console.error('❌ CREDENTIALS_ENCRYPTION_KEY environment variable is required');
  process.exit(1);
}

async function testConnection() {
  console.log('🚀 Testing Amazon SP-API Connection\n');
  console.log('='.repeat(60));
  
  try {
    // Initialize database
    initDatabase(databaseUrl);
    
    // Load credentials from database
    console.log('📦 Loading credentials from database...');
    const dbCredentials = await loadCredentialsFromDB();
    
    if (dbCredentials.amazonStores.length === 0) {
      console.log('❌ No Amazon stores found in credentials');
      return;
    }
    
    const store = dbCredentials.amazonStores[0];
    console.log(`✅ Found Amazon store: ${store.name} (${store.code})`);
    console.log(`   Region: ${store.region}`);
    console.log(`   Marketplace IDs: ${store.marketplaceIds.join(', ')}`);
    
    // Check if AWS credentials are loaded
    const envPrefix = store.credentialsEnvPrefix;
    const hasAwsAccessKey = !!process.env[`${envPrefix}_AWS_ACCESS_KEY_ID`];
    const hasAwsSecretKey = !!process.env[`${envPrefix}_AWS_SECRET_ACCESS_KEY`];
    const hasRoleArn = !!process.env[`${envPrefix}_IAM_ROLE_ARN`];
    
    console.log('\n🔑 Credentials Status:');
    console.log(`   LWA Client ID: ${process.env[`${envPrefix}_CLIENT_ID`] ? '✅' : '❌'}`);
    console.log(`   LWA Client Secret: ${process.env[`${envPrefix}_CLIENT_SECRET`] ? '✅' : '❌'}`);
    console.log(`   Refresh Token: ${process.env[`${envPrefix}_REFRESH_TOKEN`] ? '✅' : '❌'}`);
    console.log(`   AWS Access Key ID: ${hasAwsAccessKey ? '✅' : '❌'}`);
    console.log(`   AWS Secret Access Key: ${hasAwsSecretKey ? '✅' : '❌'}`);
    console.log(`   IAM Role ARN: ${hasRoleArn ? '✅' : '❌'}`);
    
    if (!hasAwsAccessKey || !hasAwsSecretKey) {
      console.log('\n⚠️  AWS credentials missing - requests may fail');
    }
    
    // Test fetching orders (last 7 days)
    console.log('\n📡 Testing order fetch...');
    const since = new Date();
    since.setDate(since.getDate() - 7);
    
    console.log(`   Fetching orders since: ${since.toISOString()}`);
    
    const ordersData = await fetchOrders(store, since, undefined);
    
    console.log(`\n✅ SUCCESS! Fetched ${ordersData.length} order(s)\n`);
    
    if (ordersData.length > 0) {
      console.log('📦 Order Details:');
      for (const { order, items } of ordersData.slice(0, 5)) {
        console.log(`\n   Order: ${order.externalOrderId}`);
        console.log(`   Date: ${order.placedAt.toISOString()}`);
        console.log(`   Status: ${order.status}`);
        console.log(`   Total: ${order.totalGross ? `$${order.totalGross.toFixed(2)}` : 'N/A'}`);
        console.log(`   Items: ${items.length}`);
        if (items.length > 0) {
          console.log(`   First Item: ${items[0].title || items[0].rawSku} (Qty: ${items[0].quantity})`);
        }
      }
      if (ordersData.length > 5) {
        console.log(`\n   ... and ${ordersData.length - 5} more orders`);
      }
    } else {
      console.log('   No orders found in the last 7 days');
      console.log('   This is normal if there are no recent orders');
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ Connection test completed successfully!');
    console.log('='.repeat(60));
    console.log('\n💡 Next step: Run full sync to save orders to database');
    console.log('   npm run sync:orders');
    
  } catch (error) {
    console.error('\n❌ Connection test failed:', error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.stack) {
      console.error('\nStack trace:');
      console.error(error.stack);
    }
    process.exit(1);
  }
}

testConnection()
  .then(() => {
    console.log('\n✅ Test completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });


