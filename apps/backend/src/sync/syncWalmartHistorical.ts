/**
 * Walmart Historical Sync
 * 
 * Since Walmart doesn't have a historical sync implementation,
 * this script manually syncs Walmart by running multiple regular syncs
 * with date ranges, or by resetting the checkpoint and running regular sync.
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
import { initDatabase, getStoreByCode, getSyncCheckpoint, updateSyncCheckpoint } from '../db.js';
import { syncAllStores } from './syncOrders.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';
import { logger } from '../utils/logger.js';
import { safeParseInt } from '../utils/safeNumberParsing.js';
import type { SyncSummary } from '../models.js';

async function syncWalmartHistorical(storeCode: string, years: number = 3): Promise<void> {
  const log = logger.child({ platform: 'walmart', store: storeCode, syncType: 'historical' });
  
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    // Load credentials from database
    const credentials = await loadCredentialsFromDB(config);
    const walmartStore = credentials.walmartStores.find(s => s.code === storeCode);
    
    if (!walmartStore) {
      throw new Error(`Walmart store not found: ${storeCode}`);
    }
    
    log.info('Starting Walmart historical sync', { storeCode, years });
    
    // Get current checkpoint
    const storeRecord = await getStoreByCode('walmart', storeCode);
    if (!storeRecord) {
      throw new Error(`Store record not found: ${storeCode}`);
    }
    
    const currentCheckpoint = await getSyncCheckpoint(storeRecord.id);
    const targetDate = new Date();
    targetDate.setFullYear(targetDate.getFullYear() - years);
    
    log.info('Walmart sync info', {
      currentCheckpoint: currentCheckpoint?.toISOString(),
      targetDate: targetDate.toISOString(),
      note: 'Walmart API only supports syncing from checkpoint. Resetting checkpoint to target date.',
    });
    
    // Reset checkpoint to target date to force full sync
    await updateSyncCheckpoint(storeRecord.id, targetDate);
    log.info('Checkpoint reset', { newCheckpoint: targetDate.toISOString() });
    
    // Run regular sync - it will sync from the reset checkpoint
    console.log(`\n🛒 Syncing Walmart: ${walmartStore.name} (${walmartStore.code})`);
    console.log(`   Checkpoint reset to: ${targetDate.toLocaleString()}`);
    console.log(`   This will sync all orders since ${targetDate.toLocaleString()}\n`);
    
    // Use syncAllStores - it will sync all stores, but we only care about Walmart
    // This is fine since it uses credentials from database and will sync Walmart
    const summaries = await syncAllStores(config, true);
    const summary = summaries.find(s => s.storeCode === storeCode && s.platform === 'walmart') as SyncSummary | undefined;
    
    if (!summary) {
      throw new Error(`Walmart store sync not found in results: ${storeCode}`);
    }
    
    console.log(`   ✅ Complete: ${summary.ordersProcessed} orders, ${summary.itemsProcessed} items`);
    if (summary.errors.length > 0) {
      console.log(`   ⚠️  ${summary.errors.length} error(s) occurred`);
      summary.errors.forEach(err => console.log(`      - ${err}`));
    }
    
    log.info('Walmart historical sync completed', {
      ordersProcessed: summary.ordersProcessed,
      itemsProcessed: summary.itemsProcessed,
      errors: summary.errors.length,
    });
    
  } catch (error) {
    log.error('Walmart historical sync failed', error as Error);
    throw error;
  }
}

async function main() {
  const args = process.argv.slice(2);
  
  let storeCode: string | null = null;
  let years: number = 3;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--store' && args[i + 1]) {
      storeCode = args[i + 1];
      i++;
    } else if (args[i] === '--years' && args[i + 1]) {
      const parsed = safeParseInt(args[i + 1], 3);
      if (parsed <= 0) {
        console.error(`Invalid --years value: ${args[i + 1]}. Must be a positive integer.`);
        process.exit(1);
      }
      years = parsed;
      i++;
    }
  }
  
  if (!storeCode) {
    console.error('Usage: npm run sync:walmart:historical -- --store <store-code> [--years <years>]');
    console.error('');
    console.error('Options:');
    console.error('  --store     Store code (e.g., walmart)');
    console.error('  --years     Number of years to sync (default: 3)');
    console.error('');
    console.error('Example:');
    console.error('  npm run sync:walmart:historical -- --store walmart --years 3');
    process.exit(1);
  }
  
  try {
    await syncWalmartHistorical(storeCode, years);
    console.log('\n✅ Walmart historical sync completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Walmart historical sync failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

main();

