/**
 * Backfill Margins for Amazon and Walmart Orders
 * 
 * Calculates and stores:
 * - platform_fee: 15% of order revenue for Amazon/Walmart
 * - payment_processing_fee: 2.9% + $0.30 for WooCommerce/Shopify
 * - total_cogs: Sum of COGS for all items in the order
 * - net_margin: gross_profit + shipping_profit - return_cost - platform_fee - payment_processing_fee
 *   where gross_profit = revenue - COGS
 * 
 * Run with: npx tsx apps/backend/src/scripts/backfill-margins.ts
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

import { loadDbOnlyConfig } from '../utils/dbOnlyConfig.js';
import { initDatabase, query, createSyncLog, updateSyncLog } from '../db.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'backfill_margins' });

const PLATFORM_FEE_RATE = 0.15; // 15% for Amazon and Walmart
const PAYMENT_PROCESSING_RATE = 0.029; // 2.9% for WooCommerce and Shopify
const PAYMENT_PROCESSING_FIXED = 0.30; // $0.30 fixed fee per transaction

interface OrderRow {
  id: number;
  store_id: number;
  platform: string;
  placed_at: Date;
  total_gross: number | null;
  total_tax: number | null;
  shipping_cost_actual: number | null;
  shipping_profit: number | null;
  return_cost: number | null;
}

interface OrderItemCogs {
  order_id: number;
  total_cogs: number;
}

/**
 * Backfill margins for all orders
 */
async function backfillMargins(options: {
  platformsOnly?: boolean; // Only process Amazon/Walmart
  force?: boolean; // Re-calculate even if already set
} = {}): Promise<{
  ordersProcessed: number;
  ordersUpdated: number;
  errors: string[];
}> {
  const { platformsOnly = false, force = false } = options;
  const errors: string[] = [];
  let ordersProcessed = 0;
  let ordersUpdated = 0;

  try {
    log.info('Fetching orders for margin backfill...', { platformsOnly, force });

    // Get all orders with their platform info
    const whereClause = force 
      ? '' 
      : 'AND (o.net_margin IS NULL OR o.total_cogs IS NULL)';
    
    const platformClause = platformsOnly 
      ? "AND s.platform IN ('amazon', 'walmart')" 
      : '';

    const orders = await query<OrderRow>(
      `SELECT 
        o.id,
        o.store_id,
        s.platform,
        o.placed_at,
        o.total_gross,
        o.total_tax,
        o.shipping_cost_actual,
        o.shipping_profit,
        o.return_cost
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ${whereClause}
      ${platformClause}
      ORDER BY o.placed_at DESC`
    );

    log.info(`Found ${orders.length} orders to process`);

    // Batch fetch COGS for all orders
    const orderIds = orders.map(o => o.id);
    
    if (orderIds.length === 0) {
      log.info('No orders to process');
      return { ordersProcessed: 0, ordersUpdated: 0, errors: [] };
    }

    // Get total COGS for each order using the sku_pricing function
    // This uses get_lowest_cogs_for_sku which reads from sku_pricing table
    const cogsResults = await query<OrderItemCogs>(
      `SELECT 
        oi.order_id,
        COALESCE(SUM(
          get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity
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

        // Calculate platform fee (15% for Amazon/Walmart, 0 for others)
        const platformFee = ['amazon', 'walmart'].includes(order.platform)
          ? revenue * PLATFORM_FEE_RATE
          : 0;

        // Calculate payment processing fee (2.9% + $0.30 for WooCommerce/Shopify, 0 for others)
        const paymentProcessingFee = ['woocommerce', 'shopify'].includes(order.platform)
          ? (revenue * PAYMENT_PROCESSING_RATE) + PAYMENT_PROCESSING_FIXED
          : 0;

        // Calculate net margin
        // gross_profit = revenue - COGS
        // margin = gross_profit + shipping_profit - return_cost - platform_fee - payment_processing_fee
        const grossProfit = revenue - totalCogs;
        const netMargin = grossProfit + shippingProfit - returnCost - platformFee - paymentProcessingFee;

        // Update the order
        await query(
          `UPDATE orders
           SET platform_fee = $1,
               payment_processing_fee = $2,
               total_cogs = $3,
               net_margin = $4,
               updated_row_at = NOW()
           WHERE id = $5`,
          [platformFee, paymentProcessingFee, totalCogs, netMargin, order.id]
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

    log.info('Margin backfill completed', { ordersProcessed, ordersUpdated, errors: errors.length });
    return { ordersProcessed, ordersUpdated, errors };

  } catch (error) {
    log.error('Margin backfill failed', error as Error);
    throw error;
  }
}

/**
 * Update order_items with COGS and profit calculations
 * - cogs_per_unit: COGS for the SKU at order date
 * - line_cogs: cogs_per_unit * quantity
 * - line_profit: line_total - line_cogs - (line_total * platform_fee_rate for Amazon/Walmart)
 */
async function updateOrderItemsProfitWithPlatformFee(): Promise<{
  itemsUpdated: number;
  errors: string[];
}> {
  const errors: string[] = [];
  
  try {
    log.info('Updating order_items with COGS and platform-adjusted profit...');

    // First, update cogs_per_unit and line_cogs for all items
    const cogsResult = await query<{ count: number }>(
      `WITH updated AS (
        UPDATE order_items oi
        SET 
          cogs_per_unit = get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at),
          line_cogs = get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity
        FROM orders o
        WHERE oi.order_id = o.id
        RETURNING 1
      )
      SELECT COUNT(*) as count FROM updated`
    );
    log.info(`Updated COGS for ${cogsResult[0]?.count || 0} order items`);

    // Then, update line_profit accounting for platform fees
    // For Amazon/Walmart: line_profit = line_total - line_cogs - (line_total * 0.15)
    // For others: line_profit = line_total - line_cogs
    const profitResult = await query<{ count: number }>(
      `WITH updated AS (
        UPDATE order_items oi
        SET line_profit = CASE
          WHEN s.platform IN ('amazon', 'walmart') THEN
            COALESCE(oi.line_total, 0) - COALESCE(oi.line_cogs, 0) - (COALESCE(oi.line_total, 0) * $1)
          ELSE
            COALESCE(oi.line_total, 0) - COALESCE(oi.line_cogs, 0)
        END
        FROM orders o
        JOIN stores s ON s.id = o.store_id
        WHERE oi.order_id = o.id
        RETURNING 1
      )
      SELECT COUNT(*) as count FROM updated`,
      [PLATFORM_FEE_RATE]
    );

    const itemsUpdated = parseInt(String(profitResult[0]?.count || '0'), 10);
    log.info(`Updated ${itemsUpdated} order items with platform-adjusted profit`);

    return { itemsUpdated, errors };

  } catch (error) {
    const errorMsg = `Failed to update order_items: ${error instanceof Error ? error.message : 'Unknown error'}`;
    log.error(errorMsg, error as Error);
    errors.push(errorMsg);
    return { itemsUpdated: 0, errors };
  }
}

/**
 * Generate margin summary report
 */
async function generateMarginSummary(): Promise<void> {
  log.info('Generating margin summary...');

  // Summary by platform
  const platformSummary = await query<{
    platform: string;
    order_count: number;
    total_revenue: number;
    total_platform_fees: number;
    total_cogs: number;
    total_shipping: number;
    total_margin: number;
    avg_margin_percent: number;
  }>(
    `SELECT 
      s.platform,
      COUNT(o.id) as order_count,
      SUM(COALESCE(o.total_gross, 0)) as total_revenue,
      SUM(COALESCE(o.platform_fee, 0)) as total_platform_fees,
      SUM(COALESCE(o.total_cogs, 0)) as total_cogs,
      SUM(COALESCE(o.shipping_cost_actual, 0)) as total_shipping,
      SUM(COALESCE(o.net_margin, 0)) as total_margin,
      CASE 
        WHEN SUM(COALESCE(o.total_gross, 0)) > 0 
        THEN (SUM(COALESCE(o.net_margin, 0)) / SUM(COALESCE(o.total_gross, 0)) * 100)
        ELSE 0 
      END as avg_margin_percent
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      AND o.net_margin IS NOT NULL
    GROUP BY s.platform
    ORDER BY total_revenue DESC`
  );

  console.log('\n=== MARGIN SUMMARY BY PLATFORM ===\n');
  console.log('Platform       | Orders | Revenue      | Platform Fee | COGS         | Shipping    | Net Margin   | Margin %');
  console.log('---------------|--------|--------------|--------------|--------------|-------------|--------------|----------');
  
  for (const row of platformSummary) {
    const platform = row.platform.padEnd(14);
    const orders = String(row.order_count).padStart(6);
    const revenue = `$${parseFloat(String(row.total_revenue)).toFixed(2)}`.padStart(12);
    const fees = `$${parseFloat(String(row.total_platform_fees)).toFixed(2)}`.padStart(12);
    const cogs = `$${parseFloat(String(row.total_cogs)).toFixed(2)}`.padStart(12);
    const shipping = `$${parseFloat(String(row.total_shipping)).toFixed(2)}`.padStart(11);
    const margin = `$${parseFloat(String(row.total_margin)).toFixed(2)}`.padStart(12);
    const marginPct = `${parseFloat(String(row.avg_margin_percent)).toFixed(2)}%`.padStart(9);
    
    console.log(`${platform} | ${orders} | ${revenue} | ${fees} | ${cogs} | ${shipping} | ${margin} | ${marginPct}`);
  }

  // Orders with negative margin
  const negativeMargin = await query<{ count: number; total: number }>(
    `SELECT 
      COUNT(*) as count,
      SUM(net_margin) as total
    FROM orders
    WHERE net_margin < 0
      AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`
  );

  console.log(`\n⚠️  Orders with negative margin: ${negativeMargin[0]?.count || 0}`);
  console.log(`   Total negative margin: $${parseFloat(String(negativeMargin[0]?.total || 0)).toFixed(2)}\n`);
}

/**
 * Main handler
 */
async function main(): Promise<void> {
  let syncLogId: number | null = null;

  try {
    log.info('Starting margin backfill for orders');

    // Parse command line args
    const args = process.argv.slice(2);
    const platformsOnly = args.includes('--platforms-only') || args.includes('-p');
    const force = args.includes('--force') || args.includes('-f');
    const skipItems = args.includes('--skip-items');
    const summaryOnly = args.includes('--summary');

    if (args.includes('--help') || args.includes('-h')) {
      console.log(`
Usage: npx tsx apps/backend/src/scripts/backfill-margins.ts [options]

Options:
  --platforms-only, -p  Only process Amazon and Walmart orders
  --force, -f           Re-calculate margins even if already set
  --skip-items          Skip updating order_items line_profit
  --summary             Only show summary, don't backfill
  --help, -h            Show this help message
`);
      process.exit(0);
    }

    // Load configuration (only requires NEON_DATABASE_URL)
    const config = loadDbOnlyConfig();
    initDatabase(config.databaseUrl);

    if (summaryOnly) {
      await generateMarginSummary();
      process.exit(0);
    }

    // Create sync log entry
    syncLogId = await createSyncLog('cogs_import');

    // Run margin backfill
    const result = await backfillMargins({ platformsOnly, force });

    // Update order_items unless skipped
    let itemsResult = { itemsUpdated: 0, errors: [] as string[] };
    if (!skipItems) {
      itemsResult = await updateOrderItemsProfitWithPlatformFee();
    }

    // Update sync log
    const allErrors = [...result.errors, ...itemsResult.errors];
    const status = allErrors.length === 0 ? 'success' : (result.ordersUpdated > 0 ? 'partial' : 'failed');
    await updateSyncLog(syncLogId, status, {
      ordersProcessed: result.ordersProcessed,
      ordersUpdated: result.ordersUpdated,
      itemsUpdated: itemsResult.itemsUpdated,
      errors: allErrors.length,
      errorSamples: allErrors.slice(0, 10),
    });

    // Show summary
    await generateMarginSummary();

    log.info('Margin backfill completed', {
      status,
      ordersProcessed: result.ordersProcessed,
      ordersUpdated: result.ordersUpdated,
      itemsUpdated: itemsResult.itemsUpdated,
      errors: allErrors.length,
    });

    console.log(`\n✅ Backfill completed:`);
    console.log(`   Orders processed: ${result.ordersProcessed}`);
    console.log(`   Orders updated: ${result.ordersUpdated}`);
    console.log(`   Items updated: ${itemsResult.itemsUpdated}`);
    if (allErrors.length > 0) {
      console.log(`   Errors: ${allErrors.length}`);
    }

  } catch (error) {
    log.error('Margin backfill failed', error as Error);

    if (syncLogId) {
      await updateSyncLog(syncLogId, 'failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    console.error('❌ Fatal error:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('backfill-margins.ts')) {
  main()
    .then(() => {
      process.exit(0);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

export { backfillMargins, updateOrderItemsProfitWithPlatformFee, generateMarginSummary };

