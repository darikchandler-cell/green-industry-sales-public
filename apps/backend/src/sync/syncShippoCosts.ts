/**
 * Shippo Shipping Cost Sync
 * 
 * Syncs actual shipping costs from Shippo API and updates orders.
 * Calculates shipping profit (overpaid shipping = profit).
 */

import { initDatabase, query, updateOrderShippingCost } from '../db.js';
import { loadConfig, getShippoConfig } from '../config.js';
import { getShippingCostForOrder, batchGetShippingCosts } from '../sources/shippo.js';
import { logger } from '../utils/logger.js';

interface OrderToSync {
  id: number;
  externalOrderId: string;
  orderNumber: string | null;
  totalShipping: number | null;
}

/**
 * Sync shipping costs for orders missing Shippo data
 */
export async function syncShippoCostsForOrders(
  orderIds?: number[],
  dateRange?: { from: Date; to: Date }
): Promise<{ updated: number; errors: number }> {
  const log = logger.child({ operation: 'sync_shippo_costs' });
  const config = loadConfig();
  const shippoConfig = getShippoConfig(config);
  
  if (!shippoConfig) {
    log.warn('Shippo API key not configured, skipping shipping cost sync');
    return { updated: 0, errors: 0 };
  }
  
  initDatabase(config.databaseUrl);
  
  // Build query to find orders needing Shippo data
  let sql = `
    SELECT id, external_order_id, order_number, total_shipping
    FROM orders
    WHERE shipping_cost_actual IS NULL
      AND total_shipping IS NOT NULL
      AND total_shipping > 0
  `;
  
  const params: any[] = [];
  let paramIndex = 1;
  
  if (orderIds && orderIds.length > 0) {
    sql += ` AND id = ANY($${paramIndex}::bigint[])`;
    params.push(orderIds);
    paramIndex++;
  }
  
  if (dateRange) {
    sql += ` AND placed_at >= $${paramIndex}::date AND placed_at <= $${paramIndex + 1}::date`;
    params.push(dateRange.from.toISOString().split('T')[0]);
    params.push(dateRange.to.toISOString().split('T')[0]);
    paramIndex += 2;
  }
  
  sql += ` ORDER BY placed_at DESC LIMIT 1000`; // Limit batch size
  
  const orders = await query<OrderToSync>(sql, params);
  
  if (orders.length === 0) {
    log.info('No orders need Shippo cost sync');
    return { updated: 0, errors: 0 };
  }
  
  log.info('Syncing Shippo costs', { orderCount: orders.length });
  
  let updated = 0;
  let errors = 0;
  
  // Prepare orders for batch fetch
  // Note: We'll fetch individually to handle "copy" variants properly
  const shippingCosts = new Map<string, number>();
  
  // Fetch shipping costs for each order (handles "copy" variants)
  for (const order of orders) {
    try {
      const shippingData = await getShippingCostForOrder(
        shippoConfig,
        order.externalOrderId,
        order.orderNumber || undefined
      );
      
      if (shippingData) {
        // Store by external order ID for matching
        shippingCosts.set(order.externalOrderId, shippingData.cost);
      }
    } catch (error) {
      log.warn('Failed to fetch shipping cost for order', {
        orderId: order.id,
        externalOrderId: order.externalOrderId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
  
  // Update orders with shipping costs
  for (const order of orders) {
    try {
      const actualCost = shippingCosts.get(order.externalOrderId);
      
      if (actualCost !== undefined) {
        // Calculate shipping profit
        // If customer paid more than actual cost, that's profit
        // If free shipping (total_shipping = 0), no profit
        const customerPaid = order.totalShipping || 0;
        const shippingProfit = customerPaid > actualCost 
          ? customerPaid - actualCost 
          : 0;
        
        await updateOrderShippingCost(order.id, actualCost, shippingProfit);
        updated++;
        
        log.debug('Updated shipping cost', {
          orderId: order.id,
          customerPaid,
          actualCost,
          shippingProfit,
        });
      } else {
        log.debug('No Shippo data found for order', { 
          orderId: order.id,
          externalOrderId: order.externalOrderId 
        });
      }
    } catch (error) {
      errors++;
      log.error('Failed to update shipping cost', error as Error, {
        orderId: order.id,
      });
    }
  }
  
  log.info('Shippo cost sync completed', { updated, errors, total: orders.length });
  
  return { updated, errors };
}

/**
 * Sync shipping costs for recent orders (last 30 days)
 */
export async function syncRecentShippoCosts(): Promise<{ updated: number; errors: number }> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const now = new Date();
  
  return await syncShippoCostsForOrders(undefined, {
    from: thirtyDaysAgo,
    to: now,
  });
}

