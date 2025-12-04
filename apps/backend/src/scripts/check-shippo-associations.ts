/**
 * Check Shippo Store Associations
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

async function main() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  console.log('Checking Shippo Store Associations...\n');

  const associations = await query<{
    store_id: number;
    store_name: string;
    store_code: string;
    cred_name: string;
    cred_id: number;
  }>(
    `SELECT 
      ssa.store_id,
      s.name as store_name,
      s.code as store_code,
      c.name as cred_name,
      ssa.credential_id as cred_id
    FROM shippo_store_associations ssa
    JOIN stores s ON s.id = ssa.store_id
    JOIN credentials c ON c.id = ssa.credential_id
    ORDER BY s.name`
  );

  if (associations.length === 0) {
    console.log('❌ No Shippo store associations found!');
    console.log('\nTo create associations:');
    console.log('  1. Go to Credentials page in dashboard');
    console.log('  2. Find your Shippo credential');
    console.log('  3. Click the Link button (🔗)');
    console.log('  4. Select stores to associate');
  } else {
    console.log(`✅ Found ${associations.length} Shippo store association(s):\n`);
    associations.forEach((assoc, i) => {
      console.log(`  ${i + 1}. Store: ${assoc.store_name} (${assoc.store_code})`);
      console.log(`     Shippo Account: ${assoc.cred_name} (ID: ${assoc.cred_id})`);
      console.log(`     Store ID: ${assoc.store_id}\n`);
    });
  }

  // Check orders that need syncing
  const ordersNeedingSync = await query<{
    count: string;
    store_ids: string;
  }>(
    `SELECT 
      COUNT(*) as count,
      array_agg(DISTINCT store_id::text) as store_ids
    FROM orders
    WHERE shipping_cost_actual IS NULL
      AND total_shipping IS NOT NULL
      AND total_shipping > 0
      AND placed_at >= NOW() - INTERVAL '30 days'`
  );

  const orderCount = parseInt(ordersNeedingSync[0]?.count || '0');
  const storeIds = ordersNeedingSync[0]?.store_ids;

  console.log(`\nOrders needing Shippo sync (last 30 days): ${orderCount}`);
  if (orderCount > 0) {
    const storeIdsStr = Array.isArray(storeIds) ? storeIds.join(',') : (storeIds || '{}');
    console.log(`  Store IDs with orders: ${storeIdsStr}`);
    
    // Check which stores have associations
    const storeIdsArray = Array.isArray(storeIds) 
      ? storeIds.map(id => parseInt(String(id).trim()))
      : String(storeIds || '').replace(/[{}]/g, '').split(',').filter(Boolean).map(id => parseInt(id.trim()));
    const storesWithAssoc = associations.map(a => a.store_id);
    const storesWithoutAssoc = storeIdsArray.filter(id => !storesWithAssoc.includes(id));
    
    if (storesWithoutAssoc.length > 0) {
      console.log(`\n⚠️  Warning: ${storesWithoutAssoc.length} store(s) have orders but no Shippo association:`);
      for (const storeId of storesWithoutAssoc) {
        const storeInfo = await query<{ name: string; code: string }>(
          `SELECT name, code FROM stores WHERE id = $1`,
          [storeId]
        );
        if (storeInfo.length > 0) {
          console.log(`     - Store ID ${storeId}: ${storeInfo[0].name} (${storeInfo[0].code})`);
        }
      }
    }
  }
}

main().catch(console.error);

