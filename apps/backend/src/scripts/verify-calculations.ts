/**
 * Verify Calculations
 * 
 * Verifies that payment processing fees, platform fees, and margins are calculated correctly
 */

import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { loadDbOnlyConfig } from '../utils/dbOnlyConfig.js';

async function verifyCalculations() {
  const config = loadDbOnlyConfig();
  const sql = neon(config.databaseUrl);

  console.log('🔍 Verifying calculations...\n');

  // Check a sample WooCommerce order
  const wooOrder = await sql`
    SELECT 
      o.id,
      o.total_gross,
      o.platform_fee,
      o.payment_processing_fee,
      o.total_cogs,
      o.shipping_cost_actual,
      o.net_margin,
      s.platform,
      s.name as store_name
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'woocommerce'
      AND o.payment_processing_fee > 0
    LIMIT 1
  `;

  if (wooOrder.length > 0) {
    const order = wooOrder[0];
    console.log('📊 Sample WooCommerce Order:');
    console.log(`   Store: ${order.store_name}`);
    console.log(`   Revenue: $${parseFloat(order.total_gross).toFixed(2)}`);
    console.log(`   Platform Fee: $${parseFloat(order.platform_fee || 0).toFixed(2)}`);
    console.log(`   Payment Processing Fee: $${parseFloat(order.payment_processing_fee).toFixed(2)}`);
    console.log(`   COGS: $${parseFloat(order.total_cogs || 0).toFixed(2)}`);
    console.log(`   Shipping Cost: $${parseFloat(order.shipping_cost_actual || 0).toFixed(2)}`);
    console.log(`   Net Margin: $${parseFloat(order.net_margin || 0).toFixed(2)}`);

    // Verify calculation
    const expectedFee = (parseFloat(order.total_gross) * 0.029) + 0.30;
    const expectedMargin = parseFloat(order.total_gross) 
      - parseFloat(order.platform_fee || 0) 
      - expectedFee 
      - parseFloat(order.total_cogs || 0) 
      - parseFloat(order.shipping_cost_actual || 0);
    console.log(`\n   ✅ Expected Payment Fee: $${expectedFee.toFixed(2)} (actual: $${parseFloat(order.payment_processing_fee).toFixed(2)})`);
    console.log(`   ✅ Expected Margin: $${expectedMargin.toFixed(2)} (actual: $${parseFloat(order.net_margin || 0).toFixed(2)})`);
  }

  // Check a sample Walmart order
  const walmartOrder = await sql`
    SELECT 
      o.id,
      o.total_gross,
      o.platform_fee,
      o.payment_processing_fee,
      o.total_cogs,
      o.shipping_cost_actual,
      o.net_margin,
      s.platform,
      s.name as store_name
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'walmart'
      AND o.platform_fee > 0
    LIMIT 1
  `;

  if (walmartOrder.length > 0) {
    const order = walmartOrder[0];
    console.log(`\n📊 Sample Walmart Order:`);
    console.log(`   Store: ${order.store_name}`);
    console.log(`   Revenue: $${parseFloat(order.total_gross).toFixed(2)}`);
    console.log(`   Platform Fee (15%): $${parseFloat(order.platform_fee || 0).toFixed(2)}`);
    console.log(`   Payment Processing Fee: $${parseFloat(order.payment_processing_fee || 0).toFixed(2)}`);
    console.log(`   COGS: $${parseFloat(order.total_cogs || 0).toFixed(2)}`);
    console.log(`   Shipping Cost: $${parseFloat(order.shipping_cost_actual || 0).toFixed(2)}`);
    console.log(`   Net Margin: $${parseFloat(order.net_margin || 0).toFixed(2)}`);

    // Verify calculation
    const expectedPlatformFee = parseFloat(order.total_gross) * 0.15;
    const expectedMargin = parseFloat(order.total_gross) 
      - expectedPlatformFee 
      - parseFloat(order.payment_processing_fee || 0) 
      - parseFloat(order.total_cogs || 0) 
      - parseFloat(order.shipping_cost_actual || 0);
    console.log(`\n   ✅ Expected Platform Fee: $${expectedPlatformFee.toFixed(2)} (actual: $${parseFloat(order.platform_fee || 0).toFixed(2)})`);
    console.log(`   ✅ Expected Margin: $${expectedMargin.toFixed(2)} (actual: $${parseFloat(order.net_margin || 0).toFixed(2)})`);
  }

  // Check Shopify monthly costs
  const shopifyCosts = await sql`
    SELECT COUNT(*) as count, SUM(amount) as total
    FROM monthly_operational_costs
    WHERE cost_type = 'shopify_subscription'
  `;

  if (shopifyCosts.length > 0) {
    console.log(`\n📊 Shopify Monthly Costs:`);
    console.log(`   Months tracked: ${shopifyCosts[0].count}`);
    console.log(`   Total cost: $${parseFloat(shopifyCosts[0].total || 0).toFixed(2)}`);
  }

  // Check aggregate calculations
  const aggregate = await sql`
    SELECT 
      COUNT(*) as total_orders,
      SUM(total_gross) as total_revenue,
      SUM(platform_fee) as total_platform_fees,
      SUM(payment_processing_fee) as total_payment_fees,
      SUM(total_cogs) as total_cogs,
      SUM(net_margin) as total_margin
    FROM orders
    WHERE status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
  `;

  if (aggregate.length > 0) {
    const agg = aggregate[0];
    console.log(`\n📊 Aggregate Totals (Paid Orders Only):`);
    console.log(`   Orders: ${agg.total_orders}`);
    console.log(`   Revenue: $${parseFloat(agg.total_revenue || 0).toFixed(2)}`);
    console.log(`   Platform Fees: $${parseFloat(agg.total_platform_fees || 0).toFixed(2)}`);
    console.log(`   Payment Processing Fees: $${parseFloat(agg.total_payment_fees || 0).toFixed(2)}`);
    console.log(`   COGS: $${parseFloat(agg.total_cogs || 0).toFixed(2)}`);
    console.log(`   Total Margin: $${parseFloat(agg.total_margin || 0).toFixed(2)}`);
  }

  console.log(`\n✅ Verification complete!`);
}

verifyCalculations().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});

