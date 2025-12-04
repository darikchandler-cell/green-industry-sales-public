/**
 * Check SKU Matching Between Orders and Pricing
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

async function check(): Promise<void> {
  const config = loadDbOnlyConfig();
  initDatabase(config.databaseUrl);

  console.log('\n=== SKU Matching Check ===\n');

  // Check if order SKUs match sku_pricing SKUs
  const matchCount = await query<{ matched: number }>(
    `SELECT COUNT(DISTINCT oi.normalized_sku) as matched 
     FROM order_items oi 
     WHERE oi.normalized_sku IN (SELECT normalized_sku FROM sku_pricing)`
  );
  console.log('Order SKUs with COGS in sku_pricing:', matchCount[0]?.matched || 0);
  
  const totalOrderSkus = await query<{ cnt: number }>(
    'SELECT COUNT(DISTINCT normalized_sku) as cnt FROM order_items'
  );
  console.log('Total unique order SKUs:', totalOrderSkus[0]?.cnt || 0);

  // SKUs without COGS
  const missingCogs = await query<{ normalized_sku: string; cnt: number }>(
    `SELECT oi.normalized_sku, COUNT(*) as cnt 
     FROM order_items oi 
     WHERE oi.normalized_sku NOT IN (SELECT normalized_sku FROM sku_pricing)
     GROUP BY oi.normalized_sku
     ORDER BY cnt DESC
     LIMIT 20`
  );
  console.log('\nTop 20 SKUs without COGS data:');
  console.table(missingCogs);

  // Test the function get_lowest_cogs_for_sku
  const testSkus = ['PCWIFI', 'WRCLIKTR', 'WAND'];
  console.log('\nTesting get_lowest_cogs_for_sku function:');
  for (const sku of testSkus) {
    const result = await query<{ cogs: number }>(
      'SELECT get_lowest_cogs_for_sku($1, NOW()) as cogs',
      [sku]
    );
    console.log(`  ${sku}: $${result[0]?.cogs || 0}`);
  }

  // Check if COGS exists in sku_pricing for test SKUs
  console.log('\nChecking sku_pricing table for test SKUs:');
  for (const sku of testSkus) {
    const result = await query<{ cogs_price: number }>(
      'SELECT cogs_price FROM sku_pricing WHERE normalized_sku = $1 LIMIT 1',
      [sku]
    );
    console.log(`  ${sku}: ${result.length > 0 ? `$${result[0]?.cogs_price}` : 'NOT FOUND'}`);
  }
}

check()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Error:', error);
    process.exit(1);
  });

