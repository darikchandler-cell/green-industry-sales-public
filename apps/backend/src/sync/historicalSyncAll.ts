/**
 * Historical Sync All Stores
 * 
 * Batch runner that syncs 3 years (or custom period) of historical orders
 * for all active WooCommerce and Shopify stores from the credentials database.
 * 
 * Usage:
 *   npm run sync:historical:all
 *   npm run sync:historical:all -- --years 3
 *   npm run sync:historical:all -- --years 2 --platform woocommerce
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

import { loadConfig } from '../config.js';
import { initDatabase } from '../db.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';
import { syncHistoricalWooStore, syncHistoricalShopifyStore } from './historicalSync.js';
import { logger } from '../utils/logger.js';
import { yearsAgo } from '../utils/dateChunks.js';
import type { StoreWooConfig, StoreShopifyConfig } from '../config.js';

interface StoreSyncResult {
  platform: 'woocommerce' | 'shopify';
  storeCode: string;
  storeName: string;
  totalOrders: number;
  totalItems: number;
  totalErrors: number;
  chunksProcessed: number;
  chunksFailed: number;
  durationSeconds: number;
  success: boolean;
  error?: string;
}

interface BatchSyncResult {
  startTime: Date;
  endTime: Date;
  totalDurationMinutes: number;
  storesProcessed: number;
  storesSucceeded: number;
  storesFailed: number;
  totalOrders: number;
  totalItems: number;
  totalErrors: number;
  results: StoreSyncResult[];
}

async function syncHistoricalAllStores(
  years: number = 3,
  platformFilter?: 'woocommerce' | 'shopify'
): Promise<BatchSyncResult> {
  const log = logger.child({ operation: 'historical_sync_all', years });
  const startTime = new Date();
  const endDate = new Date();
  const startDate = yearsAgo(years);
  
  log.info('Starting batch historical sync', {
    years,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    platformFilter: platformFilter || 'all',
  });
  
  console.log('');
  console.log('==========================================');
  console.log('  Historical Sync - All Stores');
  console.log('==========================================');
  console.log(`  Period: ${years} year(s)`);
  console.log(`  From: ${startDate.toISOString().split('T')[0]}`);
  console.log(`  To: ${endDate.toISOString().split('T')[0]}`);
  console.log(`  Platform: ${platformFilter || 'all (WooCommerce + Shopify)'}`);
  console.log('==========================================');
  console.log('');
  
  // Load configuration
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  // Load credentials from database
  console.log('📋 Loading credentials from database...');
  const credentials = await loadCredentialsFromDB();
  
  const wooStores: StoreWooConfig[] = !platformFilter || platformFilter === 'woocommerce' 
    ? credentials.wooStores 
    : [];
  const shopifyStores: StoreShopifyConfig[] = !platformFilter || platformFilter === 'shopify' 
    ? credentials.shopifyStores 
    : [];
  
  console.log(`   Found ${wooStores.length} WooCommerce store(s)`);
  console.log(`   Found ${shopifyStores.length} Shopify store(s)`);
  console.log('');
  
  const results: StoreSyncResult[] = [];
  let storeIndex = 0;
  const totalStores = wooStores.length + shopifyStores.length;
  
  // Sync WooCommerce stores
  for (const store of wooStores) {
    storeIndex++;
    const storeStartTime = Date.now();
    
    console.log(`[${storeIndex}/${totalStores}] 🛒 Syncing WooCommerce: ${store.name} (${store.code})`);
    log.info('Starting store sync', { platform: 'woocommerce', store: store.code });
    
    try {
      const result = await syncHistoricalWooStore(store, startDate, endDate, config);
      
      const durationSeconds = (Date.now() - storeStartTime) / 1000;
      
      results.push({
        platform: 'woocommerce',
        storeCode: store.code,
        storeName: store.name,
        totalOrders: result.totalOrders,
        totalItems: result.totalItems,
        totalErrors: result.totalErrors,
        chunksProcessed: result.chunksProcessed,
        chunksFailed: result.chunksFailed,
        durationSeconds,
        success: result.chunksFailed === 0 && result.totalErrors === 0,
      });
      
      console.log(`   ✅ Complete: ${result.totalOrders} orders, ${result.totalItems} items (${Math.round(durationSeconds)}s)`);
      if (result.totalErrors > 0) {
        console.log(`   ⚠️  ${result.totalErrors} error(s) occurred`);
      }
    } catch (error) {
      const durationSeconds = (Date.now() - storeStartTime) / 1000;
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      
      results.push({
        platform: 'woocommerce',
        storeCode: store.code,
        storeName: store.name,
        totalOrders: 0,
        totalItems: 0,
        totalErrors: 1,
        chunksProcessed: 0,
        chunksFailed: 1,
        durationSeconds,
        success: false,
        error: errorMsg,
      });
      
      console.log(`   ❌ Failed: ${errorMsg}`);
      log.error('Store sync failed', error as Error, { platform: 'woocommerce', store: store.code });
    }
    
    console.log('');
  }
  
  // Sync Shopify stores
  for (const store of shopifyStores) {
    storeIndex++;
    const storeStartTime = Date.now();
    
    console.log(`[${storeIndex}/${totalStores}] 🛍️  Syncing Shopify: ${store.name} (${store.code})`);
    log.info('Starting store sync', { platform: 'shopify', store: store.code });
    
    try {
      const result = await syncHistoricalShopifyStore(store, startDate, endDate, config);
      
      const durationSeconds = (Date.now() - storeStartTime) / 1000;
      
      results.push({
        platform: 'shopify',
        storeCode: store.code,
        storeName: store.name,
        totalOrders: result.totalOrders,
        totalItems: result.totalItems,
        totalErrors: result.totalErrors,
        chunksProcessed: result.chunksProcessed,
        chunksFailed: result.chunksFailed,
        durationSeconds,
        success: result.chunksFailed === 0 && result.totalErrors === 0,
      });
      
      console.log(`   ✅ Complete: ${result.totalOrders} orders, ${result.totalItems} items (${Math.round(durationSeconds)}s)`);
      if (result.totalErrors > 0) {
        console.log(`   ⚠️  ${result.totalErrors} error(s) occurred`);
      }
    } catch (error) {
      const durationSeconds = (Date.now() - storeStartTime) / 1000;
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      
      results.push({
        platform: 'shopify',
        storeCode: store.code,
        storeName: store.name,
        totalOrders: 0,
        totalItems: 0,
        totalErrors: 1,
        chunksProcessed: 0,
        chunksFailed: 1,
        durationSeconds,
        success: false,
        error: errorMsg,
      });
      
      console.log(`   ❌ Failed: ${errorMsg}`);
      log.error('Store sync failed', error as Error, { platform: 'shopify', store: store.code });
    }
    
    console.log('');
  }
  
  const endTime = new Date();
  const totalDurationMinutes = (endTime.getTime() - startTime.getTime()) / 1000 / 60;
  
  // Calculate totals
  const storesSucceeded = results.filter(r => r.success).length;
  const storesFailed = results.filter(r => !r.success).length;
  const totalOrders = results.reduce((sum, r) => sum + r.totalOrders, 0);
  const totalItems = results.reduce((sum, r) => sum + r.totalItems, 0);
  const totalErrors = results.reduce((sum, r) => sum + r.totalErrors, 0);
  
  const batchResult: BatchSyncResult = {
    startTime,
    endTime,
    totalDurationMinutes,
    storesProcessed: results.length,
    storesSucceeded,
    storesFailed,
    totalOrders,
    totalItems,
    totalErrors,
    results,
  };
  
  log.info('Batch historical sync completed', {
    totalDurationMinutes: Math.round(totalDurationMinutes * 10) / 10,
    storesProcessed: results.length,
    storesSucceeded,
    storesFailed,
    totalOrders,
    totalItems,
    totalErrors,
  });
  
  return batchResult;
}

function printSummary(result: BatchSyncResult): void {
  console.log('==========================================');
  console.log('  BATCH SYNC COMPLETE');
  console.log('==========================================');
  console.log('');
  console.log('📊 Summary:');
  console.log(`   Duration: ${Math.round(result.totalDurationMinutes * 10) / 10} minutes`);
  console.log(`   Stores: ${result.storesProcessed} processed (${result.storesSucceeded} succeeded, ${result.storesFailed} failed)`);
  console.log(`   Orders: ${result.totalOrders.toLocaleString()}`);
  console.log(`   Items: ${result.totalItems.toLocaleString()}`);
  if (result.totalErrors > 0) {
    console.log(`   Errors: ${result.totalErrors}`);
  }
  console.log('');
  
  // Print per-store results
  console.log('📦 Store Results:');
  console.log('');
  
  const wooResults = result.results.filter(r => r.platform === 'woocommerce');
  const shopifyResults = result.results.filter(r => r.platform === 'shopify');
  
  if (wooResults.length > 0) {
    console.log('   WooCommerce:');
    for (const r of wooResults) {
      const status = r.success ? '✅' : '❌';
      const duration = Math.round(r.durationSeconds / 60);
      console.log(`   ${status} ${r.storeName}: ${r.totalOrders} orders, ${r.totalItems} items (${duration}m)`);
      if (r.error) {
        console.log(`      Error: ${r.error}`);
      }
    }
    console.log('');
  }
  
  if (shopifyResults.length > 0) {
    console.log('   Shopify:');
    for (const r of shopifyResults) {
      const status = r.success ? '✅' : '❌';
      const duration = Math.round(r.durationSeconds / 60);
      console.log(`   ${status} ${r.storeName}: ${r.totalOrders} orders, ${r.totalItems} items (${duration}m)`);
      if (r.error) {
        console.log(`      Error: ${r.error}`);
      }
    }
    console.log('');
  }
  
  console.log('==========================================');
  
  if (result.storesFailed > 0) {
    console.log('');
    console.log('⚠️  Some stores failed. Check logs for details.');
  }
}

async function main() {
  const args = process.argv.slice(2);
  
  // Parse command line arguments
  let years: number = 3;
  let platformFilter: 'woocommerce' | 'shopify' | undefined = undefined;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--years' && args[i + 1]) {
      years = parseFloat(args[i + 1]);
      i++;
    } else if (args[i] === '--platform' && args[i + 1]) {
      const p = args[i + 1].toLowerCase();
      if (p === 'woocommerce' || p === 'woo') {
        platformFilter = 'woocommerce';
      } else if (p === 'shopify') {
        platformFilter = 'shopify';
      }
      i++;
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log('Usage: npm run sync:historical:all -- [options]');
      console.log('');
      console.log('Options:');
      console.log('  --years <n>      Number of years to sync (default: 3)');
      console.log('  --platform <p>   Platform filter: woocommerce, shopify, or all (default: all)');
      console.log('  --help, -h       Show this help');
      console.log('');
      console.log('Examples:');
      console.log('  npm run sync:historical:all                         # Sync 3 years for all stores');
      console.log('  npm run sync:historical:all -- --years 2            # Sync 2 years for all stores');
      console.log('  npm run sync:historical:all -- --platform woo       # Sync only WooCommerce stores');
      process.exit(0);
    }
  }
  
  try {
    const result = await syncHistoricalAllStores(years, platformFilter);
    printSummary(result);
    
    if (result.storesFailed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (error) {
    console.error('');
    console.error('❌ Batch sync failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

main();

