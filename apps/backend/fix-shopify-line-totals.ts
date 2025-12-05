/**
 * Fix Shopify Line Totals and Recalculate Profit
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';

async function fix() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  console.log('🔧 Fixing Shopify Line Totals and Profit\n');
  console.log('='.repeat(60));
  
  // Check current state
  console.log('\n📋 Current state:');
  const before = await query<{
    total_items: string;
    items_with_line_total: string;
    items_with_subtotal: string;
  }>(`
    SELECT 
      COUNT(*)::text as total_items,
      COUNT(CASE WHEN line_total IS NOT NULL AND line_total > 0 THEN 1 END)::text as items_with_line_total,
      COUNT(CASE WHEN line_subtotal IS NOT NULL AND line_subtotal > 0 THEN 1 END)::text as items_with_subtotal
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
  `);
  
  console.log(`   Items with line_total: ${before[0].items_with_line_total}/${before[0].total_items}`);
  console.log(`   Items with line_subtotal: ${before[0].items_with_subtotal}/${before[0].total_items}`);
  
  // Sample to see what data looks like
  const sample = await query<{
    normalized_sku: string;
    quantity: number;
    price_per_unit: number;
    line_subtotal: number;
    line_total: number;
  }>(`
    SELECT normalized_sku, quantity, price_per_unit, line_subtotal, line_total
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
    LIMIT 5
  `);
  
  console.log('\n   Sample data:');
  sample.forEach(s => {
    console.log(`     - ${s.normalized_sku}: qty=${s.quantity}, price=${s.price_per_unit}, subtotal=${s.line_subtotal}, total=${s.line_total}`);
  });
  
  // Fix: If line_total is null/0 but we have price_per_unit and quantity, calculate it
  console.log('\n📋 Fixing line_total from price_per_unit * quantity...');
  
  const fixResult = await query<{ count: string }>(`
    WITH updated AS (
      UPDATE order_items oi
      SET line_total = COALESCE(oi.line_subtotal, oi.price_per_unit * oi.quantity)
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE oi.order_id = o.id
        AND s.platform = 'shopify'
        AND (oi.line_total IS NULL OR oi.line_total = 0)
        AND oi.price_per_unit > 0
      RETURNING 1
    )
    SELECT COUNT(*)::text as count FROM updated
  `);
  console.log(`   Fixed ${fixResult[0].count} items`);
  
  // Also update line_subtotal if needed
  const fixSubtotal = await query<{ count: string }>(`
    WITH updated AS (
      UPDATE order_items oi
      SET line_subtotal = oi.price_per_unit * oi.quantity
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE oi.order_id = o.id
        AND s.platform = 'shopify'
        AND (oi.line_subtotal IS NULL OR oi.line_subtotal = 0)
        AND oi.price_per_unit > 0
      RETURNING 1
    )
    SELECT COUNT(*)::text as count FROM updated
  `);
  console.log(`   Fixed ${fixSubtotal[0].count} subtotals`);
  
  // Now recalculate profit
  console.log('\n📋 Recalculating profit...');
  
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
  console.log(`   Updated ${profitResult[0].count} profit calculations`);
  
  // Final verification
  console.log('\n✅ Final Shopify Financial Summary:');
  
  const final = await query<{
    total_items: string;
    items_with_cogs: string;
    total_revenue: string;
    total_cogs: string;
    total_profit: string;
  }>(`
    SELECT 
      COUNT(*)::text as total_items,
      COUNT(CASE WHEN cogs_per_unit IS NOT NULL AND cogs_per_unit > 0 THEN 1 END)::text as items_with_cogs,
      COALESCE(SUM(line_total), 0)::text as total_revenue,
      COALESCE(SUM(line_cogs), 0)::text as total_cogs,
      COALESCE(SUM(line_profit), 0)::text as total_profit
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
  `);
  
  const revenue = parseFloat(final[0].total_revenue);
  const cogs = parseFloat(final[0].total_cogs);
  const profit = parseFloat(final[0].total_profit);
  const marginPct = revenue > 0 ? (profit / revenue * 100).toFixed(1) : '0.0';
  
  console.log(`   Total items: ${final[0].total_items}`);
  console.log(`   Items with COGS: ${final[0].items_with_cogs} (${(parseInt(final[0].items_with_cogs) / parseInt(final[0].total_items) * 100).toFixed(1)}%)`);
  console.log(`   Total Revenue: $${revenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  console.log(`   Total COGS: $${cogs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  console.log(`   Total Profit: $${profit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  console.log(`   Gross Margin: ${marginPct}%`);
  
  // Year breakdown
  const yearly = await query<{
    year: number;
    revenue: string;
    cogs: string;
    profit: string;
  }>(`
    SELECT 
      EXTRACT(YEAR FROM o.placed_at)::int as year,
      COALESCE(SUM(oi.line_total), 0)::text as revenue,
      COALESCE(SUM(oi.line_cogs), 0)::text as cogs,
      COALESCE(SUM(oi.line_profit), 0)::text as profit
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
    GROUP BY EXTRACT(YEAR FROM o.placed_at)
    ORDER BY year DESC
  `);
  
  console.log('\n📅 By Year:');
  yearly.forEach(y => {
    const rev = parseFloat(y.revenue);
    const cgs = parseFloat(y.cogs);
    const pft = parseFloat(y.profit);
    const mrg = rev > 0 ? (pft / rev * 100).toFixed(1) : '0.0';
    console.log(`   ${y.year}: Revenue $${rev.toLocaleString('en-US', { minimumFractionDigits: 2 })} | COGS $${cgs.toLocaleString('en-US', { minimumFractionDigits: 2 })} | Profit $${pft.toLocaleString('en-US', { minimumFractionDigits: 2 })} (${mrg}%)`);
  });
  
  console.log('\n' + '='.repeat(60));
  
  process.exit(0);
}

fix().catch(err => {
  console.error('❌ Fix failed:', err);
  process.exit(1);
});

