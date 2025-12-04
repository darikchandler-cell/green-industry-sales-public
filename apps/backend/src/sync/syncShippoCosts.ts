/**
 * Shippo Shipping Cost Sync
 * 
 * Syncs actual shipping costs from Shippo API and updates orders.
 * Calculates shipping profit (overpaid shipping = profit).
 */

import { initDatabase, query, updateOrderShippingCost, getShippoCredentialForStore } from '../db.js';
import { loadConfig, getShippoConfig } from '../config.js';
import { getShippingCostForOrder, batchGetShippingCosts, type ShippoConfig } from '../sources/shippo.js';
import { logger } from '../utils/logger.js';
import { decryptCredentials } from '../utils/encryption.js';

interface OrderToSync {
  id: number;
  storeId: number;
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
    SELECT id, store_id, external_order_id, order_number, total_shipping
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
  
  // Cache for Shippo credentials per store
  const shippoConfigCache = new Map<number, { config: ShippoConfig; credentialId: number }>();
  
  // Helper function to get Shippo config for a store
  async function getShippoConfigForStore(storeId: number): Promise<{ config: ShippoConfig; credentialId: number } | null> {
    // Check cache first
    if (shippoConfigCache.has(storeId)) {
      return shippoConfigCache.get(storeId)!;
    }
    
    // Get Shippo credential ID for this store
    const credentialId = await getShippoCredentialForStore(storeId);
    
    if (!credentialId) {
      // No association found, fall back to global config if available
      if (shippoConfig) {
        log.debug('No Shippo association for store, using global config', { storeId });
        return null; // Will use global config
      }
      return null;
    }
    
    // Fetch and decrypt credential
    try {
      const credential = await query<{
        id: number;
        encrypted_data: string;
      }>(
        `SELECT id, encrypted_data
         FROM credentials
         WHERE id = $1 AND provider_type = 'shippo' AND is_active = true`,
        [credentialId]
      );
      
      if (credential.length === 0) {
        log.warn('Shippo credential not found or inactive', { credentialId, storeId });
        return null;
      }
      
      const decrypted = await decryptCredentials(credential[0].encrypted_data);
      const apiKey = decrypted.apiKey as string;
      
      if (!apiKey) {
        log.warn('Shippo credential missing API key', { credentialId, storeId });
        return null;
      }
      
      const storeConfig = {
        config: { apiKey },
        credentialId: credential[0].id,
      };
      
      // Cache it
      shippoConfigCache.set(storeId, storeConfig);
      
      return storeConfig;
    } catch (error) {
      log.error('Failed to load Shippo credential', error as Error, { credentialId, storeId });
      return null;
    }
  }
  
  // Fetch shipping costs for each order (handles "copy" variants)
  for (const order of orders) {
    try {
      // Get Shippo config for this store
      const storeShippoConfig = await getShippoConfigForStore(order.storeId);
      const configToUse = storeShippoConfig?.config || shippoConfig;
      
      if (!configToUse) {
        log.debug('No Shippo config available for order', {
          orderId: order.id,
          storeId: order.storeId,
        });
        continue;
      }
      
      const shippingData = await getShippingCostForOrder(
        configToUse,
        order.externalOrderId,
        order.orderNumber || undefined
      );
      
      if (shippingData) {
        // Calculate shipping profit
        // If customer paid more than actual cost, that's profit
        // If free shipping (total_shipping = 0), no profit
        const customerPaid = order.totalShipping || 0;
        const shippingProfit = customerPaid > shippingData.cost 
          ? customerPaid - shippingData.cost 
          : 0;
        
        // Update order with shipping cost, credential ID, and tracking number
        await updateOrderShippingCost(
          order.id,
          shippingData.cost,
          shippingProfit,
          storeShippoConfig?.credentialId || null,
          shippingData.trackingNumber || null
        );
        
        updated++;
        
        log.debug('Updated shipping cost', {
          orderId: order.id,
          storeId: order.storeId,
          customerPaid,
          actualCost: shippingData.cost,
          shippingProfit,
          credentialId: storeShippoConfig?.credentialId,
          trackingNumber: shippingData.trackingNumber,
        });
      } else {
        log.debug('No Shippo data found for order', { 
          orderId: order.id,
          externalOrderId: order.externalOrderId,
          storeId: order.storeId,
        });
      }
    } catch (error) {
      errors++;
      log.error('Failed to sync shipping cost for order', error as Error, {
        orderId: order.id,
        storeId: order.storeId,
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

