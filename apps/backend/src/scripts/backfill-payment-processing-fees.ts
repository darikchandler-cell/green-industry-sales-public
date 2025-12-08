/**
 * Backfill Payment Processing Fees (ESTIMATED)
 * 
 * Calculates and stores ESTIMATED payment_processing_fee for all existing WooCommerce and Shopify orders
 * Formula: (total_gross * 0.029) + 0.30
 * Also recalculates net_margin with the correct formula:
 * net_margin = gross_profit + shipping_profit - return_cost - platform_fee - payment_processing_fee
 * 
 * NOTE: For Shopify stores, use backfill-shopify-real-fees.ts instead to get ACTUAL
 * transaction fees from the Shopify API (more accurate - includes card type variations and FX fees).
 */

import 'dotenv/config';
import { initDatabase, query } from '../db.js';
import { loadDbOnlyConfig } from '../utils/dbOnlyConfig.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'backfill_payment_processing_fees' });

const PAYMENT_PROCESSING_RATE = 0.029; // 2.9%
const PAYMENT_PROCESSING_FIXED = 0.30; // $0.30

async function backfillPaymentProcessingFees(): Promise<{
  ordersProcessed: number;
  ordersUpdated: number;
  errors: string[];
}> {
  const config = loadDbOnlyConfig();
  initDatabase(config.databaseUrl);

  const errors: string[] = [];
  let ordersProcessed = 0;
  let ordersUpdated = 0;

  try {
    log.info('Fetching WooCommerce and Shopify orders for payment processing fee backfill...');

    // Get all WooCommerce and Shopify orders
    const orders = await query<{
      id: number;
      store_id: number;
      platform: string;
      total_gross: number | null;
      platform_fee: number | null;
      total_cogs: number | null;
      shipping_profit: number | null;
      return_cost: number | null;
    }>(
      `SELECT 
        o.id,
        o.store_id,
        s.platform,
        o.total_gross,
        o.platform_fee,
        o.total_cogs,
        o.shipping_profit,
        o.return_cost
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE s.platform IN ('woocommerce', 'shopify')
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ORDER BY o.placed_at DESC`
    );

    log.info(`Found ${orders.length} orders to process`);

    // Batch fetch COGS for all orders
    const orderIds = orders.map(o => o.id);
    
    if (orderIds.length === 0) {
      log.info('No orders to process');
      return { ordersProcessed: 0, ordersUpdated: 0, errors: [] };
    }

    // Get total COGS for each order
    const cogsResults = await query<{
      order_id: number;
      total_cogs: number;
    }>(
      `SELECT 
        oi.order_id,
        COALESCE(SUM(
          get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
        ), 0) as total_cogs
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE oi.order_id = ANY($1)
      GROUP BY oi.order_id`,
      [orderIds]
    );

    // Create lookup map for COGS
    const cogsMap = new Map<number, number>();
    for (const row of cogsResults) {
      cogsMap.set(row.order_id, parseFloat(String(row.total_cogs)) || 0);
    }

    // Process each order
    for (const order of orders) {
      try {
        const revenue = parseFloat(String(order.total_gross)) || 0;
        const shippingProfit = parseFloat(String(order.shipping_profit)) || 0;
        const returnCost = parseFloat(String(order.return_cost)) || 0;
        const totalCogs = cogsMap.get(order.id) || 0;
        const platformFee = parseFloat(String(order.platform_fee)) || 0;

        // Calculate payment processing fee (2.9% + $0.30 for WooCommerce/Shopify)
        const paymentProcessingFee = (revenue * PAYMENT_PROCESSING_RATE) + PAYMENT_PROCESSING_FIXED;

        // Calculate net margin with correct formula
        // gross_profit = revenue - COGS
        // margin = gross_profit + shipping_profit - return_cost - platform_fee - payment_processing_fee
        const grossProfit = revenue - totalCogs;
        const netMargin = grossProfit + shippingProfit - returnCost - platformFee - paymentProcessingFee;

        // Update the order
        await query(
          `UPDATE orders
           SET payment_processing_fee = $1,
               total_cogs = $2,
               net_margin = $3,
               updated_row_at = NOW()
           WHERE id = $4`,
          [paymentProcessingFee, totalCogs, netMargin, order.id]
        );

        ordersUpdated++;
        ordersProcessed++;

        // Log progress every 500 orders
        if (ordersProcessed % 500 === 0) {
          log.info(`Progress: ${ordersProcessed}/${orders.length} orders processed, ${ordersUpdated} updated`);
        }
      } catch (error) {
        const errorMsg = `Failed to process order ${order.id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
        ordersProcessed++;
      }
    }

    log.info('Payment processing fee backfill completed', { ordersProcessed, ordersUpdated, errors: errors.length });
    return { ordersProcessed, ordersUpdated, errors };

  } catch (error) {
    log.error('Payment processing fee backfill failed', error as Error);
    throw error;
  }
}

async function main(): Promise<void> {
  try {
    log.info('Starting payment processing fee backfill');

    const result = await backfillPaymentProcessingFees();

    console.log('\n✅ Backfill Complete!');
    console.log(`   Orders processed: ${result.ordersProcessed}`);
    console.log(`   Orders updated: ${result.ordersUpdated}`);
    console.log(`   Errors: ${result.errors.length}`);
    if (result.errors.length > 0) {
      console.log('\n   Errors:');
      result.errors.slice(0, 10).forEach(err => console.log(`     - ${err}`));
      if (result.errors.length > 10) {
        console.log(`     ... and ${result.errors.length - 10} more errors`);
      }
    }

    process.exit(0);
  } catch (error) {
    log.error('Payment processing fee backfill failed', error as Error);
    console.error('\n❌ Backfill failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('backfill-payment-processing-fees.ts')) {
  main().catch(console.error);
}

export { backfillPaymentProcessingFees };

