/**
 * Backfill Walmart Orders
 * 
 * Fetches historical Walmart orders from a specified date range.
 * This bypasses the sync checkpoint to fetch all orders in the range.
 */

import 'dotenv/config';
import { initDatabase, getStoreByCode, upsertStore, upsertOrder, replaceOrderItems, updateSyncCheckpoint, upsertSKUCatalog, upsertSKUAlias } from '../db.js';
import { findOrCreateCustomer, updateCustomerStats } from '../db/customers.js';
import { normalizeSku } from '../skuNormalization.js';
import { fetchOrders as fetchWalmartOrders } from '../sources/walmart.js';
import { logger } from '../utils/logger.js';
import { retryWithBackoff } from '../utils/errorRecovery.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';
import { loadConfig } from '../config.js';
import type { StoreWalmartConfig } from '../config.js';

const log = logger.child({ operation: 'backfill_walmart_orders' });

async function backfillWalmartOrders(
  storeCode: string,
  startDate: Date,
  endDate: Date
): Promise<{ ordersProcessed: number; itemsProcessed: number; errors: string[] }> {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  // Load credentials from database
  const dbCredentials = await loadCredentialsFromDB();
  const store = dbCredentials.walmartStores.find(s => s.code === storeCode);
  
  if (!store) {
    throw new Error(`Walmart store not found: ${storeCode}`);
  }

  log.info('Starting Walmart backfill', {
    store: store.code,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
  });

  // Get or create store record
  let storeRecord = await getStoreByCode('walmart', store.code);
  if (!storeRecord) {
    await upsertStore('walmart', store.code, store.name);
    storeRecord = await getStoreByCode('walmart', store.code);
    if (!storeRecord) {
      throw new Error('Failed to create store record');
    }
  }

  // Fetch orders from the date range (bypassing checkpoint)
  const ordersData = await retryWithBackoff(
    () => fetchWalmartOrders(store, startDate, endDate),
    { maxRetries: 3, baseDelay: 2000 },
    { store: store.code, platform: 'walmart' }
  );

  log.info(`Fetched ${ordersData.length} Walmart orders from API`);

  let ordersProcessed = 0;
  let itemsProcessed = 0;
  const errors: string[] = [];
  let latestDate = startDate;

  for (const { order, items } of ordersData) {
    try {
      // Normalize SKUs
      for (const item of items) {
        const normalized = normalizeSku(item.rawSku);
        item.normalizedSku = normalized || item.rawSku || '';
        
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

      // Normalize phone
      const { normalizePhone } = await import('../utils/phoneNormalization.js');
      order.customerPhone = normalizePhone(order.customerPhone) || order.customerPhone;

      const orderId = await upsertOrder(order);
      await replaceOrderItems(orderId, items);

      // Update customer stats for paid orders
      const paidStatuses = ['completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid'];
      if (customerId && order.totalGross && order.status && paidStatuses.includes(order.status.toLowerCase())) {
        await updateCustomerStats(customerId, order.placedAt, order.totalGross);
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
    }
  }

  // Update checkpoint to latest date
  if (ordersProcessed > 0) {
    await updateSyncCheckpoint(storeRecord.id, latestDate);
  }

  log.info('Walmart backfill completed', {
    ordersProcessed,
    itemsProcessed,
    errors: errors.length,
  });

  return { ordersProcessed, itemsProcessed, errors };
}

async function main() {
  const args = process.argv.slice(2);
  
  // Parse arguments
  let storeCode = 'walmart';
  let months = 3; // Default to 3 months back
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--store' && args[i + 1]) {
      storeCode = args[i + 1];
      i++;
    } else if (args[i] === '--months' && args[i + 1]) {
      months = parseInt(args[i + 1], 10);
      i++;
    } else if (args[i] === '--from' && args[i + 1] && args[i + 2] === '--to' && args[i + 3]) {
      const fromDate = new Date(args[i + 1]);
      const toDate = new Date(args[i + 3]);
      i += 4;
      
      console.log(`\n🔄 Backfilling Walmart orders from ${fromDate.toISOString().split('T')[0]} to ${toDate.toISOString().split('T')[0]}\n`);
      
      try {
        const result = await backfillWalmartOrders(storeCode, fromDate, toDate);
        console.log('\n✅ Backfill Complete!');
        console.log(`   Orders processed: ${result.ordersProcessed}`);
        console.log(`   Items processed: ${result.itemsProcessed}`);
        console.log(`   Errors: ${result.errors.length}`);
        if (result.errors.length > 0) {
          console.log('\n   Errors:');
          result.errors.forEach(err => console.log(`     - ${err}`));
        }
        process.exit(0);
      } catch (error) {
        console.error('\n❌ Backfill failed:', error instanceof Error ? error.message : 'Unknown error');
        process.exit(1);
      }
      return;
    }
  }

  // Calculate date range
  const endDate = new Date();
  const startDate = new Date();
  startDate.setMonth(endDate.getMonth() - months);
  startDate.setHours(0, 0, 0, 0);
  endDate.setHours(23, 59, 59, 999);

  console.log(`\n🔄 Backfilling Walmart orders for last ${months} months`);
  console.log(`   Store: ${storeCode}`);
  console.log(`   From: ${startDate.toISOString().split('T')[0]}`);
  console.log(`   To: ${endDate.toISOString().split('T')[0]}\n`);

  try {
    const result = await backfillWalmartOrders(storeCode, startDate, endDate);
    console.log('\n✅ Backfill Complete!');
    console.log(`   Orders processed: ${result.ordersProcessed}`);
    console.log(`   Items processed: ${result.itemsProcessed}`);
    console.log(`   Errors: ${result.errors.length}`);
    if (result.errors.length > 0) {
      console.log('\n   Errors:');
      result.errors.forEach(err => console.log(`     - ${err}`));
    }
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Backfill failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('backfill-walmart-orders.ts')) {
  main().catch(console.error);
}

