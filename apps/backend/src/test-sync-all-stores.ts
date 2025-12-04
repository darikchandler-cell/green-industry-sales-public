/**
 * Test script to verify sync works for all stores
 * This loads credentials from database and attempts to sync each store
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

import { initDatabase } from './db.js';
import { loadCredentialsFromDB } from './utils/loadCredentialsFromDB.js';
import { loadConfig } from './config.js';
import { syncAllStores } from './sync/syncOrders.js';
import { logger } from './utils/logger.js';

async function testSync() {
  const log = logger.child({ operation: 'test_sync_all_stores' });
  
  try {
    log.info('Starting sync test for all stores');
    
    // Load config
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Load credentials from database
    log.info('Loading credentials from database...');
    const dbCredentials = await loadCredentialsFromDB();
    
    log.info('Credentials loaded', {
      woo: dbCredentials.wooStores.length,
      shopify: dbCredentials.shopifyStores.length,
      amazon: dbCredentials.amazonStores.length,
      walmart: dbCredentials.walmartStores.length,
    });
    
    // Run sync with database credentials
    log.info('Starting sync for all stores...');
    const summaries = await syncAllStores(config, true);
    
    // Print results
    console.log('\n=== Sync Results ===\n');
    
    let totalOrders = 0;
    let totalItems = 0;
    let totalErrors = 0;
    
    for (const summary of summaries) {
      const status = summary.success ? '✅' : '❌';
      console.log(`${status} ${summary.platform.toUpperCase()} - ${summary.storeName} (${summary.storeCode})`);
      console.log(`   Orders: ${summary.ordersProcessed}, Items: ${summary.itemsProcessed}`);
      
      if (summary.errors.length > 0) {
        console.log(`   Errors: ${summary.errors.length}`);
        summary.errors.slice(0, 3).forEach(err => console.log(`     - ${err}`));
        if (summary.errors.length > 3) {
          console.log(`     ... and ${summary.errors.length - 3} more`);
        }
      }
      console.log('');
      
      totalOrders += summary.ordersProcessed;
      totalItems += summary.itemsProcessed;
      totalErrors += summary.errors.length;
    }
    
    console.log('=== Summary ===');
    console.log(`Total Orders Processed: ${totalOrders}`);
    console.log(`Total Items Processed: ${totalItems}`);
    console.log(`Total Errors: ${totalErrors}`);
    console.log(`Stores Synced: ${summaries.length}`);
    
    const successCount = summaries.filter(s => s.success).length;
    console.log(`Successful: ${successCount}/${summaries.length}`);
    
    if (totalErrors > 0) {
      console.log('\n⚠️  Some stores had errors. Check logs above for details.');
      process.exit(1);
    } else {
      console.log('\n✅ All stores synced successfully!');
      process.exit(0);
    }
  } catch (error) {
    log.error('Sync test failed', error as Error);
    console.error('\n❌ Sync test failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

testSync();

