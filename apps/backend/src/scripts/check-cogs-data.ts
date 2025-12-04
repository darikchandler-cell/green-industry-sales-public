/**
 * Check COGS/Pricing Data
 * 
 * Diagnostic script to check what pricing data exists in the database.
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { loadDbOnlyConfig } from '../utils/dbOnlyConfig.js';
import { initDatabase, query } from '../db.js';

async function checkCogsData(): Promise<void> {
  const config = loadDbOnlyConfig();
  initDatabase(config.databaseUrl);

  console.log('\n=== COGS/Pricing Data Check ===\n');

  // Check sku_price_history
  const priceHistoryCount = await query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM sku_price_history');
  console.log(`sku_price_history records: ${priceHistoryCount[0]?.cnt || 0}`);

  // Check sku_pricing table (if exists)
  try {
    const skuPricingCount = await query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM sku_pricing');
    console.log(`sku_pricing records: ${skuPricingCount[0]?.cnt || 0}`);
    
    if (parseInt(String(skuPricingCount[0]?.cnt || 0)) > 0) {
      const sample = await query<Record<string, unknown>>('SELECT * FROM sku_pricing LIMIT 5');
      console.log('\nSample sku_pricing:');
      console.table(sample);
    }
  } catch {
    console.log('sku_pricing table: does not exist');
  }

  // Check sku_catalog
  const catalogCount = await query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM sku_catalog');
  console.log(`sku_catalog records: ${catalogCount[0]?.cnt || 0}`);

  // Check order_items
  const itemsCount = await query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM order_items');
  console.log(`order_items records: ${itemsCount[0]?.cnt || 0}`);

  // Sample of top SKUs from orders
  const topSkus = await query<{ normalized_sku: string; cnt: number }>(
    `SELECT oi.normalized_sku, COUNT(*) as cnt 
     FROM order_items oi 
     GROUP BY oi.normalized_sku 
     ORDER BY cnt DESC 
     LIMIT 10`
  );
  console.log('\nTop 10 SKUs by order frequency:');
  console.table(topSkus);

  // Check if any orders have walmart or amazon platform
  const platformCounts = await query<{ platform: string; cnt: number }>(
    `SELECT s.platform, COUNT(*) as cnt 
     FROM orders o 
     JOIN stores s ON s.id = o.store_id 
     GROUP BY s.platform`
  );
  console.log('\nOrders by platform:');
  console.table(platformCounts);

  // Check Master Pricing CSV location
  console.log('\n=== Action Required ===');
  console.log('COGS data needs to be imported from the Master Pricing CSV.');
  console.log('Run the COGS import script to populate pricing data:');
  console.log('  npx tsx apps/backend/src/sync/importCogsFromCsv.ts "Master Pricing - Working.csv"\n');
}

checkCogsData()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Error:', error);
    process.exit(1);
  });

