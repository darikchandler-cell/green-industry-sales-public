/**
 * Backfill Phone Numbers
 * 
 * Re-fetches existing orders from all stores to populate phone numbers
 * that were missing from orders synced before phone extraction was added.
 */

import { config } from 'dotenv';

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';
import { fetchOrders as fetchWooOrders } from '../sources/woocommerce.js';
import { fetchOrders as fetchShopifyOrders } from '../sources/shopify.js';
import { fetchOrders as fetchAmazonOrders } from '../sources/amazon.js';
import { fetchOrders as fetchWalmartOrders } from '../sources/walmart.js';
import { logger } from '../utils/logger.js';
import { retryWithBackoff } from '../utils/errorRecovery.js';

async function backfillPhoneNumbers() {
  const log = logger.child({ operation: 'backfill_phone_numbers' });
  
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    log.info('Starting phone number backfill');
    
    // Load credentials
    const dbCredentials = await loadCredentialsFromDB();
    
    let totalUpdated = 0;
    let totalChecked = 0;
    
    // Get all stores with orders that don't have phone numbers
    const storesNeedingBackfill = await query<{
      store_id: number;
      platform: string;
      code: string;
      name: string;
      orders_without_phone: number;
      oldest_order: Date;
      newest_order: Date;
    }>(
      `SELECT 
        s.id as store_id,
        s.platform,
        s.code,
        s.name,
        COUNT(o.id) as orders_without_phone,
        MIN(o.placed_at) as oldest_order,
        MAX(o.placed_at) as newest_order
      FROM stores s
      JOIN orders o ON s.id = o.store_id
      WHERE (o.customer_phone IS NULL OR o.customer_phone = '')
        AND o.placed_at >= NOW() - INTERVAL '2 years'
      GROUP BY s.id, s.platform, s.code, s.name
      ORDER BY s.platform, s.code`
    );
    
    log.info('Stores needing phone number backfill', { count: storesNeedingBackfill.length });
    
    for (const storeInfo of storesNeedingBackfill) {
      log.info('Processing store', {
        store: storeInfo.name,
        platform: storeInfo.platform,
        ordersWithoutPhone: storeInfo.orders_without_phone,
      });
      
      try {
        // Get orders from the store API
        let ordersData: Array<{ order: any; items: any[] }> = [];
        const dateRange = {
          from: new Date(storeInfo.oldest_order.getTime() - 7 * 24 * 60 * 60 * 1000), // 7 days before oldest
          to: new Date(storeInfo.newest_order.getTime() + 7 * 24 * 60 * 60 * 1000), // 7 days after newest
        };
        
        if (storeInfo.platform === 'woocommerce') {
          const store = dbCredentials.wooStores.find(s => s.code === storeInfo.code);
          if (store) {
            ordersData = await retryWithBackoff(
              () => fetchWooOrders(store, dateRange.from, dateRange.to),
              { maxRetries: 3, baseDelay: 2000 },
              { store: store.code, platform: 'woocommerce' }
            );
          }
        } else if (storeInfo.platform === 'shopify') {
          const store = dbCredentials.shopifyStores.find(s => s.code === storeInfo.code);
          if (store) {
            ordersData = await retryWithBackoff(
              () => fetchShopifyOrders(store, dateRange.from, dateRange.to),
              { maxRetries: 3, baseDelay: 2000 },
              { store: store.code, platform: 'shopify' }
            );
          }
        } else if (storeInfo.platform === 'amazon') {
          const store = dbCredentials.amazonStores.find(s => s.code === storeInfo.code);
          if (store) {
            ordersData = await retryWithBackoff(
              () => fetchAmazonOrders(store, dateRange.from, dateRange.to),
              { maxRetries: 3, baseDelay: 2000 },
              { store: store.code, platform: 'amazon' }
            );
          }
        } else if (storeInfo.platform === 'walmart') {
          const store = dbCredentials.walmartStores.find(s => s.code === storeInfo.code);
          if (store) {
            ordersData = await retryWithBackoff(
              () => fetchWalmartOrders(store, dateRange.from, dateRange.to),
              { maxRetries: 3, baseDelay: 2000 },
              { store: store.code, platform: 'walmart' }
            );
          }
        }
        
        log.info('Fetched orders for backfill', {
          store: storeInfo.name,
          ordersFetched: ordersData.length,
        });
        
        // Update existing orders with phone numbers
        let updated = 0;
        for (const { order } of ordersData) {
          if (order.customerPhone) {
            // Find the order in database by external_order_id
            const existingOrder = await query<{ id: number; customer_phone: string | null }>(
              `SELECT id, customer_phone
               FROM orders
               WHERE store_id = $1
                 AND external_order_id = $2`,
              [storeInfo.store_id, order.externalOrderId]
            );
            
            if (existingOrder.length > 0 && !existingOrder[0].customer_phone) {
              // Update the order with phone number
              await query(
                `UPDATE orders
                 SET customer_phone = $1,
                     updated_row_at = NOW()
                 WHERE id = $2`,
                [order.customerPhone, existingOrder[0].id]
              );
              updated++;
              totalUpdated++;
            }
          }
          totalChecked++;
        }
        
        log.info('Updated orders with phone numbers', {
          store: storeInfo.name,
          updated,
          totalChecked,
        });
      } catch (error) {
        log.error('Failed to backfill phone numbers for store', error as Error, {
          store: storeInfo.name,
          platform: storeInfo.platform,
        });
      }
    }
    
    console.log('\n=== Phone Number Backfill Complete ===');
    console.log(`Total Orders Checked: ${totalChecked}`);
    console.log(`Total Orders Updated: ${totalUpdated}`);
    
    // Show statistics
    const stats = await query<{
      total_orders: string;
      orders_with_phone: string;
      orders_without_phone: string;
    }>(
      `SELECT 
        COUNT(*) as total_orders,
        COUNT(*) FILTER (WHERE customer_phone IS NOT NULL AND customer_phone != '') as orders_with_phone,
        COUNT(*) FILTER (WHERE customer_phone IS NULL OR customer_phone = '') as orders_without_phone
      FROM orders
      WHERE placed_at >= NOW() - INTERVAL '2 years'`
    );
    
    const s = stats[0];
    console.log('\n=== Current Statistics ===');
    console.log(`Total Orders (last 2 years): ${s.total_orders}`);
    console.log(`Orders with Phone: ${s.orders_with_phone} (${((parseInt(s.orders_with_phone) / parseInt(s.total_orders)) * 100).toFixed(1)}%)`);
    console.log(`Orders without Phone: ${s.orders_without_phone} (${((parseInt(s.orders_without_phone) / parseInt(s.total_orders)) * 100).toFixed(1)}%)`);
    
    process.exit(0);
  } catch (error) {
    log.error('Phone number backfill failed', error as Error);
    console.error('\n❌ Backfill failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

backfillPhoneNumbers();

