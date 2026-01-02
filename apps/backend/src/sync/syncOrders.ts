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
import type { SyncSummary, Order, OrderItem } from '../models.js';

// Circuit breakers per platform to prevent cascading failures
const circuitBreakers = new Map<string, CircuitBreaker>();
function getCircuitBreaker(platform: string): CircuitBreaker {
  if (!circuitBreakers.has(platform)) {
    circuitBreakers.set(platform, new CircuitBreaker(5, 60000, `${platform}-sync`));
  }
  return circuitBreakers.get(platform)!;
}

/**
 * Calculate checkpoint date ensuring it's not ahead of latest order date
 * This prevents missed orders by ensuring checkpoint is always <= latest order date
 */
function calculateCheckpointDate(
  ordersProcessed: number,
  latestDate: Date,
  since: Date | null | undefined,
  storeCode: string,
  log: ReturnType<typeof logger.child>
): Date {
  let checkpointDate: Date;
  
  if (ordersProcessed > 0) {
    // If we processed orders, use the latest order date
    checkpointDate = latestDate;
  } else if (since) {
    // If we have a since date but no orders, use since date (don't advance)
    checkpointDate = since;
  } else {
    // No orders and no since date - use current time but log a warning
    checkpointDate = new Date();
    log.warn('No orders found and no previous checkpoint, setting checkpoint to current time', {
      store: storeCode,
      checkpointDate: checkpointDate.toISOString(),
    });
  }
  
  // Validate checkpoint is not ahead of latest order (safety check)
  if (ordersProcessed > 0 && checkpointDate > latestDate) {
    log.warn('Checkpoint date is ahead of latest order date, adjusting to latest order date', {
      store: storeCode,
      checkpointDate: checkpointDate.toISOString(),
      latestOrderDate: latestDate.toISOString(),
    });
    checkpointDate = latestDate;
  }
  
  return checkpointDate;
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
      log.info('Store record not found, creating...', { code: store.code, name: store.name });
      const storeId = await upsertStore('woocommerce', store.code, store.name);
      storeRecord = await getStoreByCode('woocommerce', store.code);
      if (!storeRecord) {
        throw new DatabaseError('Failed to create store record');
      }
      log.info('Store record created', { storeId, code: store.code });
    } else if (storeRecord.name !== store.name) {
      // Store exists but name doesn't match - log warning but continue
      log.warn('Store name mismatch', {
        storeId: storeRecord.id,
        code: store.code,
        credentialName: store.name,
        storeName: storeRecord.name,
      });
    }
    
    // Get last sync checkpoint
    const lastSynced = await getSyncCheckpoint(storeRecord.id);
    const since = lastSynced || undefined;
    
    log.info('Fetching orders', { since: since?.toISOString() });
    
    // Fetch orders with circuit breaker and retry - wrap in try-catch to ensure checkpoint always updated
    let ordersData: Array<{ order: Order; items: OrderItem[] }> = [];
    let fetchError: Error | null = null;
    
    try {
      ordersData = await circuitBreaker.execute(() =>
        retryWithBackoff(
          () => fetchWooOrders(store, since, undefined),
          { maxRetries: 3, baseDelay: 2000 },
          { store: store.code, platform: 'woocommerce' }
        )
      );
    } catch (error) {
      fetchError = error instanceof Error ? error : new Error(String(error));
      log.error('Failed to fetch orders', fetchError, { store: store.code });
      // Don't throw - we'll update checkpoint anyway to mark sync as attempted
    }
    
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
    
    // ALWAYS update checkpoint, even if fetch failed or no orders found
    // This ensures sync is always marked as "attempted" and checkpoint advances
    const checkpointDate = calculateCheckpointDate(
      ordersProcessed,
      latestDate,
      since,
      store.code,
      log
    );
    
    let checkpointUpdated = false;
    try {
      await retryWithBackoff(
        () => updateSyncCheckpoint(storeRecord.id, checkpointDate),
        { maxRetries: 3, baseDelay: 1000 },
        { storeId: storeRecord.id }
      );
      checkpointUpdated = true;
      log.info('Checkpoint updated', { checkpointDate: checkpointDate.toISOString() });
    } catch (checkpointError) {
      log.error('Failed to update checkpoint (non-fatal)', checkpointError as Error, {
        storeId: storeRecord.id,
        checkpointDate: checkpointDate.toISOString(),
      });
      // Don't throw - sync was attempted, checkpoint update failure is non-fatal
    }
    
    const durationSeconds = (Date.now() - startTime) / 1000;
    
    // Explicit logging for different scenarios
    if (fetchError) {
      log.warn('Sync completed with fetch error', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
        fetchError: fetchError.message,
      });
    } else if (ordersProcessed === 0) {
      log.info('Sync completed successfully with 0 orders', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
        checkpointUpdated,
      });
    } else {
      log.info('Sync completed', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
      });
    }
    
    // Track metrics in CloudWatch
    try {
      const { trackSyncMetrics } = await import('../monitoring/cloudwatch.js');
      await trackSyncMetrics('woocommerce', store.code, ordersProcessed, itemsProcessed, errors.length, durationSeconds);
    } catch {
      // Ignore CloudWatch failures
    }
    
    // Include fetch error in errors array if it occurred
    const allErrors = fetchError ? [fetchError.message, ...errors] : errors;
    
    return {
      storeCode: store.code,
      storeName: store.name,
      platform: 'woocommerce',
      ordersProcessed,
      itemsProcessed,
      errors: allErrors,
      success: allErrors.length === 0 && checkpointUpdated,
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
  const startTime = Date.now();
  
  try {
    let storeRecord = await getStoreByCode('shopify', store.code);
    if (!storeRecord) {
      log.info('Store record not found, creating...', { code: store.code, name: store.name });
      await upsertStore('shopify', store.code, store.name);
      storeRecord = await getStoreByCode('shopify', store.code);
      if (!storeRecord) {
        throw new DatabaseError('Failed to create store record');
      }
      log.info('Store record created', { storeId: storeRecord.id, code: store.code });
    } else if (storeRecord.name !== store.name) {
      log.warn('Store name mismatch', {
        storeId: storeRecord.id,
        code: store.code,
        credentialName: store.name,
        storeName: storeRecord.name,
      });
    }
    
    const lastSynced = await getSyncCheckpoint(storeRecord.id);
    const since = lastSynced || undefined;
    
    log.info('Fetching orders', { since: since?.toISOString() });
    
    // Fetch orders with retry - wrap in try-catch to ensure checkpoint always updated
    let ordersData: Array<{ order: Order; items: OrderItem[] }> = [];
    let fetchError: Error | null = null;
    
    try {
      ordersData = await retryWithBackoff(
        () => fetchShopifyOrders(store, since, undefined),
        { maxRetries: 3, baseDelay: 2000 },
        { store: store.code, platform: 'shopify' }
      );
    } catch (error) {
      fetchError = error instanceof Error ? error : new Error(String(error));
      log.error('Failed to fetch orders', fetchError, { store: store.code });
      // Don't throw - we'll update checkpoint anyway to mark sync as attempted
    }
    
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
    
    // ALWAYS update checkpoint, even if fetch failed or no orders found
    // This ensures sync is always marked as "attempted" and checkpoint advances
    const checkpointDate = calculateCheckpointDate(
      ordersProcessed,
      latestDate,
      since,
      store.code,
      log
    );
    
    let checkpointUpdated = false;
    try {
      await retryWithBackoff(
        () => updateSyncCheckpoint(storeRecord.id, checkpointDate),
        { maxRetries: 3, baseDelay: 1000 },
        { storeId: storeRecord.id }
      );
      checkpointUpdated = true;
      log.info('Checkpoint updated', { checkpointDate: checkpointDate.toISOString() });
    } catch (checkpointError) {
      log.error('Failed to update checkpoint (non-fatal)', checkpointError as Error, {
        storeId: storeRecord.id,
        checkpointDate: checkpointDate.toISOString(),
      });
      // Don't throw - sync was attempted, checkpoint update failure is non-fatal
    }
    
    const durationSeconds = (Date.now() - startTime) / 1000;
    
    // Explicit logging for different scenarios
    if (fetchError) {
      log.warn('Sync completed with fetch error', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
        fetchError: fetchError.message,
      });
    } else if (ordersProcessed === 0) {
      log.info('Sync completed successfully with 0 orders', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
        checkpointUpdated,
      });
    } else {
      log.info('Sync completed', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
      });
    }
    
    // Include fetch error in errors array if it occurred
    const allErrors = fetchError ? [fetchError.message, ...errors] : errors;
    
    return {
      storeCode: store.code,
      storeName: store.name,
      platform: 'shopify',
      ordersProcessed,
      itemsProcessed,
      errors: allErrors,
      success: allErrors.length === 0 && checkpointUpdated,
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
  const startTime = Date.now();
  
  try {
    let storeRecord = await getStoreByCode('amazon', store.code);
    if (!storeRecord) {
      log.info('Store record not found, creating...', { code: store.code, name: store.name });
      await upsertStore('amazon', store.code, store.name);
      storeRecord = await getStoreByCode('amazon', store.code);
      if (!storeRecord) {
        throw new DatabaseError('Failed to create store record');
      }
      log.info('Store record created', { storeId: storeRecord.id, code: store.code });
    } else if (storeRecord.name !== store.name) {
      log.warn('Store name mismatch', {
        storeId: storeRecord.id,
        code: store.code,
        credentialName: store.name,
        storeName: storeRecord.name,
      });
    }
    
    const lastSynced = await getSyncCheckpoint(storeRecord.id);
    const since = lastSynced || undefined;
    
    log.info('Fetching orders', { since: since?.toISOString() });
    
    // Fetch orders with retry - wrap in try-catch to ensure checkpoint always updated
    let ordersData: Array<{ order: Order; items: OrderItem[] }> = [];
    let fetchError: Error | null = null;
    
    try {
      ordersData = await retryWithBackoff(
        () => fetchAmazonOrders(store, since, undefined),
        { maxRetries: 3, baseDelay: 2000 },
        { store: store.code, platform: 'amazon' }
      );
    } catch (error) {
      fetchError = error instanceof Error ? error : new Error(String(error));
      
      // Check if it's a 403 authentication error
      if (fetchError.message.includes('403') || fetchError.message.includes('Unauthorized')) {
        log.error('Amazon SP-API authentication failed (403)', fetchError, {
          store: store.code,
          error: 'This usually indicates invalid or expired credentials, missing IAM role, or insufficient permissions',
        });
      } else {
        log.error('Failed to fetch orders', fetchError, { store: store.code });
      }
      
      // Don't throw - we'll update checkpoint anyway to mark sync as attempted
    }
    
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
    
    // ALWAYS update checkpoint, even if fetch failed or no orders found
    // This ensures sync is always marked as "attempted" and checkpoint advances
    const checkpointDate = calculateCheckpointDate(
      ordersProcessed,
      latestDate,
      since,
      store.code,
      log
    );
    
    let checkpointUpdated = false;
    try {
      await retryWithBackoff(
        () => updateSyncCheckpoint(storeRecord.id, checkpointDate),
        { maxRetries: 3, baseDelay: 1000 },
        { storeId: storeRecord.id }
      );
      checkpointUpdated = true;
      log.info('Checkpoint updated', { checkpointDate: checkpointDate.toISOString() });
    } catch (checkpointError) {
      log.error('Failed to update checkpoint (non-fatal)', checkpointError as Error, {
        storeId: storeRecord.id,
        checkpointDate: checkpointDate.toISOString(),
      });
      // Don't throw - sync was attempted, checkpoint update failure is non-fatal
    }
    
    const durationSeconds = (Date.now() - startTime) / 1000;
    
    // Explicit logging for different scenarios
    if (fetchError) {
      log.warn('Sync completed with fetch error', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
        fetchError: fetchError.message,
      });
    } else if (ordersProcessed === 0) {
      log.info('Sync completed successfully with 0 orders', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
        checkpointUpdated,
      });
    } else {
      log.info('Sync completed', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
      });
    }
    
    // Include fetch error in errors array if it occurred
    const allErrors = fetchError ? [fetchError.message, ...errors] : errors;
    
    // If it's a 403 error, provide more helpful error message
    const enhancedErrors = allErrors.map(error => {
      if (error.includes('403') || error.includes('Unauthorized')) {
        return `${error} - This usually indicates invalid/expired Amazon SP-API credentials, missing IAM role, or insufficient permissions. Check credentials in dashboard.`;
      }
      return error;
    });
    
    return {
      storeCode: store.code,
      storeName: store.name,
      platform: 'amazon',
      ordersProcessed,
      itemsProcessed,
      errors: enhancedErrors,
      success: enhancedErrors.length === 0 && checkpointUpdated,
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
  const startTime = Date.now();
  
  try {
    let storeRecord = await getStoreByCode('walmart', store.code);
    if (!storeRecord) {
      log.info('Store record not found, creating...', { code: store.code, name: store.name });
      await upsertStore('walmart', store.code, store.name);
      storeRecord = await getStoreByCode('walmart', store.code);
      if (!storeRecord) {
        throw new DatabaseError('Failed to create store record');
      }
      log.info('Store record created', { storeId: storeRecord.id, code: store.code });
    } else if (storeRecord.name !== store.name) {
      log.warn('Store name mismatch', {
        storeId: storeRecord.id,
        code: store.code,
        credentialName: store.name,
        storeName: storeRecord.name,
      });
    }
    
    const lastSynced = await getSyncCheckpoint(storeRecord.id);
    const since = lastSynced || undefined;
    
    log.info('Fetching orders', { since: since?.toISOString() });
    
    // Fetch orders with circuit breaker and retry - wrap in try-catch to ensure checkpoint always updated
    let ordersData: Array<{ order: Order; items: OrderItem[] }> = [];
    let fetchError: Error | null = null;
    
    try {
      ordersData = await circuitBreaker.execute(() =>
        retryWithBackoff(
          () => fetchWalmartOrders(store, since, undefined),
          { maxRetries: 3, baseDelay: 2000 },
          { store: store.code, platform: 'walmart' }
        )
      );
    } catch (error) {
      fetchError = error instanceof Error ? error : new Error(String(error));
      log.error('Failed to fetch orders', fetchError, { store: store.code });
      // Don't throw - we'll update checkpoint anyway to mark sync as attempted
    }
    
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
    
    // ALWAYS update checkpoint, even if fetch failed or no orders found
    // This ensures sync is always marked as "attempted" and checkpoint advances
    const checkpointDate = calculateCheckpointDate(
      ordersProcessed,
      latestDate,
      since,
      store.code,
      log
    );
    
    let checkpointUpdated = false;
    try {
      await retryWithBackoff(
        () => updateSyncCheckpoint(storeRecord.id, checkpointDate),
        { maxRetries: 3, baseDelay: 1000 },
        { storeId: storeRecord.id }
      );
      checkpointUpdated = true;
      log.info('Checkpoint updated', { checkpointDate: checkpointDate.toISOString() });
    } catch (checkpointError) {
      log.error('Failed to update checkpoint (non-fatal)', checkpointError as Error, {
        storeId: storeRecord.id,
        checkpointDate: checkpointDate.toISOString(),
      });
      // Don't throw - sync was attempted, checkpoint update failure is non-fatal
    }
    
    const durationSeconds = (Date.now() - startTime) / 1000;
    
    // Explicit logging for different scenarios
    if (fetchError) {
      log.warn('Sync completed with fetch error', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
        fetchError: fetchError.message,
      });
    } else if (ordersProcessed === 0) {
      log.info('Sync completed successfully with 0 orders', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
        checkpointUpdated,
      });
    } else {
      log.info('Sync completed', {
        ordersProcessed,
        itemsProcessed,
        errors: errors.length,
        durationSeconds,
      });
    }
    
    // Include fetch error in errors array if it occurred
    const allErrors = fetchError ? [fetchError.message, ...errors] : errors;
    
    return {
      storeCode: store.code,
      storeName: store.name,
      platform: 'walmart',
      ordersProcessed,
      itemsProcessed,
      errors: allErrors,
      success: allErrors.length === 0 && checkpointUpdated,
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
  
  /**
   * Retry wrapper for individual store syncs
   * Skips retry for authentication errors (403, 401) as they won't resolve with retries
   */
  async function syncStoreWithRetry<T extends SyncSummary>(
    store: { code: string; name: string },
    platform: string,
    syncFn: () => Promise<T>,
    maxRetries: number = 2
  ): Promise<SyncSummary> {
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        logger.info(`Syncing ${platform} store: ${store.code} (attempt ${attempt}/${maxRetries})`);
        const result = await syncFn();
        
        // If sync succeeded but has authentication errors, don't retry
        if (result.errors.some(e => e.includes('403') || e.includes('401') || e.includes('Unauthorized'))) {
          logger.warn(`Store sync has authentication errors, skipping retries`, {
            store: store.code,
            platform,
            errors: result.errors,
          });
          return result;
        }
        
        return result;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        // Don't retry authentication errors
        if (lastError.message.includes('403') || lastError.message.includes('401') || lastError.message.includes('Unauthorized')) {
          logger.error(`Store sync failed with authentication error, not retrying`, lastError, {
            store: store.code,
            platform,
          });
          break;
        }
        
        logger.warn(`Store sync failed (attempt ${attempt}/${maxRetries})`, {
          store: store.code,
          platform,
          error: lastError.message,
          willRetry: attempt < maxRetries,
        });
        
        if (attempt < maxRetries) {
          // Exponential backoff: 5s, 10s
          const delay = 5000 * attempt;
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    // All retries exhausted
    logger.error(`Store sync failed after ${maxRetries} attempts`, lastError as Error, {
      store: store.code,
      platform,
    });
    
    return {
      storeCode: store.code,
      storeName: store.name,
      platform: platform as 'woocommerce' | 'shopify' | 'amazon' | 'walmart',
      ordersProcessed: 0,
      itemsProcessed: 0,
      errors: [lastError?.message || 'Unknown error'],
      success: false,
    };
  }
  
  // Sync WooCommerce stores with retry
  for (const store of wooStores) {
    const summary = await syncStoreWithRetry(
      store,
      'woocommerce',
      () => syncWooStore(store, config),
      2
    );
    summaries.push(summary);
  }
  
  // Sync Shopify stores with retry
  for (const store of shopifyStores) {
    const summary = await syncStoreWithRetry(
      store,
      'shopify',
      () => syncShopifyStore(store, config),
      2
    );
    summaries.push(summary);
  }
  
  // Sync Amazon stores with retry
  for (const store of amazonStores) {
    const summary = await syncStoreWithRetry(
      store,
      'amazon',
      () => syncAmazonStore(store, config),
      2
    );
    summaries.push(summary);
  }
  
  // Sync Walmart stores with retry
  for (const store of walmartStores) {
    const summary = await syncStoreWithRetry(
      store,
      'walmart',
      () => syncWalmartStore(store, config),
      2
    );
    summaries.push(summary);
  }
  
  return summaries;
}

