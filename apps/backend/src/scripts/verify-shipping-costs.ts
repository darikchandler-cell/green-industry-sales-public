/**
 * Verify Shipping Costs Script
 * 
 * This script verifies that shipping costs are properly stored in the database
 * and checks the data quality.
 * 
 * Usage: npx tsx src/scripts/verify-shipping-costs.ts
 */

import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.NEON_DATABASE_URL;

if (!DATABASE_URL) {
  console.error('❌ NEON_DATABASE_URL environment variable is required');
  process.exit(1);
}

const sql = neon(DATABASE_URL);

async function verifyShippingCosts() {
  console.log('🔍 Verifying shipping costs in database...\n');

  try {
    // Check orders with shipping costs
    const ordersWithShipping = await sql`
      SELECT 
        COUNT(*) as total_orders,
        COUNT(CASE WHEN shipping_cost_actual IS NOT NULL THEN 1 END) as orders_with_outbound_cost,
        COUNT(CASE WHEN return_cost IS NOT NULL THEN 1 END) as orders_with_return_cost,
        COUNT(CASE WHEN shipping_cost_actual IS NOT NULL AND return_cost IS NOT NULL THEN 1 END) as orders_with_both,
        SUM(COALESCE(shipping_cost_actual, 0)) as total_outbound_cost,
        SUM(COALESCE(return_cost, 0)) as total_return_cost,
        SUM(COALESCE(shipping_cost_actual, 0) + COALESCE(return_cost, 0)) as total_shipping_costs
      FROM orders
      WHERE status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
    `;

    const stats = ordersWithShipping[0];
    console.log('📊 Order Statistics:');
    console.log(`  Total Orders: ${stats.total_orders}`);
    console.log(`  Orders with Outbound Cost: ${stats.orders_with_outbound_cost}`);
    console.log(`  Orders with Return Cost: ${stats.orders_with_return_cost}`);
    console.log(`  Orders with Both: ${stats.orders_with_both}`);
    console.log(`  Total Outbound Cost: $${parseFloat(stats.total_outbound_cost || '0').toFixed(2)}`);
    console.log(`  Total Return Cost: $${parseFloat(stats.total_return_cost || '0').toFixed(2)}`);
    console.log(`  Total Shipping Costs: $${parseFloat(stats.total_shipping_costs || '0').toFixed(2)}\n`);

    // Check tracking numbers
    const trackingStats = await sql`
      SELECT 
        COUNT(*) as total_tracking_numbers,
        COUNT(CASE WHEN label_type = 'outbound' THEN 1 END) as outbound_tracking,
        COUNT(CASE WHEN label_type = 'return' THEN 1 END) as return_tracking,
        COUNT(DISTINCT order_id) as orders_with_tracking
      FROM order_tracking_numbers
    `;

    const tracking = trackingStats[0];
    console.log('📦 Tracking Number Statistics:');
    console.log(`  Total Tracking Numbers: ${tracking.total_tracking_numbers}`);
    console.log(`  Outbound Tracking: ${tracking.outbound_tracking}`);
    console.log(`  Return Tracking: ${tracking.return_tracking}`);
    console.log(`  Orders with Tracking: ${tracking.orders_with_tracking}\n`);

    // Sample orders with both outbound and return costs
    const sampleOrders = await sql`
      SELECT 
        o.id,
        o.external_order_id,
        o.order_number,
        o.shipping_cost_actual,
        o.return_cost,
        o.total_shipping,
        COUNT(otn.id) FILTER (WHERE otn.label_type = 'outbound') as outbound_tracking_count,
        COUNT(otn.id) FILTER (WHERE otn.label_type = 'return') as return_tracking_count
      FROM orders o
      LEFT JOIN order_tracking_numbers otn ON otn.order_id = o.id
      WHERE o.return_cost IS NOT NULL AND o.return_cost > 0
      GROUP BY o.id, o.external_order_id, o.order_number, o.shipping_cost_actual, o.return_cost, o.total_shipping
      ORDER BY o.id DESC
      LIMIT 5
    `;

    if (sampleOrders.length > 0) {
      console.log('📋 Sample Orders with Return Costs:');
      sampleOrders.forEach((order: any) => {
        console.log(`  Order ${order.external_order_id} (${order.order_number || 'N/A'}):`);
        console.log(`    Outbound Cost: $${parseFloat(order.shipping_cost_actual || '0').toFixed(2)}`);
        console.log(`    Return Cost: $${parseFloat(order.return_cost || '0').toFixed(2)}`);
        console.log(`    Customer Paid: $${parseFloat(order.total_shipping || '0').toFixed(2)}`);
        console.log(`    Outbound Tracking: ${order.outbound_tracking_count}`);
        console.log(`    Return Tracking: ${order.return_tracking_count}`);
      });
      console.log('');
    }

    // Check for orders that need backfilling
    const needsBackfill = await sql`
      SELECT COUNT(*) as count
      FROM orders
      WHERE shipping_cost_actual IS NULL
        AND total_shipping > 0
        AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
        AND placed_at >= NOW() - INTERVAL '90 days'
    `;

    const backfillCount = needsBackfill[0].count;
    if (backfillCount > 0) {
      console.log(`⚠️  ${backfillCount} orders from last 90 days need shipping cost backfill\n`);
    } else {
      console.log('✅ All recent orders have shipping costs\n');
    }

    // Verify database schema
    console.log('🔧 Database Schema Verification:');
    const hasReturnCost = await sql`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'orders' 
        AND column_name = 'return_cost'
    `;
    console.log(`  return_cost column: ${hasReturnCost.length > 0 ? '✅ Exists' : '❌ Missing'}`);

    const hasLabelType = await sql`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'order_tracking_numbers' 
        AND column_name = 'label_type'
    `;
    console.log(`  label_type column: ${hasLabelType.length > 0 ? '✅ Exists' : '❌ Missing'}\n`);

    console.log('✅ Verification complete!');

  } catch (error) {
    console.error('❌ Verification failed:', error);
    process.exit(1);
  }
}

verifyShippingCosts()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  });

