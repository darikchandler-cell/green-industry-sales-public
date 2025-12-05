/**
 * Backfill Shipping Costs Script
 * 
 * This script backfills shipping costs (both outbound and return) for existing orders
 * that don't have shipping_cost_actual set. It will:
 * 1. Find orders without shipping_cost_actual
 * 2. Attempt to fetch shipping data from Shippo
 * 3. Update orders with shipping costs and tracking numbers
 * 
 * Usage: npx tsx src/scripts/backfill-shipping-costs.ts [--all] [--limit=N]
 */

import 'dotenv/config';
import { initDatabase, query } from '../db.js';
import { syncShippoCostsForOrders } from '../sync/syncShippoCosts.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ script: 'backfill-shipping-costs' });

async function backfillShippingCosts(options: { all?: boolean; limit?: number }) {
  // Only need database URL for this script
  // Set dummy email config since syncShippoCostsForOrders requires it (but doesn't use it)
  if (!process.env.ALERT_EMAIL_FROM) {
    process.env.ALERT_EMAIL_FROM = 'noreply@example.com';
  }
  if (!process.env.ALERT_EMAIL_TO) {
    process.env.ALERT_EMAIL_TO = 'noreply@example.com';
  }
  if (!process.env.SUMMARY_EMAIL_TO) {
    process.env.SUMMARY_EMAIL_TO = 'noreply@example.com';
  }
  
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('NEON_DATABASE_URL environment variable is required');
  }
  initDatabase(databaseUrl);
  
  log.info('Starting shipping costs backfill', { options });
  
  try {
    // Find orders that need shipping cost backfill
    // Only include orders that have total_shipping > 0 (customer paid shipping)
    // and don't have shipping_cost_actual set yet
    let querySQL = `
      SELECT id, store_id, external_order_id, order_number, placed_at
      FROM orders
      WHERE shipping_cost_actual IS NULL
        AND total_shipping > 0
        AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
    `;
    
    const queryParams: any[] = [];
    
    if (!options.all) {
      // Default: only backfill orders from last 90 days
      querySQL += ` AND placed_at >= NOW() - INTERVAL '90 days'`;
    }
    
    querySQL += ` ORDER BY placed_at DESC`;
    
    if (options.limit) {
      querySQL += ` LIMIT $${queryParams.length + 1}`;
      queryParams.push(options.limit);
    }
    
    const ordersToBackfill = await query<{
      id: number;
      store_id: number;
      external_order_id: string;
      order_number: string | null;
      placed_at: Date;
    }>(querySQL, queryParams);
    
    log.info('Found orders to backfill', { 
      count: ordersToBackfill.length,
      all: options.all,
      limit: options.limit 
    });
    
    if (ordersToBackfill.length === 0) {
      log.info('No orders found that need backfilling');
      return;
    }
    
    // Show summary by store
    const byStore = new Map<number, number>();
    for (const order of ordersToBackfill) {
      byStore.set(order.store_id, (byStore.get(order.store_id) || 0) + 1);
    }
    
    log.info('Orders by store', {
      stores: Array.from(byStore.entries()).map(([storeId, count]) => ({
        storeId,
        count,
      })),
    });
    
    // Extract order IDs
    const orderIds = ordersToBackfill.map(o => o.id);
    
    // Run the sync
    log.info('Starting Shippo sync for backfill', { orderCount: orderIds.length });
    const result = await syncShippoCostsForOrders(orderIds);
    
    log.info('Backfill completed', {
      totalOrders: ordersToBackfill.length,
      updated: result.updated,
      errors: result.errors,
      successRate: ordersToBackfill.length > 0 
        ? ((result.updated / ordersToBackfill.length) * 100).toFixed(1) + '%'
        : 'N/A',
    });
    
    // Show summary of what was updated
    if (result.updated > 0) {
      const updatedOrders = await query<{
        id: number;
        shipping_cost_actual: number | null;
        return_cost: number | null;
        tracking_count: number;
      }>(
        `SELECT 
          o.id,
          o.shipping_cost_actual,
          o.return_cost,
          COUNT(otn.id) as tracking_count
        FROM orders o
        LEFT JOIN order_tracking_numbers otn ON otn.order_id = o.id
        WHERE o.id = ANY($1)
          AND o.shipping_cost_actual IS NOT NULL
        GROUP BY o.id, o.shipping_cost_actual, o.return_cost
        ORDER BY o.id DESC
        LIMIT 10`,
        [orderIds]
      );
      
      log.info('Sample of updated orders', {
        sample: updatedOrders.map(o => ({
          orderId: o.id,
          shippingCost: o.shipping_cost_actual,
          returnCost: o.return_cost,
          trackingNumbers: o.tracking_count,
        })),
      });
    }
    
  } catch (error) {
    log.error('Backfill failed', error as Error);
    throw error;
  }
}

// Parse command line arguments
const args = process.argv.slice(2);
const options: { all?: boolean; limit?: number } = {};

for (const arg of args) {
  if (arg === '--all') {
    options.all = true;
  } else if (arg.startsWith('--limit=')) {
    const limit = parseInt(arg.split('=')[1]);
    if (!isNaN(limit)) {
      options.limit = limit;
    }
  }
}

backfillShippingCosts(options)
  .then(() => {
    log.info('Backfill script completed');
    process.exit(0);
  })
  .catch((error) => {
    log.error('Backfill script failed', error as Error);
    process.exit(1);
  });

