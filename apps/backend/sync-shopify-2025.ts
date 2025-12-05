/**
 * Sync ALL Shopify Orders from 2025
 * 
 * This script ignores the checkpoint and fetches all orders from Jan 1, 2025
 */

import { config as dotenvConfig } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load web env first, then backend (first wins for same keys)
dotenvConfig({ path: resolve(__dirname, '../web/.env.local') });
dotenvConfig({ path: resolve(__dirname, '.env') });

console.log('Encryption key length:', process.env.CREDENTIALS_ENCRYPTION_KEY?.length);

import { initDatabase, upsertStore, getStoreByCode, upsertOrder, replaceOrderItems, 
         updateSyncCheckpoint, upsertSKUCatalog, upsertSKUAlias } from './src/db.js';
import { findOrCreateCustomer } from './src/db/customers.js';
import { normalizeSku } from './src/skuNormalization.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { fetchOrders } from './src/sources/shopify.js';
import { normalizePhone } from './src/utils/phoneNormalization.js';

async function syncShopify2025() {
  console.log('🔄 Syncing ALL Shopify Orders from 2025\n');
  console.log('='.repeat(50));

  try {
    // Initialize DB directly from env
    const databaseUrl = process.env.NEON_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('NEON_DATABASE_URL not set');
    }
    initDatabase(databaseUrl);
    console.log('✅ Database initialized');

    // Load Shopify credentials
    const loadedCreds = await loadCredentialsFromDB();
    
    if (loadedCreds.shopifyStores.length === 0) {
      console.log('⚠️  No Shopify stores configured');
      process.exit(1);
    }

    // Set date range for 2025
    const since = new Date('2025-01-01T00:00:00.000Z');
    const until = new Date(); // Now
    
    console.log(`📅 Date range: ${since.toLocaleDateString()} to ${until.toLocaleDateString()}`);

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
      
      console.log(`   Fetching ALL orders from 2025...`);
      
      // Fetch all 2025 orders (ignoring checkpoint)
      const ordersData = await fetchOrders(store, since, until);
      console.log(`   📊 Found ${ordersData.length} orders in 2025`);
      
      if (ordersData.length === 0) {
        console.log(`   ℹ️  No orders found for 2025`);
        continue;
      }
      
      let ordersProcessed = 0;
      let itemsProcessed = 0;
      const errors: string[] = [];
      let latestDate = since;
      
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
          console.error(`\n   ❌ ${errorMsg}`);
        }
      }
      
      if (ordersProcessed > 0) {
        process.stdout.write(`\r   ⏳ Processing: ${ordersProcessed}/${ordersData.length} orders... Done!\n`);
      }
      
      // Update checkpoint to the latest order date
      if (ordersProcessed > 0) {
        await updateSyncCheckpoint(storeRecord.id, latestDate);
        console.log(`   📍 Updated checkpoint to: ${latestDate.toLocaleString()}`);
      }
      
      console.log(`\n   ✅ Sync complete for ${store.name}:`);
      console.log(`      Orders processed: ${ordersProcessed}`);
      console.log(`      Items processed: ${itemsProcessed}`);
      if (errors.length > 0) {
        console.log(`      Errors: ${errors.length}`);
        errors.slice(0, 5).forEach(err => console.log(`        - ${err}`));
        if (errors.length > 5) {
          console.log(`        ... and ${errors.length - 5} more errors`);
        }
      }
    }

    console.log('\n' + '='.repeat(50));
    console.log('🎉 Shopify 2025 sync complete!');
    console.log('='.repeat(50) + '\n');

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Sync failed:', error);
    process.exit(1);
  }
}

syncShopify2025();

