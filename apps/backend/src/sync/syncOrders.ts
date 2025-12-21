/**
 * Order Synchronization
 * 
 * Syncs orders from all configured stores into the database.
 * Ensures all essential sales data is captured: order ID, date, customer, location, items with titles/quantities.
 */

import { initDatabase, upsertStore, getStoreByCode, upsertOrder, replaceOrderItems, 
         getSyncCheckpoint, updateSyncCheckpoint, upsertSKUCatalog, upsertSKUAlias } from '../db.js';
import { findOrCreateCustomer, updateCustomerStats } from '../db/customers.js';
import { normalizeSku } from '../skuNormalization.js';
import { fetchOrders as fetchWooOrders } from '../sources/woocommerce.js';
import { fetchOrders as fetchShopifyOrders } from '../sources/shopify.js';
import { fetchOrders as fetchAmazonOrders } from '../sources/amazon.js';
import { fetchOrders as fetchWalmartOrders } from '../sources/walmart.js';
import { logger } from '../utils/logger.js';
import { SyncError, DatabaseError } from '../utils/errors.js';
import { retryWithBackoff, CircuitBreaker } from '../utils/errorRecovery.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';
import type { Config, StoreWooConfig, StoreShopifyConfig, StoreAmazonConfig, StoreWalmartConfig } from '../config.js';
import type { SyncSummary } from '../models.js';

// Circuit breakers per platform to prevent cascading failures
const circuitBreakers = new Map<string, CircuitBreaker>();
function getCircuitBreaker(platform: string): CircuitBreaker {
  if (!circuitBreakers.has(platform)) {
    circuitBreakers.set(platform, new CircuitBreaker(5, 60000, `${platform}-sync`));
  }
  return circuitBreakers.get(platform)!;
}

async function syncWooStore(
  store: StoreWooConfig,
  config: Config
): Promise<SyncSummary> {
  const log = logger.child({ store: store.code, platform: 'woocommerce' });
  const circuitBreaker = getCircuitBreaker('woocommerce');
  const startTime = Date.now();
  
  try {
    // Get or create store record
    let storeRecord = await getStoreByCode('woocommerce', store.code);
    if (!storeRecord) {
      const storeId = await upsertStore('woocommerce', store.code, store.name);
      storeRecord = await getStoreByCode('woocommerce', store.code);
      if (!storeRecord) {
        throw new DatabaseError('Failed to create store record');
      }
    }
    
    // Get last sync checkpoint
    const lastSynced = await getSyncCheckpoint(storeRecord.id);
    const since = lastSynced || undefined;
    
    log.info('Fetching orders', { since: since?.toISOString() });
    
    // Fetch orders with circuit breaker and retry
    const ordersData = await circuitBreaker.execute(() =>
      retryWithBackoff(
        () => fetchWooOrders(store, since, undefined),
        { maxRetries: 3, baseDelay: 2000 },
        { store: store.code, platform: 'woocommerce' }
      )
    );
    
    let ordersProcessed = 0;
    let itemsProcessed = 0;
    const errors: string[] = [];
    let latestDate = since || new Date(0);
    
    for (const { order, items } of ordersData) {
      try {
        // Normalize SKUs and ensure catalog entries exist BEFORE inserting order items
        for (const item of items) {
          const normalized = normalizeSku(item.rawSku);
          
          // Always ensure we have a normalized SKU (use raw if normalization fails)
          item.normalizedSku = normalized || item.rawSku || '';
          
          // Ensure catalog entry exists - this is critical for foreign key constraint
          if (item.normalizedSku) {
            // Upsert SKU catalog - MUST happen before inserting order items
            await upsertSKUCatalog(item.normalizedSku, item.rawSku, item.title || null, null);
            // Upsert alias
            if (normalized && normalized !== item.rawSku) {
              await upsertSKUAlias(item.rawSku, normalized);
            }
          }
        }
        
        // Find or create customer
        let customerId: number | null = null;
        if (order.customerEmail || order.customerName || order.customerPhone) {
          const nameParts = order.customerName?.split(' ') || [];
          const firstName = nameParts[0] || null;
          const lastName = nameParts.slice(1).join(' ') || null;
          
          customerId = await findOrCreateCustomer({
            email: order.customerEmail,
            phone: order.customerPhone || null,
            firstName,
            lastName,
            shippingCountry: order.shippingCountry,
            shippingState: order.shippingState,
            shippingCity: order.shippingCity,
            shippingPostcode: order.shippingPostcode,
          });
        }
        
        // Upsert order with retry
        order.storeId = storeRecord.id;
        order.customerId = customerId;
        // Initialize shipping fields (will be updated by Shippo sync)
        order.shippingCostActual = null;
        order.shippingProfit = null;
        // Calculate payment processing fee (2.9% + $0.30 for WooCommerce)
        const revenue = order.totalGross || 0;
        order.paymentProcessingFee = (revenue * 0.029) + 0.30;
        // Normalize phone before storing
        const { normalizePhone } = await import('../utils/phoneNormalization.js');
        order.customerPhone = normalizePhone(order.customerPhone) || order.customerPhone;
        
        const orderId = await retryWithBackoff(
          () => upsertOrder(order),
          { maxRetries: 2, baseDelay: 1000 },
          { orderId: order.externalOrderId, store: store.code }
        );
        
        // Replace order items with retry
        await retryWithBackoff(
          () => replaceOrderItems(orderId, items),
          { maxRetries: 2, baseDelay: 1000 },
          { orderId, itemCount: items.length }
        );
        
        // Update customer stats only for paid orders
        const paidStatuses = ['completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid'];
        if (customerId && order.totalGross && order.status && paidStatuses.includes(order.status.toLowerCase())) {
          await retryWithBackoff(
            () => updateCustomerStats(customerId, order.placedAt, order.totalGross!),
            { maxRetries: 2, baseDelay: 500 },
            { customerId }
          );
        }
        
        ordersProcessed++;
        itemsProcessed += items.length;
        
        if (order.placedAt > latestDate) {
          latestDate = order.placedAt;
        }
      } catch (error) {
        const errorMsg = `Failed to process order ${order.externalOrderId}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
        
        // If too many errors, stop processing to prevent cascade
        if (errors.length > 10) {
          log.error('Too many errors, stopping sync to prevent cascade', error as Error, {
            storeCode: store.code,
            errorCount: errors.length,
          });
          break;
        }
      }
    }
    
    // Update checkpoint with retry - always update to advance checkpoint even if no orders found
    // This prevents getting stuck on the same date when sync runs but finds 0 orders
    const checkpointDate = ordersProcessed > 0 
      ? latestDate 
      : (since || new Date(Date.now() - 60000)); // Use current time (minus 1 min) if no orders and no since date
    
    await retryWithBackoff(
      () => updateSyncCheckpoint(storeRecord.id, checkpointDate),
      { maxRetries: 3, baseDelay: 1000 },
      { storeId: storeRecord.id }
    );
    
    const durationSeconds = (Date.now() - startTime) / 1000;
    log.info('Sync completed', { ordersProcessed, itemsProcessed, errors: errors.length, durationSeconds });
    
    // Track metrics in CloudWatch
    try {
      const { trackSyncMetrics } = await import('../monitoring/cloudwatch.js');
      await trackSyncMetrics('woocommerce', store.code, ordersProcessed, itemsProcessed, errors.length, durationSeconds);
    } catch {
      // Ignore CloudWatch failures
    }
    
    return {
      storeCode: store.code,
      storeName: store.name,
      platform: 'woocommerce',
      ordersProcessed,
      itemsProcessed,
      errors,
      success: errors.length === 0,
    };
  } catch (error) {
    log.error('Store sync failed', error as Error);
    
    // Alert on complete failure
    try {
      const { sendCriticalAlert } = await import('../monitoring/alerts.js');
      await sendCriticalAlert(
        `WooCommerce Sync Failed: ${store.name}`,
        `Complete sync failure for ${store.name}. No orders were processed.`,
        [
          { label: 'Store', value: store.name },
          { label: 'Code', value: store.code },
          { label: 'Error', value: error instanceof Error ? error.message : 'Unknown error' },
        ]
      );
    } catch {
      // Ignore alert failures
    }
    
    throw new SyncError(
      `Failed to sync WooCommerce store ${store.code}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      store.code,
      error as Error
    );
  }
}

async function syncShopifyStore(
  store: StoreShopifyConfig,
  config: Config
): Promise<SyncSummary> {
  const log = logger.child({ store: store.code, platform: 'shopify' });
  
  try {
    let storeRecord = await getStoreByCode('shopify', store.code);
    if (!storeRecord) {
      await upsertStore('shopify', store.code, store.name);
      storeRecord = await getStoreByCode('shopify', store.code);
      if (!storeRecord) {
        throw new DatabaseError('Failed to create store record');
      }
    }
    
    const lastSynced = await getSyncCheckpoint(storeRecord.id);
    const since = lastSynced || undefined;
    
    const ordersData = await fetchShopifyOrders(store, since, undefined);
    
    let ordersProcessed = 0;
    let itemsProcessed = 0;
    const errors: string[] = [];
    let latestDate = since || new Date(0);
    
    for (const { order, items } of ordersData) {
      try {
        for (const item of items) {
          const normalized = normalizeSku(item.rawSku);
          
          // Always ensure we have a normalized SKU (use raw if normalization fails)
          item.normalizedSku = normalized || item.rawSku || '';
          
          // Ensure catalog entry exists - this is critical for foreign key constraint
          if (item.normalizedSku) {
            await upsertSKUCatalog(item.normalizedSku, item.rawSku, item.title || null, null);
            if (normalized && normalized !== item.rawSku) {
              await upsertSKUAlias(item.rawSku, normalized);
            }
          }
        }
        
        // Find or create customer
        let customerId: number | null = null;
        if (order.customerEmail || order.customerName || order.customerPhone) {
          const nameParts = order.customerName?.split(' ') || [];
          const firstName = nameParts[0] || null;
          const lastName = nameParts.slice(1).join(' ') || null;
          
          customerId = await findOrCreateCustomer({
            email: order.customerEmail,
            phone: order.customerPhone || null,
            firstName,
            lastName,
            shippingCountry: order.shippingCountry,
            shippingState: order.shippingState,
            shippingCity: order.shippingCity,
            shippingPostcode: order.shippingPostcode,
          });
        }
        
        order.storeId = storeRecord.id;
        order.customerId = customerId;
        order.shippingCostActual = null;
        order.shippingProfit = null;
        
        // Calculate payment processing fee (2.9% + $0.30 for Stripe/PayPal)
        // Note: Shopify Payments API returns $0 when using third-party processors,
        // so we use estimated fees for all Shopify orders
        const revenue = order.totalGross || 0;
        order.paymentProcessingFee = (revenue * 0.029) + 0.30;
        
        // Normalize phone before storing
        const { normalizePhone } = await import('../utils/phoneNormalization.js');
        order.customerPhone = normalizePhone(order.customerPhone) || order.customerPhone;
        
        const orderId = await upsertOrder(order);
        await replaceOrderItems(orderId, items);
        
        ordersProcessed++;
        itemsProcessed += items.length;
        
        if (order.placedAt > latestDate) {
          latestDate = order.placedAt;
        }
      } catch (error) {
        const errorMsg = `Failed to process order ${order.externalOrderId}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
      }
    }
    
    // Always update checkpoint to advance even if no orders found
    const checkpointDate = ordersProcessed > 0 
      ? latestDate 
      : (since || new Date(Date.now() - 60000)); // Use current time (minus 1 min) if no orders and no since date
    
    await updateSyncCheckpoint(storeRecord.id, checkpointDate);
    
    log.info('Sync completed', { ordersProcessed, itemsProcessed, errors: errors.length });
    
    return {
      storeCode: store.code,
      storeName: store.name,
      platform: 'shopify',
      ordersProcessed,
      itemsProcessed,
      errors,
      success: errors.length === 0,
    };
  } catch (error) {
    log.error('Store sync failed', error as Error);
    throw new SyncError(
      `Failed to sync Shopify store ${store.code}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      store.code,
      error as Error
    );
  }
}

async function syncAmazonStore(
  store: StoreAmazonConfig,
  config: Config
): Promise<SyncSummary> {
  const log = logger.child({ store: store.code, platform: 'amazon' });
  
  try {
    let storeRecord = await getStoreByCode('amazon', store.code);
    if (!storeRecord) {
      await upsertStore('amazon', store.code, store.name);
      storeRecord = await getStoreByCode('amazon', store.code);
      if (!storeRecord) {
        throw new DatabaseError('Failed to create store record');
      }
    }
    
    const lastSynced = await getSyncCheckpoint(storeRecord.id);
    const since = lastSynced || undefined;
    
    const ordersData = await fetchAmazonOrders(store, since, undefined);
    
    let ordersProcessed = 0;
    let itemsProcessed = 0;
    const errors: string[] = [];
    let latestDate = since || new Date(0);
    
    for (const { order, items } of ordersData) {
      try {
        for (const item of items) {
          const normalized = normalizeSku(item.rawSku);
          
          // Always ensure we have a normalized SKU (use raw if normalization fails)
          item.normalizedSku = normalized || item.rawSku || '';
          
          // Ensure catalog entry exists - this is critical for foreign key constraint
          if (item.normalizedSku) {
            await upsertSKUCatalog(item.normalizedSku, item.rawSku, item.title || null, null);
            if (normalized && normalized !== item.rawSku) {
              await upsertSKUAlias(item.rawSku, normalized);
            }
          }
        }
        
        // Find or create customer
        let customerId: number | null = null;
        if (order.customerEmail || order.customerName || order.customerPhone) {
          const nameParts = order.customerName?.split(' ') || [];
          const firstName = nameParts[0] || null;
          const lastName = nameParts.slice(1).join(' ') || null;
          
          customerId = await findOrCreateCustomer({
            email: order.customerEmail,
            phone: order.customerPhone || null,
            firstName,
            lastName,
            shippingCountry: order.shippingCountry,
            shippingState: order.shippingState,
            shippingCity: order.shippingCity,
            shippingPostcode: order.shippingPostcode,
          });
        }
        
        order.storeId = storeRecord.id;
        order.customerId = customerId;
        order.shippingCostActual = null;
        order.shippingProfit = null;
        // Normalize phone before storing
        const { normalizePhone } = await import('../utils/phoneNormalization.js');
        order.customerPhone = normalizePhone(order.customerPhone) || order.customerPhone;
        
        const orderId = await upsertOrder(order);
        await replaceOrderItems(orderId, items);
        
        ordersProcessed++;
        itemsProcessed += items.length;
        
        if (order.placedAt > latestDate) {
          latestDate = order.placedAt;
        }
      } catch (error) {
        const errorMsg = `Failed to process order ${order.externalOrderId}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
      }
    }
    
    // Always update checkpoint to advance even if no orders found
    const checkpointDate = ordersProcessed > 0 
      ? latestDate 
      : (since || new Date(Date.now() - 60000)); // Use current time (minus 1 min) if no orders and no since date
    
    await updateSyncCheckpoint(storeRecord.id, checkpointDate);
    
    log.info('Sync completed', { ordersProcessed, itemsProcessed, errors: errors.length });
    
    return {
      storeCode: store.code,
      storeName: store.name,
      platform: 'amazon',
      ordersProcessed,
      itemsProcessed,
      errors,
      success: errors.length === 0,
    };
  } catch (error) {
    log.error('Store sync failed', error as Error);
    throw new SyncError(
      `Failed to sync Amazon store ${store.code}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      store.code,
      error as Error
    );
  }
}

async function syncWalmartStore(
  store: StoreWalmartConfig,
  config: Config
): Promise<SyncSummary> {
  const log = logger.child({ store: store.code, platform: 'walmart' });
  const circuitBreaker = getCircuitBreaker('walmart');
  
  try {
    let storeRecord = await getStoreByCode('walmart', store.code);
    if (!storeRecord) {
      await upsertStore('walmart', store.code, store.name);
      storeRecord = await getStoreByCode('walmart', store.code);
      if (!storeRecord) {
        throw new DatabaseError('Failed to create store record');
      }
    }
    
    const lastSynced = await getSyncCheckpoint(storeRecord.id);
    const since = lastSynced || undefined;
    
    // Use circuit breaker and retry for API calls
    const ordersData = await circuitBreaker.execute(() =>
      retryWithBackoff(
        () => fetchWalmartOrders(store, since, undefined),
        { maxRetries: 3, baseDelay: 2000 },
        { store: store.code, platform: 'walmart' }
      )
    );
    
    let ordersProcessed = 0;
    let itemsProcessed = 0;
    const errors: string[] = [];
    let latestDate = since || new Date(0);
    
    for (const { order, items } of ordersData) {
      try {
        for (const item of items) {
          const normalized = normalizeSku(item.rawSku);
          
          // Always ensure we have a normalized SKU (use raw if normalization fails)
          item.normalizedSku = normalized || item.rawSku || '';
          
          // Ensure catalog entry exists - this is critical for foreign key constraint
          if (item.normalizedSku) {
            await upsertSKUCatalog(item.normalizedSku, item.rawSku, item.title || null, null);
            if (normalized && normalized !== item.rawSku) {
              await upsertSKUAlias(item.rawSku, normalized);
            }
          }
        }
        
        // Find or create customer
        let customerId: number | null = null;
        if (order.customerEmail || order.customerName || order.customerPhone) {
          const nameParts = order.customerName?.split(' ') || [];
          const firstName = nameParts[0] || null;
          const lastName = nameParts.slice(1).join(' ') || null;
          
          customerId = await findOrCreateCustomer({
            email: order.customerEmail,
            phone: order.customerPhone || null,
            firstName,
            lastName,
            shippingCountry: order.shippingCountry,
            shippingState: order.shippingState,
            shippingCity: order.shippingCity,
            shippingPostcode: order.shippingPostcode,
          });
        }
        
        order.storeId = storeRecord.id;
        order.customerId = customerId;
        order.shippingCostActual = null;
        order.shippingProfit = null;
        // Normalize phone before storing
        const { normalizePhone } = await import('../utils/phoneNormalization.js');
        order.customerPhone = normalizePhone(order.customerPhone) || order.customerPhone;
        
        const orderId = await upsertOrder(order);
        await replaceOrderItems(orderId, items);
        
        ordersProcessed++;
        itemsProcessed += items.length;
        
        if (order.placedAt > latestDate) {
          latestDate = order.placedAt;
        }
      } catch (error) {
        const errorMsg = `Failed to process order ${order.externalOrderId}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
      }
    }
    
    // Always update checkpoint to advance even if no orders found
    const checkpointDate = ordersProcessed > 0 
      ? latestDate 
      : (since || new Date(Date.now() - 60000)); // Use current time (minus 1 min) if no orders and no since date
    
    await updateSyncCheckpoint(storeRecord.id, checkpointDate);
    
    log.info('Sync completed', { ordersProcessed, itemsProcessed, errors: errors.length });
    
    return {
      storeCode: store.code,
      storeName: store.name,
      platform: 'walmart',
      ordersProcessed,
      itemsProcessed,
      errors,
      success: errors.length === 0,
    };
  } catch (error) {
    log.error('Store sync failed', error as Error);
    throw new SyncError(
      `Failed to sync Walmart store ${store.code}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      store.code,
      error as Error
    );
  }
}

export async function syncAllStores(config: Config, useDatabaseCredentials: boolean = true): Promise<SyncSummary[]> {
  // Initialize database
  initDatabase(config.databaseUrl);
  
  const summaries: SyncSummary[] = [];
  
  // Load credentials from database if requested, otherwise use config
  let wooStores: StoreWooConfig[] = [];
  let shopifyStores: StoreShopifyConfig[] = [];
  let amazonStores: StoreAmazonConfig[] = [];
  let walmartStores: StoreWalmartConfig[] = [];
  
  if (useDatabaseCredentials) {
    try {
      const dbCredentials = await loadCredentialsFromDB();
      wooStores = dbCredentials.wooStores;
      shopifyStores = dbCredentials.shopifyStores;
      amazonStores = dbCredentials.amazonStores;
      walmartStores = dbCredentials.walmartStores;
      logger.info('Using credentials from database', {
        woo: wooStores.length,
        shopify: shopifyStores.length,
        amazon: amazonStores.length,
        walmart: walmartStores.length,
      });
    } catch (error) {
      logger.error('Failed to load credentials from database, falling back to config', error as Error);
      // Fall back to config
      wooStores = config.wooStores;
      shopifyStores = config.shopifyStores;
      amazonStores = config.amazonStores;
      walmartStores = config.walmartStores;
    }
  } else {
    // Use config credentials
    wooStores = config.wooStores;
    shopifyStores = config.shopifyStores;
    amazonStores = config.amazonStores;
    walmartStores = config.walmartStores;
  }
  
  // Sync WooCommerce stores
  for (const store of wooStores) {
    try {
      const summary = await syncWooStore(store, config);
      summaries.push(summary);
    } catch (error) {
      summaries.push({
        storeCode: store.code,
        storeName: store.name,
        platform: 'woocommerce',
        ordersProcessed: 0,
        itemsProcessed: 0,
        errors: [error instanceof Error ? error.message : 'Unknown error'],
        success: false,
      });
    }
  }
  
  // Sync Shopify stores
  for (const store of shopifyStores) {
    try {
      const summary = await syncShopifyStore(store, config);
      summaries.push(summary);
    } catch (error) {
      summaries.push({
        storeCode: store.code,
        storeName: store.name,
        platform: 'shopify',
        ordersProcessed: 0,
        itemsProcessed: 0,
        errors: [error instanceof Error ? error.message : 'Unknown error'],
        success: false,
      });
    }
  }
  
  // Sync Amazon stores
  for (const store of amazonStores) {
    try {
      const summary = await syncAmazonStore(store, config);
      summaries.push(summary);
    } catch (error) {
      summaries.push({
        storeCode: store.code,
        storeName: store.name,
        platform: 'amazon',
        ordersProcessed: 0,
        itemsProcessed: 0,
        errors: [error instanceof Error ? error.message : 'Unknown error'],
        success: false,
      });
    }
  }
  
  // Sync Walmart stores
  for (const store of walmartStores) {
    try {
      const summary = await syncWalmartStore(store, config);
      summaries.push(summary);
    } catch (error) {
      summaries.push({
        storeCode: store.code,
        storeName: store.name,
        platform: 'walmart',
        ordersProcessed: 0,
        itemsProcessed: 0,
        errors: [error instanceof Error ? error.message : 'Unknown error'],
        success: false,
      });
    }
  }
  
  return summaries;
}

