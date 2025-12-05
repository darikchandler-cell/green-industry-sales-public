/**
 * Backfill COGS and Margins for Shopify Orders
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';

async function backfill() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  console.log('📊 Backfilling COGS and Margins for Shopify Orders\n');
  console.log('='.repeat(60));
  
  // Step 1: Check SKU pricing data
  console.log('\n📋 Step 1: Checking SKU pricing data...');
  
  const pricingCount = await query<{ count: string }>(`
    SELECT COUNT(*)::text as count FROM sku_pricing
  `);
  console.log(`   SKU Pricing entries: ${pricingCount[0].count}`);
  
  // Sample pricing entries
  const samplePricing = await query<{
    normalized_sku: string;
    vendor: string;
    cogs_price: number;
  }>(`
    SELECT normalized_sku, vendor, cogs_price
    FROM sku_pricing
    ORDER BY cogs_price DESC
    LIMIT 5
  `);
  
  if (samplePricing.length > 0) {
    console.log('   Sample pricing:');
    samplePricing.forEach(p => {
      console.log(`     - ${p.normalized_sku}: $${parseFloat(String(p.cogs_price)).toFixed(2)} (${p.vendor})`);
    });
  }
  
  // Step 2: Update COGS for order items using SQL function
  console.log('\n📋 Step 2: Updating COGS for all Shopify order items...');
  
  const cogsResult = await query<{ count: string }>(`
    WITH updated AS (
      UPDATE order_items oi
      SET 
        cogs_per_unit = get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at),
        line_cogs = get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE oi.order_id = o.id
        AND s.platform = 'shopify'
      RETURNING 1
    )
    SELECT COUNT(*)::text as count FROM updated
  `);
  console.log(`   Updated COGS for ${cogsResult[0].count} order items`);
  
  // Step 3: Update line profit (Shopify has no platform fee)
  console.log('\n📋 Step 3: Updating line profit for Shopify items...');
  
  const profitResult = await query<{ count: string }>(`
    WITH updated AS (
      UPDATE order_items oi
      SET line_profit = COALESCE(oi.line_total, 0) - COALESCE(oi.line_cogs, 0)
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE oi.order_id = o.id
        AND s.platform = 'shopify'
      RETURNING 1
    )
    SELECT COUNT(*)::text as count FROM updated
  `);
  console.log(`   Updated profit for ${profitResult[0].count} order items`);
  
  // Step 4: Verify results
  console.log('\n📋 Step 4: Verifying results...');
  
  const verifyResult = await query<{
    total_items: string;
    items_with_cogs: string;
    items_with_profit: string;
    total_revenue: string;
    total_cogs: string;
    total_profit: string;
  }>(`
    SELECT 
      COUNT(*)::text as total_items,
      COUNT(CASE WHEN cogs_per_unit IS NOT NULL AND cogs_per_unit > 0 THEN 1 END)::text as items_with_cogs,
      COUNT(CASE WHEN line_profit IS NOT NULL THEN 1 END)::text as items_with_profit,
      COALESCE(SUM(line_total), 0)::text as total_revenue,
      COALESCE(SUM(line_cogs), 0)::text as total_cogs,
      COALESCE(SUM(line_profit), 0)::text as total_profit
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
  `);
  
  console.log('\n✅ Final Shopify Financial Summary:');
  console.log(`   Total items: ${verifyResult[0].total_items}`);
  console.log(`   Items with COGS: ${verifyResult[0].items_with_cogs} (${(parseInt(verifyResult[0].items_with_cogs) / parseInt(verifyResult[0].total_items) * 100).toFixed(1)}%)`);
  console.log(`   Items with Profit: ${verifyResult[0].items_with_profit}`);
  console.log(`   Total Revenue: $${parseFloat(verifyResult[0].total_revenue).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  console.log(`   Total COGS: $${parseFloat(verifyResult[0].total_cogs).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  console.log(`   Total Profit: $${parseFloat(verifyResult[0].total_profit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  
  const marginPct = parseFloat(verifyResult[0].total_revenue) > 0 
    ? (parseFloat(verifyResult[0].total_profit) / parseFloat(verifyResult[0].total_revenue) * 100).toFixed(1)
    : '0.0';
  console.log(`   Gross Margin: ${marginPct}%`);
  
  // Show SKUs still missing COGS
  const missingCogs = await query<{
    normalized_sku: string;
    title: string;
    count: string;
    revenue: string;
  }>(`
    SELECT 
      oi.normalized_sku,
      oi.title,
      COUNT(*)::text as count,
      COALESCE(SUM(oi.line_total), 0)::text as revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
      AND (oi.cogs_per_unit IS NULL OR oi.cogs_per_unit = 0)
      AND oi.normalized_sku IS NOT NULL
      AND oi.normalized_sku != ''
    GROUP BY oi.normalized_sku, oi.title
    ORDER BY SUM(oi.line_total) DESC NULLS LAST
    LIMIT 10
  `);
  
  if (missingCogs.length > 0) {
    console.log('\n⚠️  Top SKUs Still Missing COGS (need pricing data):');
    missingCogs.forEach(item => {
      const rev = parseFloat(item.revenue).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      console.log(`   - ${item.normalized_sku}: ${item.count} items, $${rev} revenue`);
      console.log(`     ${item.title?.substring(0, 50) || 'No title'}...`);
    });
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('✅ COGS backfill complete!');
  
  process.exit(0);
}

backfill().catch(err => {
  console.error('❌ Backfill failed:', err);
  process.exit(1);
});

