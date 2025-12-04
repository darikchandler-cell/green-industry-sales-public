/**
 * Verify Margin Calculations
 * 
 * Verify the margin calculations are correct on sample orders.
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

interface OrderRow {
  id: number;
  order_number: string;
  total_gross: string;
  platform_fee: string;
  total_cogs: string;
  net_margin: string;
  shipping_cost_actual: string | null;
  platform: string;
}

interface ItemRow {
  normalized_sku: string;
  quantity: number;
  line_total: string;
  cogs_per_unit: string;
  line_cogs: string;
  line_profit: string;
}

async function verify(): Promise<void> {
  const config = loadDbOnlyConfig();
  initDatabase(config.databaseUrl);

  console.log('\n=== Margin Verification ===\n');

  // Check a Walmart order sample
  const walmartOrders = await query<OrderRow>(
    `SELECT 
      o.id, o.order_number, o.total_gross, o.platform_fee, o.total_cogs, 
      o.net_margin, o.shipping_cost_actual, s.platform
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'walmart'
    LIMIT 1`
  );
  
  if (walmartOrders.length > 0) {
    const order = walmartOrders[0];
    console.log('Sample Walmart Order:');
    console.log('  Order #:', order.order_number);
    console.log('  Revenue:', `$${parseFloat(order.total_gross).toFixed(2)}`);
    console.log('  Platform Fee (15%):', `$${parseFloat(order.platform_fee).toFixed(2)}`);
    console.log('  COGS:', `$${parseFloat(order.total_cogs).toFixed(2)}`);
    console.log('  Shipping:', `$${parseFloat(order.shipping_cost_actual || '0').toFixed(2)}`);
    console.log('  Net Margin:', `$${parseFloat(order.net_margin).toFixed(2)}`);
    
    // Verify the calculation
    const revenue = parseFloat(order.total_gross);
    const platformFee = parseFloat(order.platform_fee);
    const cogs = parseFloat(order.total_cogs);
    const shipping = parseFloat(order.shipping_cost_actual || '0');
    const expectedMargin = revenue - platformFee - cogs - shipping;
    const storedMargin = parseFloat(order.net_margin);
    
    console.log('\n  Verification:');
    console.log('    Expected Platform Fee (15%):', `$${(revenue * 0.15).toFixed(2)}`);
    console.log('    Expected Net Margin:', `$${expectedMargin.toFixed(2)}`);
    console.log('    Stored Net Margin:', `$${storedMargin.toFixed(2)}`);
    console.log('    Match:', Math.abs(expectedMargin - storedMargin) < 0.01 ? '✅' : '❌');
    
    // Check order items
    const items = await query<ItemRow>(
      `SELECT 
        normalized_sku, quantity, line_total, 
        cogs_per_unit, line_cogs, line_profit
      FROM order_items
      WHERE order_id = $1`,
      [order.id]
    );
    
    console.log('\n  Order Items:');
    for (const item of items) {
      console.log(`    ${item.normalized_sku}:`);
      console.log(`      Qty: ${item.quantity}, Line Total: $${parseFloat(item.line_total).toFixed(2)}`);
      console.log(`      COGS/unit: $${parseFloat(item.cogs_per_unit || '0').toFixed(2)}, Line COGS: $${parseFloat(item.line_cogs || '0').toFixed(2)}`);
      console.log(`      Line Profit: $${parseFloat(item.line_profit || '0').toFixed(2)}`);
      
      // Verify item profit (for Walmart: line_total - line_cogs - line_total * 0.15)
      const lineTotal = parseFloat(item.line_total);
      const lineCogs = parseFloat(item.line_cogs || '0');
      const expectedProfit = lineTotal - lineCogs - (lineTotal * 0.15);
      console.log(`      Expected Profit: $${expectedProfit.toFixed(2)} ${Math.abs(expectedProfit - parseFloat(item.line_profit || '0')) < 0.01 ? '✅' : '❌'}`);
    }
  } else {
    console.log('No Walmart orders found');
  }

  // Check a WooCommerce order sample
  console.log('\n---\n');
  const wooOrders = await query<OrderRow>(
    `SELECT 
      o.id, o.order_number, o.total_gross, o.platform_fee, o.total_cogs, 
      o.net_margin, o.shipping_cost_actual, s.platform
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'woocommerce' AND o.total_cogs > 0
    LIMIT 1`
  );
  
  if (wooOrders.length > 0) {
    const order = wooOrders[0];
    console.log('Sample WooCommerce Order:');
    console.log('  Order #:', order.order_number);
    console.log('  Revenue:', `$${parseFloat(order.total_gross).toFixed(2)}`);
    console.log('  Platform Fee (0%):', `$${parseFloat(order.platform_fee).toFixed(2)}`);
    console.log('  COGS:', `$${parseFloat(order.total_cogs).toFixed(2)}`);
    console.log('  Shipping:', `$${parseFloat(order.shipping_cost_actual || '0').toFixed(2)}`);
    console.log('  Net Margin:', `$${parseFloat(order.net_margin).toFixed(2)}`);
    
    // Verify the calculation
    const revenue = parseFloat(order.total_gross);
    const platformFee = parseFloat(order.platform_fee);
    const cogs = parseFloat(order.total_cogs);
    const shipping = parseFloat(order.shipping_cost_actual || '0');
    const expectedMargin = revenue - platformFee - cogs - shipping;
    const storedMargin = parseFloat(order.net_margin);
    
    console.log('\n  Verification:');
    console.log('    Expected Net Margin:', `$${expectedMargin.toFixed(2)}`);
    console.log('    Stored Net Margin:', `$${storedMargin.toFixed(2)}`);
    console.log('    Match:', Math.abs(expectedMargin - storedMargin) < 0.01 ? '✅' : '❌');
  }

  // Summary statistics
  console.log('\n=== Summary Statistics ===\n');
  const stats = await query<{
    platform: string;
    order_count: number;
    avg_margin_pct: number;
    orders_with_cogs: number;
    orders_without_cogs: number;
  }>(
    `SELECT 
      s.platform,
      COUNT(*) as order_count,
      AVG(CASE WHEN o.total_gross > 0 THEN (o.net_margin / o.total_gross) * 100 ELSE 0 END) as avg_margin_pct,
      COUNT(CASE WHEN o.total_cogs > 0 THEN 1 END) as orders_with_cogs,
      COUNT(CASE WHEN o.total_cogs = 0 OR o.total_cogs IS NULL THEN 1 END) as orders_without_cogs
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
    GROUP BY s.platform`
  );
  
  console.log('Platform       | Orders | Avg Margin % | With COGS | Without COGS');
  console.log('---------------|--------|--------------|-----------|-------------');
  for (const row of stats) {
    console.log(
      `${row.platform.padEnd(14)} | ${String(row.order_count).padStart(6)} | ` +
      `${parseFloat(String(row.avg_margin_pct)).toFixed(2).padStart(11)}% | ` +
      `${String(row.orders_with_cogs).padStart(9)} | ${String(row.orders_without_cogs).padStart(12)}`
    );
  }
}

verify()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Error:', error);
    process.exit(1);
  });

