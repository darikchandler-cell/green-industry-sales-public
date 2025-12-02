/**
 * Stripe Custom Orders Sync Runner
 * 
 * CLI tool to sync Stripe paylinks and invoices
 * 
 * Usage:
 *   npm run sync:stripe -- --recent (sync last 30 days)
 *   npm run sync:stripe -- --all (sync all)
 *   npm run sync:stripe -- --from 2024-01-01 --to 2024-12-31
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
import { syncStripeOrders } from './syncStripeOrders.js';
import { logger } from '../utils/logger.js';

async function main() {
  const args = process.argv.slice(2);
  
  const log = logger.child({ operation: 'stripe_sync_cli' });
  
  try {
    const config = loadConfig();
    
    if (!config.stripeApiKey) {
      log.error('STRIPE_API_KEY not configured in environment variables', undefined, {
        action: 'validation',
        required: true,
      });
      console.error('❌ STRIPE_API_KEY not configured in environment variables');
      console.error('');
      console.error('Add to apps/backend/.env:');
      console.error('  STRIPE_API_KEY=sk_live_... or sk_test_...');
      console.error('');
      console.error('Note: This is required only if you want to sync Stripe payment links and invoices.');
      process.exit(1);
    }
    
    let since: Date | undefined;
    let until: Date | undefined;
    
    if (args.includes('--recent')) {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      since = thirtyDaysAgo;
      until = new Date();
      console.log('Syncing Stripe orders for last 30 days...');
    } else if (args.includes('--all')) {
      // Sync all (no date filter)
      since = undefined;
      until = undefined;
      console.log('Syncing all Stripe orders...');
    } else if (args.includes('--from') && args.includes('--to')) {
      const fromIndex = args.indexOf('--from');
      const toIndex = args.indexOf('--to');
      const fromStr = args[fromIndex + 1];
      const toStr = args[toIndex + 1];
      
      if (!fromStr || !toStr) {
        console.error('Usage: npm run sync:stripe -- --from 2024-01-01 --to 2024-12-31');
        process.exit(1);
      }
      
      since = new Date(fromStr);
      until = new Date(toStr);
      console.log(`Syncing Stripe orders from ${fromStr} to ${toStr}...`);
    } else {
      console.error('Usage:');
      console.error('  npm run sync:stripe -- --recent    (sync last 30 days)');
      console.error('  npm run sync:stripe -- --all      (sync all orders)');
      console.error('  npm run sync:stripe -- --from 2024-01-01 --to 2024-12-31');
      process.exit(1);
    }
    
    const result = await syncStripeOrders(since, until);
    
    console.log('');
    console.log('==========================================');
    console.log('Stripe Sync Complete!');
    console.log('==========================================');
    console.log(`Payment Intents Processed: ${result.paymentIntentsProcessed}`);
    console.log(`Invoices Processed: ${result.invoicesProcessed}`);
    console.log(`Total Custom Orders: ${result.paymentIntentsProcessed + result.invoicesProcessed}`);
    console.log(`Errors: ${result.errors.length}`);
    console.log('');
    
    if (result.errors.length > 0) {
      console.warn('⚠️  Some errors occurred:');
      result.errors.slice(0, 10).forEach(error => {
        console.warn(`  - ${error}`);
      });
      if (result.errors.length > 10) {
        console.warn(`  ... and ${result.errors.length - 10} more errors`);
      }
    }
    
    if (result.errors.length > 0) {
      process.exit(1);
    } else {
      console.log('✅ Stripe sync completed successfully!');
      process.exit(0);
    }
  } catch (error) {
    log.error('Stripe sync failed', error as Error);
    console.error('');
    console.error('❌ Stripe sync failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

main();

