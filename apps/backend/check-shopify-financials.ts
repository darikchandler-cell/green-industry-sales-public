/**
 * Check Shopify Financial Data Status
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
  
  console.log('📊 Shopify Financial Data Status\n');
  console.log('='.repeat(60));
  
  // Check order items with COGS data
  const itemStats = await query<{
    total_items: string;
    items_with_cogs: string;
    items_with_profit: string;
    total_cogs: string;
    total_profit: string;
  }>(`
    SELECT 
      COUNT(*)::text as total_items,
      COUNT(CASE WHEN cogs_per_unit IS NOT NULL AND cogs_per_unit > 0 THEN 1 END)::text as items_with_cogs,
      COUNT(CASE WHEN line_profit IS NOT NULL THEN 1 END)::text as items_with_profit,
      COALESCE(SUM(line_cogs), 0)::text as total_cogs,
      COALESCE(SUM(line_profit), 0)::text as total_profit
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
  `);
  
  console.log('\n📦 Order Items:');
  console.log(`   Total items: ${itemStats[0].total_items}`);
  console.log(`   Items with COGS: ${itemStats[0].items_with_cogs}`);
  console.log(`   Items with Profit calc: ${itemStats[0].items_with_profit}`);
  console.log(`   Total COGS: $${parseFloat(itemStats[0].total_cogs).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  console.log(`   Total Profit: $${parseFloat(itemStats[0].total_profit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  
  // Check order-level shipping data
  const orderStats = await query<{
    total_orders: string;
    orders_with_shipping_cost: string;
    orders_with_shipping_profit: string;
    total_shipping_cost: string;
    total_shipping_profit: string;
  }>(`
    SELECT 
      COUNT(*)::text as total_orders,
      COUNT(CASE WHEN shipping_cost_actual IS NOT NULL AND shipping_cost_actual > 0 THEN 1 END)::text as orders_with_shipping_cost,
      COUNT(CASE WHEN shipping_profit IS NOT NULL THEN 1 END)::text as orders_with_shipping_profit,
      COALESCE(SUM(shipping_cost_actual), 0)::text as total_shipping_cost,
      COALESCE(SUM(shipping_profit), 0)::text as total_shipping_profit
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
  `);
  
  console.log('\n📦 Orders (Shipping):');
  console.log(`   Total orders: ${orderStats[0].total_orders}`);
  console.log(`   Orders with actual shipping cost: ${orderStats[0].orders_with_shipping_cost}`);
  console.log(`   Orders with shipping profit calc: ${orderStats[0].orders_with_shipping_profit}`);
  console.log(`   Total shipping cost: $${parseFloat(orderStats[0].total_shipping_cost).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  console.log(`   Total shipping profit: $${parseFloat(orderStats[0].total_shipping_profit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  
  // Sample items without COGS
  const missingCogs = await query<{
    normalized_sku: string;
    title: string;
    count: string;
  }>(`
    SELECT 
      oi.normalized_sku,
      oi.title,
      COUNT(*)::text as count
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
      AND (oi.cogs_per_unit IS NULL OR oi.cogs_per_unit = 0)
      AND oi.normalized_sku IS NOT NULL
      AND oi.normalized_sku != ''
    GROUP BY oi.normalized_sku, oi.title
    ORDER BY COUNT(*) DESC
    LIMIT 10
  `);
  
  if (missingCogs.length > 0) {
    console.log('\n⚠️  Top SKUs Missing COGS:');
    missingCogs.forEach(item => {
      console.log(`   - ${item.normalized_sku}: ${item.count} items (${item.title?.substring(0, 40) || 'No title'}...)`);
    });
  }
  
  // Check SKU pricing table
  const pricingStats = await query<{
    total_skus: string;
    skus_with_cogs: string;
  }>(`
    SELECT 
      COUNT(DISTINCT normalized_sku)::text as total_skus,
      COUNT(DISTINCT CASE WHEN cogs IS NOT NULL AND cogs > 0 THEN normalized_sku END)::text as skus_with_cogs
    FROM sku_catalog
  `);
  
  console.log('\n📋 SKU Catalog:');
  console.log(`   Total SKUs: ${pricingStats[0].total_skus}`);
  console.log(`   SKUs with COGS: ${pricingStats[0].skus_with_cogs}`);
  
  // Check sku_pricing table
  const skuPricingStats = await query<{
    total_entries: string;
  }>(`
    SELECT COUNT(*)::text as total_entries FROM sku_pricing
  `);
  
  console.log(`   SKU Pricing entries: ${skuPricingStats[0].total_entries}`);
  
  console.log('\n' + '='.repeat(60));
  
  process.exit(0);
}

check();

