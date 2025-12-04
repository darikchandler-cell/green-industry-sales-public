/**
 * Shippo Cost Sync Runner
 * 
 * CLI tool to sync shipping costs from Shippo for orders.
 * 
 * Usage:
 *   npm run sync:shippo -- --recent (sync last 30 days)
 *   npm run sync:shippo -- --all (sync all orders)
 *   npm run sync:shippo -- --orders 123,456,789 (sync specific orders)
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
import { syncShippoCostsForOrders, syncRecentShippoCosts } from './syncShippoCosts.js';
import { logger } from '../utils/logger.js';

async function main() {
  const args = process.argv.slice(2);
  
  const log = logger.child({ operation: 'shippo_sync_cli' });
  
  try {
    const config = loadConfig();
    
    // Check if we have Shippo credentials in the database
    const { query } = await import('../db.js');
    const { initDatabase } = await import('../db.js');
    initDatabase(config.databaseUrl);
    
    const shippoCredentials = await query<{ id: number }>(
      `SELECT id FROM credentials WHERE provider_type = 'shippo' AND is_active = true LIMIT 1`
    );
    
    if (!config.shippoApiKey && shippoCredentials.length === 0) {
      log.error('No Shippo credentials found', undefined, {
        action: 'validation',
        required: true,
      });
      console.error('❌ No Shippo credentials found');
      console.error('');
      console.error('You need either:');
      console.error('  1. SHIPPO_API_KEY in apps/backend/.env (global fallback), OR');
      console.error('  2. Shippo credentials in the database with store associations');
      console.error('');
      console.error('To add Shippo credentials:');
      console.error('  - Go to Credentials page in dashboard');
      console.error('  - Add a Shippo credential');
      console.error('  - Link it to stores using the Link button');
      process.exit(1);
    }
    
    if (shippoCredentials.length > 0) {
      console.log(`✅ Found ${shippoCredentials.length} active Shippo credential(s) in database`);
      if (config.shippoApiKey) {
        console.log('   (Global SHIPPO_API_KEY also configured as fallback)');
      }
    } else if (config.shippoApiKey) {
      console.log('✅ Using global SHIPPO_API_KEY (no store associations)');
    }
    
    let result;
    
    if (args.includes('--recent')) {
      console.log('Syncing Shippo costs for recent orders (last 30 days)...');
      result = await syncRecentShippoCosts();
    } else if (args.includes('--all')) {
      console.log('Syncing Shippo costs for all orders...');
      result = await syncShippoCostsForOrders();
    } else if (args.includes('--orders')) {
      const ordersIndex = args.indexOf('--orders');
      const orderIdsStr = args[ordersIndex + 1];
      if (!orderIdsStr) {
        console.error('Usage: npm run sync:shippo -- --orders 123,456,789');
        process.exit(1);
      }
      const orderIds = orderIdsStr.split(',').map(id => parseInt(id.trim()));
      console.log(`Syncing Shippo costs for ${orderIds.length} orders...`);
      result = await syncShippoCostsForOrders(orderIds);
    } else {
      console.error('Usage:');
      console.error('  npm run sync:shippo -- --recent    (sync last 30 days)');
      console.error('  npm run sync:shippo -- --all      (sync all orders)');
      console.error('  npm run sync:shippo -- --orders 123,456,789  (sync specific orders)');
      process.exit(1);
    }
    
    console.log('');
    console.log('==========================================');
    console.log('Shippo Cost Sync Complete!');
    console.log('==========================================');
    console.log(`Orders Updated: ${result.updated}`);
    console.log(`Errors: ${result.errors}`);
    console.log('');
    
    if (result.errors > 0) {
      console.warn('⚠️  Some errors occurred. Check logs for details.');
      process.exit(1);
    } else {
      console.log('✅ Shippo cost sync completed successfully!');
      process.exit(0);
    }
  } catch (error) {
    log.error('Shippo sync failed', error as Error);
    console.error('');
    console.error('❌ Shippo sync failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

main();

