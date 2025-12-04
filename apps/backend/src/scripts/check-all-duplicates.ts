/**
 * Check All Duplicates
 * 
 * Finds all duplicate stores and orders across the entire database
 */

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { decryptCredentials } from '../utils/encryption.js';

async function main() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  console.log('\n=== Checking for Duplicate Stores ===\n');

  // 1. Check for duplicate stores by baseUrl (WooCommerce)
  const wooStores = await query<{
    store_id: number;
    store_code: string;
    store_name: string;
    credential_id: number | null;
    base_url: string | null;
    encrypted_data: string | null;
  }>(
    `SELECT 
      s.id as store_id,
      s.code as store_code,
      s.name as store_name,
      c.id as credential_id,
      c.metadata->>'baseUrl' as base_url,
      c.encrypted_data
    FROM stores s
    LEFT JOIN credentials c ON c.provider_type = s.platform 
      AND c.code = s.code
    WHERE s.platform = 'woocommerce'
      AND s.is_active = TRUE
    ORDER BY s.id`
  );

  // Group by baseUrl
  const storesByBaseUrl = new Map<string, Array<{ id: number; code: string; name: string }>>();
  
  for (const store of wooStores) {
    let baseUrl: string | null = null;
    
    if (store.base_url) {
      baseUrl = store.base_url.toLowerCase().trim();
    } else if (store.encrypted_data) {
      try {
        const decrypted = await decryptCredentials(store.encrypted_data);
        baseUrl = decrypted.baseUrl?.toLowerCase().trim() || null;
      } catch (error) {
        // Skip
      }
    }
    
    if (baseUrl) {
      if (!storesByBaseUrl.has(baseUrl)) {
        storesByBaseUrl.set(baseUrl, []);
      }
      storesByBaseUrl.get(baseUrl)!.push({
        id: store.store_id,
        code: store.store_code,
        name: store.store_name,
      });
    }
  }

  const duplicateStores: Array<{ baseUrl: string; stores: Array<{ id: number; code: string; name: string }> }> = [];
  for (const [baseUrl, stores] of storesByBaseUrl.entries()) {
    if (stores.length > 1) {
      duplicateStores.push({ baseUrl, stores });
    }
  }

  if (duplicateStores.length > 0) {
    console.log('⚠️  Found duplicate stores (same baseUrl):\n');
    for (const dup of duplicateStores) {
      console.log(`Base URL: ${dup.baseUrl}`);
      dup.stores.forEach(store => {
        console.log(`  - Store ${store.id}: ${store.code} (${store.name})`);
      });
      console.log('');
    }
  } else {
    console.log('✅ No duplicate stores found\n');
  }

  // 2. Check for duplicate orders by external_order_id across all stores
  console.log('\n=== Checking for Duplicate Orders ===\n');
  
  const duplicateOrders = await query<{
    external_order_id: string;
    store_ids: string;
    order_ids: string;
    count: string;
  }>(
    `SELECT 
      external_order_id,
      array_agg(DISTINCT store_id ORDER BY store_id) as store_ids,
      array_agg(id ORDER BY id) as order_ids,
      COUNT(*) as count
    FROM orders
    WHERE external_order_id IS NOT NULL
    GROUP BY external_order_id
    HAVING COUNT(*) > 1
    ORDER BY COUNT(*) DESC, external_order_id
    LIMIT 20`
  );

  if (duplicateOrders.length > 0) {
    console.log(`⚠️  Found ${duplicateOrders.length} duplicate order groups:\n`);
    for (const dup of duplicateOrders) {
      const storeIds = typeof dup.store_ids === 'string' 
        ? (dup.store_ids.startsWith('{') ? dup.store_ids.slice(1, -1).split(',').map(s => s.trim()) : [dup.store_ids])
        : Array.isArray(dup.store_ids) ? dup.store_ids : [];
      const orderIds = typeof dup.order_ids === 'string'
        ? (dup.order_ids.startsWith('{') ? dup.order_ids.slice(1, -1).split(',').map(s => parseInt(s.trim())) : [parseInt(dup.order_ids)])
        : Array.isArray(dup.order_ids) ? dup.order_ids.map(id => typeof id === 'string' ? parseInt(id) : id) : [];
      
      console.log(`External Order ID: ${dup.external_order_id}`);
      console.log(`  Count: ${dup.count} orders`);
      console.log(`  Store IDs: ${storeIds.join(', ')}`);
      console.log(`  Order IDs: ${orderIds.join(', ')}`);
      
      // Check if they're from the same store (shouldn't happen due to unique constraint)
      const uniqueStores = new Set(storeIds);
      if (uniqueStores.size === 1) {
        console.log(`  ⚠️  WARNING: All orders are from the same store! This violates the unique constraint.`);
      }
      console.log('');
    }
  } else {
    console.log('✅ No duplicate orders found\n');
  }

  // 3. Check for duplicate order_numbers within the same store
  console.log('\n=== Checking for Duplicate Order Numbers Per Store ===\n');
  
  const duplicateOrderNumbers = await query<{
    store_id: number;
    store_code: string;
    order_number: string;
    count: string;
    order_ids: string;
  }>(
    `SELECT 
      o.store_id,
      s.code as store_code,
      o.order_number,
      COUNT(*) as count,
      array_agg(o.id ORDER BY o.id) as order_ids
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE o.order_number IS NOT NULL
      AND o.order_number != ''
    GROUP BY o.store_id, s.code, o.order_number
    HAVING COUNT(*) > 1
    ORDER BY o.store_id, o.order_number
    LIMIT 20`
  );

  if (duplicateOrderNumbers.length > 0) {
    console.log(`⚠️  Found ${duplicateOrderNumbers.length} duplicate order number groups:\n`);
    for (const dup of duplicateOrderNumbers) {
      const orderIds = typeof dup.order_ids === 'string'
        ? (dup.order_ids.startsWith('{') ? dup.order_ids.slice(1, -1).split(',').map(s => parseInt(s.trim())) : [parseInt(dup.order_ids)])
        : Array.isArray(dup.order_ids) ? dup.order_ids.map(id => typeof id === 'string' ? parseInt(id) : id) : [];
      
      console.log(`Store: ${dup.store_code} (ID: ${dup.store_id})`);
      console.log(`  Order Number: ${dup.order_number}`);
      console.log(`  Count: ${dup.count} orders`);
      console.log(`  Order IDs: ${orderIds.join(', ')}`);
      console.log(`  ⚠️  WARNING: This violates the unique constraint on (store_id, order_number)!`);
      console.log('');
    }
  } else {
    console.log('✅ No duplicate order numbers found within stores\n');
  }

  // 4. Check for stores without credentials
  console.log('\n=== Checking for Stores Without Credentials ===\n');
  
  const storesWithoutCreds = await query<{
    id: number;
    code: string;
    name: string;
    platform: string;
    order_count: string;
  }>(
    `SELECT 
      s.id,
      s.code,
      s.name,
      s.platform,
      COUNT(o.id) as order_count
    FROM stores s
    LEFT JOIN credentials c ON c.provider_type = s.platform 
      AND c.code = s.code
    LEFT JOIN orders o ON o.store_id = s.id
    WHERE s.is_active = TRUE
      AND c.id IS NULL
    GROUP BY s.id, s.code, s.name, s.platform
    ORDER BY s.platform, s.code`
  );

  if (storesWithoutCreds.length > 0) {
    console.log(`Found ${storesWithoutCreds.length} active stores without credentials:\n`);
    storesWithoutCreds.forEach(store => {
      console.log(`  - Store ${store.id}: ${store.code} (${store.name}) - ${store.platform} - ${store.order_count} orders`);
    });
    console.log('');
  } else {
    console.log('✅ All active stores have credentials\n');
  }

  // Summary
  console.log('\n=== Summary ===\n');
  console.log(`Duplicate stores: ${duplicateStores.length}`);
  console.log(`Duplicate order groups: ${duplicateOrders.length}`);
  console.log(`Duplicate order numbers: ${duplicateOrderNumbers.length}`);
  console.log(`Stores without credentials: ${storesWithoutCreds.length}`);

  if (duplicateStores.length > 0 || duplicateOrders.length > 0 || duplicateOrderNumbers.length > 0) {
    console.log('\n⚠️  Action needed: Run consolidation/deduplication migrations');
  } else {
    console.log('\n✅ No duplicates found - database is clean!');
  }

  process.exit(0);
}

main();

