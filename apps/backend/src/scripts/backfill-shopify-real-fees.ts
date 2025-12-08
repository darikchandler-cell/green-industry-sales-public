/**
 * Backfill Real Shopify Transaction Fees
 * 
 * Replaces estimated payment processing fees (2.9% + $0.30) with actual fees
 * from Shopify's Transaction API for all Shopify orders.
 * 
 * The Shopify Transaction API (available since 2021-01) returns the actual fees
 * charged per transaction, including:
 * - Credit card processing fees (varies by card type, plan level)
 * - Currency conversion fees (FX fees for international transactions)
 * 
 * This gives much more accurate profitability data than the estimated approach.
 */

import 'dotenv/config';
import { initDatabase, query, queryOne } from '../db.js';
import { loadDbOnlyConfig } from '../utils/dbOnlyConfig.js';
import { decryptCredentials } from '../utils/encryption.js';
import { logger } from '../utils/logger.js';
import {
  fetchOrderTransactions,
  calculateTransactionFees,
  type ShopifyTransaction,
} from '../sources/shopify.js';
import type { StoreShopifyConfig } from '../config.js';

const log = logger.child({ operation: 'backfill_shopify_real_fees' });

// Fallback to estimated fee if API call fails
const FALLBACK_RATE = 0.029; // 2.9%
const FALLBACK_FIXED = 0.30; // $0.30

interface ShopifyCredential {
  id: number;
  code: string;
  name: string;
  shop: string;
  accessToken: string;
}

interface BackfillResult {
  ordersProcessed: number;
  ordersUpdatedWithRealFees: number;
  ordersUpdatedWithEstimate: number;
  ordersFailed: number;
  totalRealFeesAmount: number;
  totalEstimatedFeesAmount: number;
  errors: string[];
}

/**
 * Load Shopify credentials from the database
 */
async function loadShopifyCredentials(): Promise<ShopifyCredential[]> {
  const credentials = await query<{
    id: number;
    code: string;
    name: string;
    encrypted_data: string;
    metadata: Record<string, unknown> | null;
  }>(
    `SELECT id, code, name, encrypted_data, metadata
     FROM credentials
     WHERE provider_type = 'shopify' AND is_active = true`
  );

  const result: ShopifyCredential[] = [];

  for (const cred of credentials) {
    try {
      const decrypted = await decryptCredentials(cred.encrypted_data);
      const accessToken = decrypted.accessToken as string;
      
      let shop = (cred.metadata?.shop as string) || '';
      if (!shop && cred.metadata?.baseUrl) {
        const baseUrl = cred.metadata.baseUrl as string;
        const match = baseUrl.match(/([^.]+)\.myshopify\.com/);
        if (match) {
          shop = match[1] + '.myshopify.com';
        }
      }
      
      if (shop) {
        shop = shop.replace(/^https?:\/\//, '').split('/')[0];
        if (!shop.includes('.')) {
          shop = `${shop}.myshopify.com`;
        }
      }

      if (shop && accessToken) {
        result.push({
          id: cred.id,
          code: cred.code,
          name: cred.name,
          shop,
          accessToken,
        });
      }
    } catch (error) {
      log.error(`Failed to decrypt credential ${cred.code}`, error as Error);
    }
  }

  return result;
}

/**
 * Get the store config format needed by the Shopify API functions
 */
function toStoreConfig(cred: ShopifyCredential): StoreShopifyConfig {
  return {
    code: cred.code,
    name: cred.name,
    shop: cred.shop,
    accessToken: cred.accessToken,
  };
}

/**
 * Backfill real transaction fees for a single Shopify store
 */
async function backfillStoreOrders(
  credential: ShopifyCredential,
  storeId: number,
  dryRun: boolean = false
): Promise<BackfillResult> {
  const storeConfig = toStoreConfig(credential);
  const storeLog = log.child({ store: credential.code, storeId });

  const result: BackfillResult = {
    ordersProcessed: 0,
    ordersUpdatedWithRealFees: 0,
    ordersUpdatedWithEstimate: 0,
    ordersFailed: 0,
    totalRealFeesAmount: 0,
    totalEstimatedFeesAmount: 0,
    errors: [],
  };

  try {
    // Get all orders for this Shopify store
    const orders = await query<{
      id: number;
      external_order_id: string;
      total_gross: number | null;
      payment_processing_fee: number | null;
      platform_fee: number | null;
      total_cogs: number | null;
      shipping_profit: number | null;
      return_cost: number | null;
      placed_at: Date;
    }>(
      `SELECT 
        o.id,
        o.external_order_id,
        o.total_gross,
        o.payment_processing_fee,
        o.platform_fee,
        o.total_cogs,
        o.shipping_profit,
        o.return_cost,
        o.placed_at
      FROM orders o
      WHERE o.store_id = $1
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ORDER BY o.placed_at DESC`,
      [storeId]
    );

    storeLog.info(`Found ${orders.length} orders to process`);

    if (orders.length === 0) {
      return result;
    }

    // Process orders in batches with progress logging
    for (let i = 0; i < orders.length; i++) {
      const order = orders[i];
      result.ordersProcessed++;

      try {
        // Fetch real transactions from Shopify API
        let transactions: ShopifyTransaction[] = [];
        let useRealFees = false;
        let realFee = 0;

        try {
          transactions = await fetchOrderTransactions(storeConfig, order.external_order_id);
          const feeResult = calculateTransactionFees(transactions);
          realFee = feeResult.totalFees;
          useRealFees = true;
        } catch (apiError) {
          // API call failed - will use estimate
          storeLog.debug(`API error for order ${order.external_order_id}, using estimate`);
        }

        // Calculate the fee to use
        const revenue = parseFloat(String(order.total_gross)) || 0;
        const estimatedFee = (revenue * FALLBACK_RATE) + FALLBACK_FIXED;
        const finalFee = useRealFees ? realFee : estimatedFee;

        // Track stats
        if (useRealFees) {
          result.ordersUpdatedWithRealFees++;
          result.totalRealFeesAmount += realFee;
        } else {
          result.ordersUpdatedWithEstimate++;
          result.totalEstimatedFeesAmount += estimatedFee;
        }

        // Calculate updated net margin
        const platformFee = parseFloat(String(order.platform_fee)) || 0;
        const totalCogs = parseFloat(String(order.total_cogs)) || 0;
        const shippingProfit = parseFloat(String(order.shipping_profit)) || 0;
        const returnCost = parseFloat(String(order.return_cost)) || 0;
        
        const grossProfit = revenue - totalCogs;
        const netMargin = grossProfit + shippingProfit - returnCost - platformFee - finalFee;

        // Update the order (unless dry run)
        if (!dryRun) {
          await query(
            `UPDATE orders
             SET payment_processing_fee = $1,
                 net_margin = $2,
                 updated_row_at = NOW()
             WHERE id = $3`,
            [finalFee, netMargin, order.id]
          );
        }

        // Rate limit: small delay between API calls
        if (useRealFees && i < orders.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }

        // Progress logging
        if ((i + 1) % 100 === 0) {
          storeLog.info(`Progress: ${i + 1}/${orders.length} orders processed`);
        }

      } catch (error) {
        result.ordersFailed++;
        const errorMsg = `Failed to process order ${order.id} (${order.external_order_id}): ${error instanceof Error ? error.message : 'Unknown error'}`;
        result.errors.push(errorMsg);
        storeLog.error(errorMsg);
      }
    }

    return result;

  } catch (error) {
    storeLog.error('Failed to backfill store orders', error as Error);
    throw error;
  }
}

/**
 * Main backfill function - processes all Shopify stores
 */
async function backfillShopifyRealFees(options: {
  dryRun?: boolean;
  storeCode?: string; // Optional: only process specific store
} = {}): Promise<{
  storeResults: Map<string, BackfillResult>;
  summary: BackfillResult;
}> {
  const config = loadDbOnlyConfig();
  initDatabase(config.databaseUrl);

  const { dryRun = false, storeCode } = options;

  log.info('Starting Shopify real transaction fees backfill', { dryRun, storeCode });

  // Load Shopify credentials
  let credentials = await loadShopifyCredentials();
  
  if (credentials.length === 0) {
    log.warn('No active Shopify credentials found');
    return {
      storeResults: new Map(),
      summary: {
        ordersProcessed: 0,
        ordersUpdatedWithRealFees: 0,
        ordersUpdatedWithEstimate: 0,
        ordersFailed: 0,
        totalRealFeesAmount: 0,
        totalEstimatedFeesAmount: 0,
        errors: [],
      },
    };
  }

  // Filter by store code if specified
  if (storeCode) {
    credentials = credentials.filter(c => c.code === storeCode);
    if (credentials.length === 0) {
      throw new Error(`Store with code '${storeCode}' not found`);
    }
  }

  log.info(`Processing ${credentials.length} Shopify store(s)`);

  const storeResults = new Map<string, BackfillResult>();
  const summary: BackfillResult = {
    ordersProcessed: 0,
    ordersUpdatedWithRealFees: 0,
    ordersUpdatedWithEstimate: 0,
    ordersFailed: 0,
    totalRealFeesAmount: 0,
    totalEstimatedFeesAmount: 0,
    errors: [],
  };

  for (const credential of credentials) {
    log.info(`Processing store: ${credential.name} (${credential.code})`);

    // Get the store ID from our database
    const store = await queryOne<{ id: number }>(
      `SELECT id FROM stores WHERE platform = 'shopify' AND code = $1`,
      [credential.code]
    );

    if (!store) {
      log.warn(`Store not found in database: ${credential.code}`);
      continue;
    }

    try {
      const result = await backfillStoreOrders(credential, store.id, dryRun);
      storeResults.set(credential.code, result);

      // Aggregate to summary
      summary.ordersProcessed += result.ordersProcessed;
      summary.ordersUpdatedWithRealFees += result.ordersUpdatedWithRealFees;
      summary.ordersUpdatedWithEstimate += result.ordersUpdatedWithEstimate;
      summary.ordersFailed += result.ordersFailed;
      summary.totalRealFeesAmount += result.totalRealFeesAmount;
      summary.totalEstimatedFeesAmount += result.totalEstimatedFeesAmount;
      summary.errors.push(...result.errors);

      log.info(`Completed store ${credential.code}`, {
        ordersProcessed: result.ordersProcessed,
        realFees: result.ordersUpdatedWithRealFees,
        estimated: result.ordersUpdatedWithEstimate,
        failed: result.ordersFailed,
      });

    } catch (error) {
      log.error(`Failed to process store ${credential.code}`, error as Error);
      summary.errors.push(`Store ${credential.code} failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  log.info('Backfill completed', {
    ordersProcessed: summary.ordersProcessed,
    ordersUpdatedWithRealFees: summary.ordersUpdatedWithRealFees,
    ordersUpdatedWithEstimate: summary.ordersUpdatedWithEstimate,
    ordersFailed: summary.ordersFailed,
    totalRealFeesAmount: summary.totalRealFeesAmount,
    totalEstimatedFeesAmount: summary.totalEstimatedFeesAmount,
    errorCount: summary.errors.length,
  });

  return { storeResults, summary };
}

/**
 * CLI entry point
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const storeCodeIndex = args.indexOf('--store');
  const storeCode = storeCodeIndex !== -1 ? args[storeCodeIndex + 1] : undefined;

  console.log('\n🔄 Shopify Real Transaction Fees Backfill');
  console.log('=========================================');
  if (dryRun) {
    console.log('⚠️  DRY RUN MODE - No changes will be saved\n');
  }
  if (storeCode) {
    console.log(`📍 Processing only store: ${storeCode}\n`);
  }

  try {
    const { storeResults, summary } = await backfillShopifyRealFees({ dryRun, storeCode });

    console.log('\n📊 Results Summary');
    console.log('------------------');
    console.log(`Total orders processed:     ${summary.ordersProcessed}`);
    console.log(`Updated with real fees:     ${summary.ordersUpdatedWithRealFees}`);
    console.log(`Updated with estimates:     ${summary.ordersUpdatedWithEstimate}`);
    console.log(`Failed orders:              ${summary.ordersFailed}`);
    console.log(`Total real fees amount:     $${summary.totalRealFeesAmount.toFixed(2)}`);
    console.log(`Total estimated fees:       $${summary.totalEstimatedFeesAmount.toFixed(2)}`);

    if (storeResults.size > 1) {
      console.log('\n📈 Per-Store Results');
      console.log('--------------------');
      Array.from(storeResults.entries()).forEach(([code, result]) => {
        console.log(`\n  ${code}:`);
        console.log(`    Orders processed:    ${result.ordersProcessed}`);
        console.log(`    Real fees:           ${result.ordersUpdatedWithRealFees} ($${result.totalRealFeesAmount.toFixed(2)})`);
        console.log(`    Estimated fees:      ${result.ordersUpdatedWithEstimate} ($${result.totalEstimatedFeesAmount.toFixed(2)})`);
      });
    }

    if (summary.errors.length > 0) {
      console.log('\n⚠️  Errors:');
      summary.errors.slice(0, 10).forEach(err => console.log(`    - ${err}`));
      if (summary.errors.length > 10) {
        console.log(`    ... and ${summary.errors.length - 10} more errors`);
      }
    }

    const realFeesPct = summary.ordersProcessed > 0
      ? ((summary.ordersUpdatedWithRealFees / summary.ordersProcessed) * 100).toFixed(1)
      : '0';
    
    console.log(`\n✅ Backfill complete! ${realFeesPct}% of orders updated with real fees.`);
    
    if (dryRun) {
      console.log('\n💡 Run without --dry-run to apply changes.');
    }

    process.exit(0);
  } catch (error) {
    log.error('Backfill failed', error as Error);
    console.error('\n❌ Backfill failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('backfill-shopify-real-fees.ts')) {
  main().catch(console.error);
}

export { backfillShopifyRealFees, loadShopifyCredentials };

