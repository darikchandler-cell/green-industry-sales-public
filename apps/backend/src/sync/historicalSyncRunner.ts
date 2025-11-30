/**
 * Historical Sync CLI Runner
 * 
 * Command-line tool to safely sync historical orders.
 * 
 * Usage:
 *   npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 3
 *   npm run sync:historical -- --platform shopify --store my-store --years 2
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
import { syncHistoricalOrders } from './historicalSync.js';
import { logger } from '../utils/logger.js';

async function main() {
  const args = process.argv.slice(2);
  
  // Parse command line arguments
  let platform: 'woocommerce' | 'shopify' | 'amazon' | 'walmart' | null = null;
  let storeCode: string | null = null;
  let years: number = 3;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--platform' && args[i + 1]) {
      platform = args[i + 1] as any;
      i++;
    } else if (args[i] === '--store' && args[i + 1]) {
      storeCode = args[i + 1];
      i++;
    } else if (args[i] === '--years' && args[i + 1]) {
      years = parseInt(args[i + 1]);
      i++;
    }
  }
  
  if (!platform || !storeCode) {
    console.error('Usage: npm run sync:historical -- --platform <platform> --store <store-code> [--years <years>]');
    console.error('');
    console.error('Options:');
    console.error('  --platform  Platform: woocommerce, shopify, amazon, walmart');
    console.error('  --store     Store code from config');
    console.error('  --years     Number of years to sync (default: 3)');
    console.error('');
    console.error('Example:');
    console.error('  npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 3');
    process.exit(1);
  }
  
  if (!['woocommerce', 'shopify', 'amazon', 'walmart'].includes(platform)) {
    console.error(`Invalid platform: ${platform}`);
    console.error('Valid platforms: woocommerce, shopify, amazon, walmart');
    process.exit(1);
  }
  
  const log = logger.child({ 
    platform, 
    store: storeCode, 
    years,
    syncType: 'historical_cli' 
  });
  
  try {
    log.info('Starting historical sync', { platform, storeCode, years });
    
    const config = loadConfig();
    
    const result = await syncHistoricalOrders(platform, storeCode, years, config);
    
    console.log('');
    console.log('==========================================');
    console.log('Historical Sync Complete!');
    console.log('==========================================');
    console.log(`Total Orders: ${result.totalOrders}`);
    console.log(`Total Items: ${result.totalItems}`);
    console.log(`Total Errors: ${result.totalErrors}`);
    console.log(`Chunks Processed: ${result.chunksProcessed}`);
    console.log(`Chunks Failed: ${result.chunksFailed}`);
    console.log('');
    
    if (result.totalErrors > 0) {
      console.warn('⚠️  Some errors occurred during sync. Check logs for details.');
      process.exit(1);
    } else {
      console.log('✅ Historical sync completed successfully!');
      process.exit(0);
    }
  } catch (error) {
    log.error('Historical sync failed', error as Error);
    console.error('');
    console.error('❌ Historical sync failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

main();

