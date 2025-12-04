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
  store_id: number; // Keep as snake_case to match SQL
  external_order_id: string;
  order_number: string | null;
  total_shipping: number | null;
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
  const shippoConfig = getShippoConfig(config); // Fallback to global config if available
  
  // Note: We can proceed even without global config if store associations exist
  // The sync will use associated Shippo accounts per store
  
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
  
  // Log which stores we're processing
  const storeIds = [...new Set(orders.map(o => o.store_id))];
  log.info('Syncing Shippo costs', { 
    orderCount: orders.length,
    storeIds,
    uniqueStores: storeIds.length,
  });
  
  // Check which stores have associations
  const storesWithAssoc: number[] = [];
  for (const storeId of storeIds) {
    if (storeId) {
      const hasAssoc = await getShippoCredentialForStore(storeId);
      if (hasAssoc) {
        storesWithAssoc.push(storeId);
      }
    }
  }
  log.info('Stores with Shippo associations', { 
    storesWithAssoc,
    storesWithoutAssoc: storeIds.filter(id => id && !storesWithAssoc.includes(id)),
  });
  
  let updated = 0;
  let errors = 0;
  
  // Cache for Shippo credentials per store
  const shippoConfigCache = new Map<number, { config: ShippoConfig; credentialId: number }>();
  
  // Helper function to get Shippo config for a store
  async function getShippoConfigForStore(storeId: number): Promise<{ config: ShippoConfig; credentialId: number } | null> {
    // Check cache first
    if (shippoConfigCache.has(storeId)) {
      const cached = shippoConfigCache.get(storeId)!;
      log.debug('Using cached Shippo config for store', { storeId, credentialId: cached.credentialId });
      return cached;
    }
    
    // Get Shippo credential ID for this store
    const credentialId = await getShippoCredentialForStore(storeId);
    
    log.debug('Checking Shippo config for store', { 
      operation: 'get_shippo_config',
      storeId,
      hasCredentialId: !!credentialId,
      credentialId: credentialId || null,
    });
    
    if (!credentialId) {
      // No association found, fall back to global config if available
      if (shippoConfig) {
        log.debug('No Shippo association for store, using global config', { storeId });
        // Return a special marker to use global config (credentialId will be null)
        return {
          config: shippoConfig,
          credentialId: 0, // 0 indicates global config
        };
      }
      log.debug('No Shippo config available for store (no association and no global config)', { storeId });
      return null;
    }
    
    log.info('Found Shippo association for store', { storeId, credentialId });
    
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
      
      log.debug('Decrypting Shippo credential', { credentialId, storeId });
      const decrypted = await decryptCredentials(credential[0].encrypted_data);
      const apiKey = decrypted.apiKey as string;
      
      if (!apiKey) {
        log.warn('Shippo credential missing API key', { credentialId, storeId, decryptedKeys: Object.keys(decrypted) });
        return null;
      }
      
      log.debug('Successfully loaded Shippo credential', { credentialId, storeId, hasApiKey: !!apiKey });
      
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
      const storeShippoConfig = await getShippoConfigForStore(order.store_id);
      const configToUse = storeShippoConfig?.config || shippoConfig;
      
      if (!configToUse) {
        log.debug('No Shippo config available for order', {
          orderId: order.id,
          storeId: order.store_id,
        });
        continue;
      }
      
      const shippingData = await getShippingCostForOrder(
        configToUse,
        order.external_order_id,
        order.order_number || undefined
      );
      
      if (shippingData) {
        // Calculate shipping profit (only for outbound shipping)
        // If customer paid more than actual cost, that's profit
        // If free shipping (total_shipping = 0), no profit
        const customerPaid = order.total_shipping || 0;
        const shippingProfit = customerPaid > shippingData.outboundCost 
          ? customerPaid - shippingData.outboundCost 
          : 0;
        
        // Combine all tracking numbers (outbound and return) for storage
        const allTrackingNumbers = [
          ...(shippingData.outboundTrackingNumbers || []),
          ...(shippingData.returnTrackingNumbers || [])
        ];
        
        // Update order with shipping cost, return cost, credential ID, and tracking numbers
        // Use null for credentialId if it's 0 (global config)
        const credentialIdToStore = storeShippoConfig?.credentialId && storeShippoConfig.credentialId > 0
          ? storeShippoConfig.credentialId
          : null;
        
        await updateOrderShippingCost(
          order.id,
          shippingData.outboundCost,
          shippingProfit,
          credentialIdToStore,
          allTrackingNumbers.length > 0 ? allTrackingNumbers : null,
          shippingData.returnCost || null
        );
        
        updated++;
        
        log.info('Updated shipping costs', {
          orderId: order.id,
          storeId: order.store_id,
          customerPaid,
          outboundCost: shippingData.outboundCost,
          returnCost: shippingData.returnCost,
          shippingProfit,
          credentialId: credentialIdToStore,
          outboundTrackingCount: shippingData.outboundTrackingNumbers?.length || 0,
          returnTrackingCount: shippingData.returnTrackingNumbers?.length || 0,
          usingGlobalConfig: storeShippoConfig?.credentialId === 0,
        });
      } else {
        log.debug('No Shippo data found for order', { 
          orderId: order.id,
          externalOrderId: order.external_order_id,
          storeId: order.store_id,
        });
      }
    } catch (error) {
      errors++;
      log.error('Failed to sync shipping cost for order', error as Error, {
        orderId: order.id,
        storeId: order.store_id,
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

