/**
 * Check pricing database state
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

async function checkPricing() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  const skuCount = await query<{ count: string }>('SELECT COUNT(DISTINCT normalized_sku) as count FROM sku_catalog');
  const pricingCount = await query<{ count: string }>('SELECT COUNT(*) as count FROM sku_pricing');
  const vendorCount = await query<{ count: string }>('SELECT COUNT(DISTINCT vendor) as count FROM sku_pricing');
  const samplePrices = await query<{ normalized_sku: string; vendor: string; cogs_price: number }>(
    'SELECT normalized_sku, vendor, cogs_price FROM sku_pricing LIMIT 5'
  );
  
  console.log('SKU Catalog:', skuCount[0].count, 'SKUs');
  console.log('Pricing Records:', pricingCount[0].count, 'records');
  console.log('Vendors:', vendorCount[0].count, 'vendors');
  console.log('\nSample prices:');
  samplePrices.forEach(p => {
    console.log(`  ${p.normalized_sku} - ${p.vendor}: $${p.cogs_price}`);
  });
}

checkPricing()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Failed:', error);
    process.exit(1);
  });

