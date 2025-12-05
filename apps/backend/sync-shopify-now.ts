/**
 * Sync Shopify Orders Now
 * 
 * This script syncs orders from Shopify, starting from the last checkpoint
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

import { initDatabase, upsertStore, getStoreByCode, upsertOrder, replaceOrderItems, 
         getSyncCheckpoint, updateSyncCheckpoint, upsertSKUCatalog, upsertSKUAlias } from './src/db.js';
import { findOrCreateCustomer } from './src/db/customers.js';
import { normalizeSku } from './src/skuNormalization.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { loadConfig } from './src/config.js';
import { fetchOrders } from './src/sources/shopify.js';
import { normalizePhone } from './src/utils/phoneNormalization.js';

async function syncShopify() {
  console.log('🔄 Syncing Shopify Orders\n');
  console.log('='.repeat(50));

  try {
    // Load configuration and initialize DB
    const appConfig = loadConfig();
    initDatabase(appConfig.databaseUrl);
    console.log('✅ Database initialized');

    // Load Shopify credentials
    const loadedCreds = await loadCredentialsFromDB();
    
    if (loadedCreds.shopifyStores.length === 0) {
      console.log('⚠️  No Shopify stores configured');
      process.exit(1);
    }

    for (const store of loadedCreds.shopifyStores) {
      console.log(`\n📦 Processing ${store.name} (${store.code})...`);
      
      // Get or create store record
      let storeRecord = await getStoreByCode('shopify', store.code);
      if (!storeRecord) {
        await upsertStore('shopify', store.code, store.name);
        storeRecord = await getStoreByCode('shopify', store.code);
        if (!storeRecord) {
          console.log(`   ❌ Failed to create store record`);
          continue;
        }
      }
      
      // Get last sync checkpoint
      const lastSynced = await getSyncCheckpoint(storeRecord.id);
      console.log(`   Last synced: ${lastSynced ? lastSynced.toLocaleString() : 'Never (will fetch all orders)'}`);
      
      // Fetch orders since last checkpoint (or all orders if never synced)
      const since = lastSynced || undefined;
      console.log(`   Fetching orders${since ? ` since ${since.toLocaleString()}` : ' (all time)'}...`);
      
      const ordersData = await fetchOrders(store, since, undefined);
      console.log(`   📊 Found ${ordersData.length} orders to process`);
      
      let ordersProcessed = 0;
      let itemsProcessed = 0;
      const errors: string[] = [];
      let latestDate = since || new Date(0);
      
      for (const { order, items } of ordersData) {
        try {
          // Normalize SKUs and ensure catalog entries exist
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
          order.customerPhone = normalizePhone(order.customerPhone) || order.customerPhone;
          
          const orderId = await upsertOrder(order);
          await replaceOrderItems(orderId, items);
          
          ordersProcessed++;
          itemsProcessed += items.length;
          
          if (order.placedAt > latestDate) {
            latestDate = order.placedAt;
          }
          
          // Progress indicator
          if (ordersProcessed % 10 === 0) {
            process.stdout.write(`\r   ⏳ Processing: ${ordersProcessed}/${ordersData.length} orders...`);
          }
        } catch (error) {
          const errorMsg = `Failed to process order ${order.externalOrderId}: ${error instanceof Error ? error.message : 'Unknown error'}`;
          errors.push(errorMsg);
        }
      }
      
      if (ordersProcessed > 0) {
        process.stdout.write(`\r   ⏳ Processing: ${ordersProcessed}/${ordersData.length} orders... Done!\n`);
      }
      
      // Update checkpoint
      if (ordersProcessed > 0) {
        await updateSyncCheckpoint(storeRecord.id, latestDate);
      }
      
      console.log(`\n   ✅ Sync complete for ${store.name}:`);
      console.log(`      Orders processed: ${ordersProcessed}`);
      console.log(`      Items processed: ${itemsProcessed}`);
      if (errors.length > 0) {
        console.log(`      Errors: ${errors.length}`);
        errors.slice(0, 3).forEach(err => console.log(`        - ${err}`));
      }
    }

    console.log('\n' + '='.repeat(50));
    console.log('🎉 Shopify sync complete!');
    console.log('='.repeat(50) + '\n');

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Sync failed:', error);
    process.exit(1);
  }
}

syncShopify();

