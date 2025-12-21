/**
 * Historical Order Sync
 * 
 * Safely syncs historical orders (e.g., 3 years) with rate limiting,
 * exponential backoff, and date range chunking to avoid API bans.
 */

import { initDatabase, getStoreByCode, getSyncCheckpoint, updateSyncCheckpoint } from '../db.js';
import { logger } from '../utils/logger.js';
import { RateLimiter, RATE_LIMITS, CHUNK_SIZE_DAYS, withRetry, sleep } from '../utils/rateLimiter.js';
import { generateDateChunks, yearsAgo, formatDateRange, type DateChunk } from '../utils/dateChunks.js';
import type { Config, StoreWooConfig, StoreShopifyConfig, StoreAmazonConfig, StoreWalmartConfig } from '../config.js';

interface HistoricalSyncResult {
  totalOrders: number;
  totalItems: number;
  totalErrors: number;
  chunksProcessed: number;
  chunksFailed: number;
}

/**
 * Sync a single date chunk for WooCommerce
 */
async function syncWooChunk(
  store: StoreWooConfig,
  storeId: number,
  chunk: DateChunk,
  config: Config,
  rateLimiter: RateLimiter
): Promise<{ ordersProcessed: number; itemsProcessed: number; errors: string[] }> {
  const log = logger.child({ 
    store: store.code, 
    platform: 'woocommerce',
    chunk: formatDateRange(chunk),
  });
  
  // Import here to avoid circular dependency
  const { fetchOrders } = await import('../sources/woocommerce.js');
  
  await rateLimiter.wait();
  
  const ordersData = await withRetry(
    () => fetchOrders(store, chunk.from, chunk.to),
    3,
    1000,
    { store: store.code, platform: 'woocommerce' }
  );
  
  // Process orders (simplified - in real implementation would use syncWooStore logic)
  // For now, we'll use a modified version that accepts date range
  const result = await processOrdersChunk(
    'woocommerce',
    store.code,
    storeId,
    ordersData,
    chunk.to
  );
  
  log.info('Chunk sync completed', {
    ordersProcessed: result.ordersProcessed,
    itemsProcessed: result.itemsProcessed,
    errors: result.errors.length,
  });
  
  return result;
}

/**
 * Sync a single date chunk for Shopify
 */
async function syncShopifyChunk(
  store: StoreShopifyConfig,
  storeId: number,
  chunk: DateChunk,
  config: Config,
  rateLimiter: RateLimiter
): Promise<{ ordersProcessed: number; itemsProcessed: number; errors: string[] }> {
  const log = logger.child({ 
    store: store.code, 
    platform: 'shopify',
    chunk: formatDateRange(chunk),
  });
  
  const { fetchOrders } = await import('../sources/shopify.js');
  
  await rateLimiter.wait();
  
  const ordersData = await withRetry(
    () => fetchOrders(store, chunk.from, chunk.to),
    3,
    1000,
    { store: store.code, platform: 'shopify' }
  );
  
  const result = await processOrdersChunk(
    'shopify',
    store.code,
    storeId,
    ordersData,
    chunk.to
  );
  
  log.info('Chunk sync completed', {
    ordersProcessed: result.ordersProcessed,
    itemsProcessed: result.itemsProcessed,
    errors: result.errors.length,
  });
  
  return result;
}

/**
 * Merge duplicate SKU items in an order
 * Orders can have multiple line items with the same SKU - we merge them to avoid unique constraint violations
 */
function mergeDuplicateItems(items: any[]): any[] {
  const itemMap = new Map<string, any>();
  
  for (const item of items) {
    const key = item.rawSku || 'NO-SKU';
    
    if (itemMap.has(key)) {
      // Merge with existing item
      const existing = itemMap.get(key);
      existing.quantity += item.quantity || 0;
      existing.lineSubtotal = (existing.lineSubtotal || 0) + (item.lineSubtotal || 0);
      existing.lineTotal = (existing.lineTotal || 0) + (item.lineTotal || 0);
      // Keep the title from the first item
    } else {
      // Add new item (clone to avoid mutating original)
      itemMap.set(key, { ...item });
    }
  }
  
  // Recalculate price per unit based on merged totals
  const mergedItems = Array.from(itemMap.values());
  for (const item of mergedItems) {
    if (item.quantity > 0 && item.lineTotal) {
      item.pricePerUnit = item.lineTotal / item.quantity;
    }
  }
  
  return mergedItems;
}

/**
 * Process orders chunk (shared logic)
 */
async function processOrdersChunk(
  platform: string,
  storeCode: string,
  storeId: number,
  ordersData: Array<{ order: any; items: any[] }>,
  checkpointDate: Date
): Promise<{ ordersProcessed: number; itemsProcessed: number; errors: string[] }> {
  const { upsertOrder, replaceOrderItems, upsertSKUCatalog, upsertSKUAlias } = await import('../db.js');
  const { findOrCreateCustomer } = await import('../db/customers.js');
  const { normalizeSku } = await import('../skuNormalization.js');
  const { normalizePhone } = await import('../utils/phoneNormalization.js');
  const log = logger.child({ platform, store: storeCode, operation: 'processChunk' });
  
  let ordersProcessed = 0;
  let itemsProcessed = 0;
  const errors: string[] = [];
  let latestDate = new Date(0);
  
  for (const { order, items } of ordersData) {
    try {
      // Normalize SKUs and ensure catalog entries exist BEFORE inserting order items
      for (const item of items) {
        const normalized = normalizeSku(item.rawSku);
        
        // Always ensure we have a normalized SKU (use raw if normalization fails, or 'NO-SKU' as last resort)
        item.normalizedSku = normalized || item.rawSku || 'NO-SKU';
        
        // Ensure catalog entry exists - this is critical for foreign key constraint
        // MUST upsert to catalog before inserting order items
        await upsertSKUCatalog(item.normalizedSku, item.rawSku || item.normalizedSku, item.title || null, null);
        
        // Upsert alias only if we actually normalized to something different
        if (normalized && item.rawSku && normalized !== item.rawSku) {
          await upsertSKUAlias(item.rawSku, normalized);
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
      
      order.storeId = storeId;
      order.customerId = customerId;
      // Calculate estimated payment processing fee (2.9% + $0.30 for WooCommerce/Shopify)
      // NOTE: For Shopify, run backfill-shopify-real-fees.ts after historical sync 
      // to update with actual transaction fees from the Shopify API
      if (platform === 'woocommerce' || platform === 'shopify') {
        const revenue = order.totalGross || 0;
        order.paymentProcessingFee = (revenue * 0.029) + 0.30;
      } else {
        order.paymentProcessingFee = null;
      }
      // Normalize phone before storing
      order.customerPhone = normalizePhone(order.customerPhone) || order.customerPhone;
      
      const orderId = await upsertOrder(order);
      
      // Merge duplicate SKU items to avoid unique constraint violations
      const mergedItems = mergeDuplicateItems(items);
      await replaceOrderItems(orderId, mergedItems);
      
      ordersProcessed++;
      itemsProcessed += mergedItems.length;
      
      if (order.placedAt > latestDate) {
        latestDate = order.placedAt;
      }
    } catch (error) {
      const errorMsg = `Failed to process order ${order.externalOrderId}: ${error instanceof Error ? error.message : 'Unknown error'}`;
      log.error(errorMsg, error as Error);
      errors.push(errorMsg);
    }
  }
  
  // Always update checkpoint after chunk (even if 0 orders) to track progress
  // This ensures we can resume from the last successful chunk if sync is interrupted
  const finalCheckpointDate = ordersProcessed > 0 && latestDate > new Date(0)
    ? latestDate
    : checkpointDate; // Use chunk end date passed as parameter
  
  await updateSyncCheckpoint(storeId, finalCheckpointDate);
  
  return { ordersProcessed, itemsProcessed, errors };
}

/**
 * Historical sync for WooCommerce store
 */
export async function syncHistoricalWooStore(
  store: StoreWooConfig,
  startDate: Date,
  endDate: Date,
  config: Config
): Promise<HistoricalSyncResult> {
  const log = logger.child({ 
    platform: 'woocommerce', 
    store: store.code, 
    syncType: 'historical' 
  });
  
  initDatabase(config.databaseUrl);
  
  // Get or create store record
  let storeRecord = await getStoreByCode('woocommerce', store.code);
  if (!storeRecord) {
    const { upsertStore } = await import('../db.js');
    await upsertStore('woocommerce', store.code, store.name);
    storeRecord = await getStoreByCode('woocommerce', store.code);
    if (!storeRecord) {
      throw new Error('Failed to create store record');
    }
  }
  
  const rateLimiter = new RateLimiter(RATE_LIMITS.woocommerce);
  const chunkSize = CHUNK_SIZE_DAYS.woocommerce;
  
  log.info('Starting historical sync', {
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    chunkSizeDays: chunkSize,
  });
  
  const chunks = generateDateChunks(startDate, endDate, chunkSize);
  log.info(`Generated ${chunks.length} date chunks`);
  
  let totalOrders = 0;
  let totalItems = 0;
  let totalErrors = 0;
  let chunksProcessed = 0;
  let chunksFailed = 0;
  
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    log.info(`Processing chunk ${i + 1}/${chunks.length}`, {
      from: chunk.from.toISOString(),
      to: chunk.to.toISOString(),
    });
    
    // Retry chunk up to 3 times
    let chunkSuccess = false;
    let chunkAttempt = 0;
    const maxChunkRetries = 3;
    
    while (!chunkSuccess && chunkAttempt < maxChunkRetries) {
      chunkAttempt++;
      
      try {
        const result = await withRetry(
          () => syncWooChunk(
            store,
            storeRecord.id,
            chunk,
            config,
            rateLimiter
          ),
          3, // 3 retries per chunk attempt
          2000, // 2 second base delay
          { store: store.code, chunk: i + 1, attempt: chunkAttempt }
        );
        
        totalOrders += result.ordersProcessed;
        totalItems += result.itemsProcessed;
        totalErrors += result.errors.length;
        chunksProcessed++;
        chunkSuccess = true;
        
        log.info(`Chunk ${i + 1} completed`, {
          ordersProcessed: result.ordersProcessed,
          itemsProcessed: result.itemsProcessed,
          errors: result.errors.length,
          attempts: chunkAttempt,
        });
        
        // Small delay between chunks to be extra safe
        if (i < chunks.length - 1) {
          await sleep(1000); // 1 second between chunks
        }
        
      } catch (error) {
        log.error(`Chunk ${i + 1} attempt ${chunkAttempt} failed`, error as Error);
        
        if (chunkAttempt < maxChunkRetries) {
          // Exponential backoff between chunk retries
          const retryDelay = Math.min(5000 * Math.pow(2, chunkAttempt - 1), 30000); // Max 30 seconds
          log.warn(`Retrying chunk ${i + 1} in ${retryDelay}ms (attempt ${chunkAttempt + 1}/${maxChunkRetries})`);
          await sleep(retryDelay);
        } else {
          // All retries exhausted
          chunksFailed++;
          totalErrors++;
          log.error(`Chunk ${i + 1} failed after ${maxChunkRetries} attempts`, error as Error);
          
          // Continue to next chunk - don't fail entire sync
          // But wait longer before next chunk after failure
          if (i < chunks.length - 1) {
            await sleep(10000); // 10 seconds after final failure
          }
        }
      }
    }
  }
  
  log.info('Historical sync completed', {
    totalOrders,
    totalItems,
    totalErrors,
    chunksProcessed,
    chunksFailed,
  });
  
  return {
    totalOrders,
    totalItems,
    totalErrors,
    chunksProcessed,
    chunksFailed,
  };
}

/**
 * Historical sync for Shopify store
 */
export async function syncHistoricalShopifyStore(
  store: StoreShopifyConfig,
  startDate: Date,
  endDate: Date,
  config: Config
): Promise<HistoricalSyncResult> {
  const log = logger.child({ 
    platform: 'shopify', 
    store: store.code, 
    syncType: 'historical' 
  });
  
  initDatabase(config.databaseUrl);
  
  let storeRecord = await getStoreByCode('shopify', store.code);
  if (!storeRecord) {
    const { upsertStore } = await import('../db.js');
    await upsertStore('shopify', store.code, store.name);
    storeRecord = await getStoreByCode('shopify', store.code);
    if (!storeRecord) {
      throw new Error('Failed to create store record');
    }
  }
  
  const rateLimiter = new RateLimiter(RATE_LIMITS.shopify);
  const chunkSize = CHUNK_SIZE_DAYS.shopify;
  
  log.info('Starting historical sync', {
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    chunkSizeDays: chunkSize,
  });
  
  const chunks = generateDateChunks(startDate, endDate, chunkSize);
  log.info(`Generated ${chunks.length} date chunks`);
  
  let totalOrders = 0;
  let totalItems = 0;
  let totalErrors = 0;
  let chunksProcessed = 0;
  let chunksFailed = 0;
  
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    log.info(`Processing chunk ${i + 1}/${chunks.length}`, {
      from: chunk.from.toISOString(),
      to: chunk.to.toISOString(),
    });
    
    // Retry chunk up to 3 times
    let chunkSuccess = false;
    let chunkAttempt = 0;
    const maxChunkRetries = 3;
    
    while (!chunkSuccess && chunkAttempt < maxChunkRetries) {
      chunkAttempt++;
      
      try {
        const result = await withRetry(
          () => syncShopifyChunk(
            store,
            storeRecord.id,
            chunk,
            config,
            rateLimiter
          ),
          3, // 3 retries per chunk attempt
          2000, // 2 second base delay
          { store: store.code, chunk: i + 1, attempt: chunkAttempt }
        );
        
        totalOrders += result.ordersProcessed;
        totalItems += result.itemsProcessed;
        totalErrors += result.errors.length;
        chunksProcessed++;
        chunkSuccess = true;
        
        log.info(`Chunk ${i + 1} completed`, {
          ordersProcessed: result.ordersProcessed,
          itemsProcessed: result.itemsProcessed,
          errors: result.errors.length,
          attempts: chunkAttempt,
        });
        
        // Small delay between chunks to be extra safe
        if (i < chunks.length - 1) {
          await sleep(1000); // 1 second between chunks
        }
        
      } catch (error) {
        log.error(`Chunk ${i + 1} attempt ${chunkAttempt} failed`, error as Error);
        
        if (chunkAttempt < maxChunkRetries) {
          // Exponential backoff between chunk retries
          const retryDelay = Math.min(5000 * Math.pow(2, chunkAttempt - 1), 30000); // Max 30 seconds
          log.warn(`Retrying chunk ${i + 1} in ${retryDelay}ms (attempt ${chunkAttempt + 1}/${maxChunkRetries})`);
          await sleep(retryDelay);
        } else {
          // All retries exhausted
          chunksFailed++;
          totalErrors++;
          log.error(`Chunk ${i + 1} failed after ${maxChunkRetries} attempts`, error as Error);
          
          // Continue to next chunk - don't fail entire sync
          // But wait longer before next chunk after failure
          if (i < chunks.length - 1) {
            await sleep(10000); // 10 seconds after final failure
          }
        }
      }
    }
  }
  
  log.info('Historical sync completed', {
    totalOrders,
    totalItems,
    totalErrors,
    chunksProcessed,
    chunksFailed,
  });
  
  return {
    totalOrders,
    totalItems,
    totalErrors,
    chunksProcessed,
    chunksFailed,
  };
}

/**
 * Main historical sync function - syncs 3 years of data
 */
export async function syncHistoricalOrders(
  platform: 'woocommerce' | 'shopify' | 'amazon' | 'walmart',
  storeCode: string,
  years: number = 3,
  config: Config
): Promise<HistoricalSyncResult> {
  const endDate = new Date();
  const startDate = yearsAgo(years);
  
  const log = logger.child({ platform, store: storeCode, syncType: 'historical' });
  log.info('Starting historical sync', {
    years,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
  });
  
  switch (platform) {
    case 'woocommerce': {
      const store = config.wooStores.find(s => s.code === storeCode);
      if (!store) {
        throw new Error(`WooCommerce store not found: ${storeCode}`);
      }
      return await syncHistoricalWooStore(store, startDate, endDate, config);
    }
    
    case 'shopify': {
      const store = config.shopifyStores.find(s => s.code === storeCode);
      if (!store) {
        throw new Error(`Shopify store not found: ${storeCode}`);
      }
      return await syncHistoricalShopifyStore(store, startDate, endDate, config);
    }
    
    case 'amazon':
    case 'walmart':
      throw new Error(`Historical sync not yet implemented for ${platform}`);
    
    default:
      throw new Error(`Unknown platform: ${platform}`);
  }
}

