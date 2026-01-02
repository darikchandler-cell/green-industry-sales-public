/**
 * Resilient Historical Sync All Stores
 * 
 * Enhanced version that:
 * 1. Skips already-completed stores (checks checkpoints)
 * 2. Can resume from where it left off
 * 3. Retries failed stores automatically
 * 4. Continues even if some stores fail
 * 
 * Usage:
 *   npm run sync:historical:all:resilient
 *   npm run sync:historical:all:resilient -- --years 0.08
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
import { initDatabase, query, getSyncCheckpoint } from '../db.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';
import { syncHistoricalWooStore, syncHistoricalShopifyStore } from './historicalSync.js';
import { logger } from '../utils/logger.js';
import { safeParseFloat } from '../utils/safeNumberParsing.js';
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
  skipped: boolean;
  error?: string;
}

interface BatchSyncResult {
  startTime: Date;
  endTime: Date;
  totalDurationMinutes: number;
  results: StoreSyncResult[];
  storesProcessed: number;
  storesSucceeded: number;
  storesFailed: number;
  storesSkipped: number;
  totalOrders: number;
  totalItems: number;
  totalErrors: number;
}

/**
 * Check if a store needs backfill
 * Returns true if checkpoint is older than threshold (default: 24 hours)
 */
async function needsBackfill(
  storeId: number,
  thresholdHours: number = 24
): Promise<boolean> {
  const checkpoint = await getSyncCheckpoint(storeId);
  if (!checkpoint) {
    return true; // No checkpoint = needs backfill
  }
  
  const hoursAgo = (Date.now() - checkpoint.getTime()) / (1000 * 60 * 60);
  return hoursAgo >= thresholdHours;
}

export async function syncHistoricalAllStores(
  years: number = 3,
  platformFilter?: 'woocommerce' | 'shopify',
  skipCompleted: boolean = true,
  maxRetries: number = 2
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
    skipCompleted,
  });
  
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  // Load credentials from database
  const credentials = await loadCredentialsFromDB(config);
  const wooStores = credentials.wooStores;
  const shopifyStores = credentials.shopifyStores;
  
  console.log('');
  console.log('==========================================');
  console.log('  Historical Sync - All Stores (Resilient)');
  console.log('==========================================');
  console.log(`  Period: ${years} year(s)`);
  console.log(`  From: ${startDate.toISOString().split('T')[0]}`);
  console.log(`  To: ${endDate.toISOString().split('T')[0]}`);
  console.log(`  Platform: ${platformFilter || 'all'} (WooCommerce + Shopify)`);
  console.log(`  Skip Completed: ${skipCompleted ? 'Yes' : 'No'}`);
  console.log('==========================================');
  console.log('');
  
  const results: StoreSyncResult[] = [];
  
  // Get store IDs for checkpoint checking
  const { getStoreByCode } = await import('../db.js');
  
  let storeIndex = 0;
  const totalStores = wooStores.length + shopifyStores.length;
  
  // Sync WooCommerce stores
  for (const store of wooStores) {
    storeIndex++;
    const storeStartTime = Date.now();
    
    console.log(`[${storeIndex}/${totalStores}] 🛒 Syncing WooCommerce: ${store.name} (${store.code})`);
    log.info('Starting store sync', { platform: 'woocommerce', store: store.code });
    
    try {
      // Check if store needs backfill
      const storeRecord = await getStoreByCode('woocommerce', store.code);
      if (!storeRecord) {
        console.log(`   ⚠️  Store record not found, creating...`);
        const { upsertStore } = await import('../db.js');
        await upsertStore('woocommerce', store.code, store.name);
        const newRecord = await getStoreByCode('woocommerce', store.code);
        if (!newRecord) {
          throw new Error('Failed to create store record');
        }
      }
      
      const finalStoreRecord = storeRecord || await getStoreByCode('woocommerce', store.code);
      if (!finalStoreRecord) {
        throw new Error('Store record not found after creation');
      }
      
      if (skipCompleted) {
        const needsSync = await needsBackfill(finalStoreRecord.id, 24);
        if (!needsSync) {
          const checkpoint = await getSyncCheckpoint(finalStoreRecord.id);
          const hoursAgo = checkpoint 
            ? Math.round((Date.now() - checkpoint.getTime()) / (1000 * 60 * 60) * 10) / 10
            : 0;
          console.log(`   ⏭️  Skipping (already synced ${hoursAgo}h ago)`);
          
          results.push({
            platform: 'woocommerce',
            storeCode: store.code,
            storeName: store.name,
            totalOrders: 0,
            totalItems: 0,
            totalErrors: 0,
            chunksProcessed: 0,
            chunksFailed: 0,
            durationSeconds: 0,
            success: true,
            skipped: true,
          });
          continue;
        }
      }
      
      // Retry logic for failed stores
      let attempt = 0;
      let result = null;
      let lastError: Error | null = null;
      
      while (attempt < maxRetries + 1) {
        attempt++;
        if (attempt > 1) {
          console.log(`   🔄 Retry attempt ${attempt}/${maxRetries + 1}...`);
          await new Promise(resolve => setTimeout(resolve, 5000 * attempt)); // Exponential backoff
        }
        
        try {
          result = await syncHistoricalWooStore(store, startDate, endDate, config);
          break; // Success, exit retry loop
        } catch (error) {
          lastError = error instanceof Error ? error : new Error(String(error));
          log.error(`Store sync attempt ${attempt} failed`, lastError, { 
            platform: 'woocommerce', 
            store: store.code 
          });
          
          if (attempt <= maxRetries) {
            console.log(`   ⚠️  Attempt ${attempt} failed, will retry...`);
          }
        }
      }
      
      if (!result) {
        throw lastError || new Error('All retry attempts failed');
      }
      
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
        skipped: false,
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
        skipped: false,
        error: errorMsg,
      });
      
      console.log(`   ❌ Failed: ${errorMsg}`);
      log.error('Store sync failed after retries', error as Error, { platform: 'woocommerce', store: store.code });
    }
    
    console.log('');
  }
  
  // Sync Shopify stores
  for (const store of shopifyStores) {
    storeIndex++;
    const storeStartTime = Date.now();
    
    console.log(`[${storeIndex}/${totalStores}] 🛒 Syncing Shopify: ${store.name} (${store.code})`);
    log.info('Starting store sync', { platform: 'shopify', store: store.code });
    
    try {
      // Check if store needs backfill
      const storeRecord = await getStoreByCode('shopify', store.code);
      if (!storeRecord) {
        console.log(`   ⚠️  Store record not found, creating...`);
        const { upsertStore } = await import('../db.js');
        await upsertStore('shopify', store.code, store.name);
        const newRecord = await getStoreByCode('shopify', store.code);
        if (!newRecord) {
          throw new Error('Failed to create store record');
        }
      }
      
      const finalStoreRecord = storeRecord || await getStoreByCode('shopify', store.code);
      if (!finalStoreRecord) {
        throw new Error('Store record not found after creation');
      }
      
      if (skipCompleted) {
        const needsSync = await needsBackfill(finalStoreRecord.id, 24);
        if (!needsSync) {
          const checkpoint = await getSyncCheckpoint(finalStoreRecord.id);
          const hoursAgo = checkpoint 
            ? Math.round((Date.now() - checkpoint.getTime()) / (1000 * 60 * 60) * 10) / 10
            : 0;
          console.log(`   ⏭️  Skipping (already synced ${hoursAgo}h ago)`);
          
          results.push({
            platform: 'shopify',
            storeCode: store.code,
            storeName: store.name,
            totalOrders: 0,
            totalItems: 0,
            totalErrors: 0,
            chunksProcessed: 0,
            chunksFailed: 0,
            durationSeconds: 0,
            success: true,
            skipped: true,
          });
          continue;
        }
      }
      
      // Retry logic for failed stores
      let attempt = 0;
      let result = null;
      let lastError: Error | null = null;
      
      while (attempt < maxRetries + 1) {
        attempt++;
        if (attempt > 1) {
          console.log(`   🔄 Retry attempt ${attempt}/${maxRetries + 1}...`);
          await new Promise(resolve => setTimeout(resolve, 5000 * attempt)); // Exponential backoff
        }
        
        try {
          result = await syncHistoricalShopifyStore(store, startDate, endDate, config);
          break; // Success, exit retry loop
        } catch (error) {
          lastError = error instanceof Error ? error : new Error(String(error));
          log.error(`Store sync attempt ${attempt} failed`, lastError, { 
            platform: 'shopify', 
            store: store.code 
          });
          
          if (attempt <= maxRetries) {
            console.log(`   ⚠️  Attempt ${attempt} failed, will retry...`);
          }
        }
      }
      
      if (!result) {
        throw lastError || new Error('All retry attempts failed');
      }
      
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
        skipped: false,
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
        skipped: false,
        error: errorMsg,
      });
      
      console.log(`   ❌ Failed: ${errorMsg}`);
      log.error('Store sync failed after retries', error as Error, { platform: 'shopify', store: store.code });
    }
    
    console.log('');
  }
  
  const endTime = new Date();
  const totalDurationMinutes = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
  
  const storesSucceeded = results.filter(r => r.success && !r.skipped).length;
  const storesFailed = results.filter(r => !r.success && !r.skipped).length;
  const storesSkipped = results.filter(r => r.skipped).length;
  const totalOrders = results.reduce((sum, r) => sum + r.totalOrders, 0);
  const totalItems = results.reduce((sum, r) => sum + r.totalItems, 0);
  const totalErrors = results.reduce((sum, r) => sum + r.totalErrors, 0);
  
  const batchResult: BatchSyncResult = {
    startTime,
    endTime,
    totalDurationMinutes,
    results,
    storesProcessed: results.length,
    storesSucceeded,
    storesFailed,
    storesSkipped,
    totalOrders,
    totalItems,
    totalErrors,
  };
  
  log.info('Batch historical sync completed', {
    totalDurationMinutes: Math.round(totalDurationMinutes * 10) / 10,
    storesProcessed: results.length,
    storesSucceeded,
    storesFailed,
    storesSkipped,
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
  console.log(`   Stores: ${result.storesProcessed} processed (${result.storesSucceeded} succeeded, ${result.storesFailed} failed, ${result.storesSkipped} skipped)`);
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
      const status = r.skipped ? '⏭️' : r.success ? '✅' : '❌';
      const duration = Math.round(r.durationSeconds / 60);
      const skippedText = r.skipped ? ' (skipped)' : '';
      console.log(`   ${status} ${r.storeName}: ${r.totalOrders} orders, ${r.totalItems} items (${duration}m)${skippedText}`);
      if (r.error) {
        console.log(`      Error: ${r.error}`);
      }
    }
    console.log('');
  }
  
  if (shopifyResults.length > 0) {
    console.log('   Shopify:');
    for (const r of shopifyResults) {
      const status = r.skipped ? '⏭️' : r.success ? '✅' : '❌';
      const duration = Math.round(r.durationSeconds / 60);
      const skippedText = r.skipped ? ' (skipped)' : '';
      console.log(`   ${status} ${r.storeName}: ${r.totalOrders} orders, ${r.totalItems} items (${duration}m)${skippedText}`);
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
  
  if (result.storesSkipped > 0) {
    console.log('');
    console.log(`ℹ️  ${result.storesSkipped} store(s) were skipped (already synced recently).`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  
  // Parse command line arguments
  let years: number = 3;
  let platformFilter: 'woocommerce' | 'shopify' | undefined = undefined;
  let skipCompleted: boolean = true;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--years' && args[i + 1]) {
      const parsed = safeParseFloat(args[i + 1], 3);
      if (parsed <= 0) {
        console.error(`Invalid --years value: ${args[i + 1]}. Must be a positive number.`);
        process.exit(1);
      }
      years = parsed;
      i++;
    } else if (args[i] === '--platform' && args[i + 1]) {
      const p = args[i + 1].toLowerCase();
      if (p === 'woocommerce' || p === 'woo') {
        platformFilter = 'woocommerce';
      } else if (p === 'shopify') {
        platformFilter = 'shopify';
      }
      i++;
    } else if (args[i] === '--force') {
      skipCompleted = false;
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log('Usage: npm run sync:historical:all:resilient -- [options]');
      console.log('');
      console.log('Options:');
      console.log('  --years <n>      Number of years to sync (default: 3)');
      console.log('  --platform <p>   Platform filter: woocommerce, shopify, or all (default: all)');
      console.log('  --force          Force sync even if store was recently synced');
      console.log('  --help, -h       Show this help');
      console.log('');
      console.log('Examples:');
      console.log('  npm run sync:historical:all:resilient                         # Sync 3 years, skip completed');
      console.log('  npm run sync:historical:all:resilient -- --years 0.08          # Sync last month');
      console.log('  npm run sync:historical:all:resilient -- --force               # Force sync all stores');
      process.exit(0);
    }
  }
  
  try {
    const result = await syncHistoricalAllStores(years, platformFilter, skipCompleted);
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

