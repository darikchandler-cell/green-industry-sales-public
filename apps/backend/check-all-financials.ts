/**
 * Check All Financial Data Sources and Status
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';

async function check() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  console.log('📊 Complete Financial Data Status\n');
  console.log('='.repeat(70));
  
  // Check all tables that might have COGS data
  console.log('\n📋 COGS Data Sources:');
  
  // 1. sku_pricing table
  const skuPricing = await query<{ count: string }>(`SELECT COUNT(*)::text as count FROM sku_pricing`);
  console.log(`   sku_pricing entries: ${skuPricing[0].count}`);
  
  // 2. sku_catalog table (check if it has cogs)
  const skuCatalog = await query<{ count: string }>(`
    SELECT COUNT(*)::text as count FROM sku_catalog WHERE normalized_sku IS NOT NULL
  `);
  console.log(`   sku_catalog entries: ${skuCatalog[0].count}`);
  
  // 3. Check for any other tables with 'cogs' or 'cost' in name
  const tables = await query<{ table_name: string }>(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND (table_name LIKE '%cogs%' OR table_name LIKE '%cost%' OR table_name LIKE '%price%')
  `);
  console.log(`   Tables with cogs/cost/price in name: ${tables.map(t => t.table_name).join(', ') || 'None'}`);
  
  // Sample from sku_pricing to see structure
  const samplePricing = await query<{
    normalized_sku: string;
    vendor: string;
    cogs_price: number;
  }>(`SELECT normalized_sku, vendor, cogs_price FROM sku_pricing LIMIT 3`);
  
  if (samplePricing.length > 0) {
    console.log('\n   Sample sku_pricing data:');
    samplePricing.forEach(p => {
      console.log(`     - ${p.normalized_sku}: $${parseFloat(String(p.cogs_price)).toFixed(2)} (${p.vendor})`);
    });
  }
  
  // Shopify Financial Summary
  console.log('\n' + '='.repeat(70));
  console.log('📊 SHOPIFY FINANCIAL SUMMARY:');
  
  const shopifyStats = await query<{
    total_orders: string;
    total_items: string;
    items_with_cogs: string;
    total_revenue: string;
    total_cogs: string;
    total_profit: string;
    orders_with_shipping: string;
  }>(`
    SELECT 
      COUNT(DISTINCT o.id)::text as total_orders,
      COUNT(oi.id)::text as total_items,
      COUNT(CASE WHEN oi.cogs_per_unit > 0 THEN 1 END)::text as items_with_cogs,
      COALESCE(SUM(oi.line_total), 0)::text as total_revenue,
      COALESCE(SUM(oi.line_cogs), 0)::text as total_cogs,
      COALESCE(SUM(oi.line_profit), 0)::text as total_profit,
      COUNT(DISTINCT CASE WHEN o.shipping_cost_actual > 0 THEN o.id END)::text as orders_with_shipping
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    LEFT JOIN order_items oi ON oi.order_id = o.id
    WHERE s.platform = 'shopify'
  `);
  
  const revenue = parseFloat(shopifyStats[0].total_revenue);
  const cogs = parseFloat(shopifyStats[0].total_cogs);
  const profit = parseFloat(shopifyStats[0].total_profit);
  const margin = revenue > 0 ? (profit / revenue * 100).toFixed(1) : '0.0';
  
  console.log(`\n   Orders: ${shopifyStats[0].total_orders}`);
  console.log(`   Items: ${shopifyStats[0].total_items}`);
  console.log(`   Items with COGS: ${shopifyStats[0].items_with_cogs} (${(parseInt(shopifyStats[0].items_with_cogs) / parseInt(shopifyStats[0].total_items) * 100).toFixed(1)}%)`);
  console.log(`   Orders with Shipping Cost: ${shopifyStats[0].orders_with_shipping}`);
  console.log(`\n   Revenue: $${revenue.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  console.log(`   COGS: $${cogs.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  console.log(`   Gross Profit: $${profit.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  console.log(`   Margin: ${margin}%`);
  
  // By year
  const yearly = await query<{
    year: number;
    orders: string;
    revenue: string;
    cogs: string;
    profit: string;
  }>(`
    SELECT 
      EXTRACT(YEAR FROM o.placed_at)::int as year,
      COUNT(DISTINCT o.id)::text as orders,
      COALESCE(SUM(oi.line_total), 0)::text as revenue,
      COALESCE(SUM(oi.line_cogs), 0)::text as cogs,
      COALESCE(SUM(oi.line_profit), 0)::text as profit
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    LEFT JOIN order_items oi ON oi.order_id = o.id
    WHERE s.platform = 'shopify'
    GROUP BY EXTRACT(YEAR FROM o.placed_at)
    ORDER BY year DESC
  `);
  
  console.log('\n📅 By Year:');
  console.log('   Year    | Orders |    Revenue    |     COGS      |    Profit     | Margin');
  console.log('   ' + '-'.repeat(75));
  yearly.forEach(y => {
    const rev = parseFloat(y.revenue);
    const cg = parseFloat(y.cogs);
    const pf = parseFloat(y.profit);
    const mg = rev > 0 ? (pf / rev * 100).toFixed(1) : '0.0';
    console.log(`   ${y.year}   |  ${y.orders.padStart(4)} | $${rev.toLocaleString('en-US', { minimumFractionDigits: 2 }).padStart(11)} | $${cg.toLocaleString('en-US', { minimumFractionDigits: 2 }).padStart(11)} | $${pf.toLocaleString('en-US', { minimumFractionDigits: 2 }).padStart(11)} | ${mg}%`);
  });
  
  // Top 10 SKUs missing COGS
  console.log('\n⚠️  Top 10 SKUs Missing COGS (by revenue):');
  const missingCogs = await query<{
    normalized_sku: string;
    title: string;
    count: string;
    revenue: string;
  }>(`
    SELECT 
      oi.normalized_sku,
      MAX(oi.title) as title,
      COUNT(*)::text as count,
      COALESCE(SUM(oi.line_total), 0)::text as revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
      AND (oi.cogs_per_unit IS NULL OR oi.cogs_per_unit = 0)
      AND oi.normalized_sku IS NOT NULL
      AND oi.normalized_sku != ''
    GROUP BY oi.normalized_sku
    ORDER BY SUM(oi.line_total) DESC NULLS LAST
    LIMIT 10
  `);
  
  if (missingCogs.length > 0) {
    missingCogs.forEach(item => {
      const rev = parseFloat(item.revenue);
      console.log(`   - ${item.normalized_sku}: ${item.count} items, $${rev.toFixed(2)} revenue`);
    });
  } else {
    console.log('   All SKUs have COGS! ✅');
  }
  
  console.log('\n' + '='.repeat(70));
  
  process.exit(0);
}

check().catch(err => {
  console.error('❌ Check failed:', err);
  process.exit(1);
});

