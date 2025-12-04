import 'dotenv/config';
import { query, initDatabase } from '../db.js';
import { loadConfig } from '../config.js';

async function verifyBackfill() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  try {
    console.log('\n=== Backfill Verification Report ===\n');
    
    // 1. Check orders with shipping costs
    const ordersWithShipping = await query<{
      total: string;
      with_tracking: string;
      without_tracking: string;
    }>(`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN o.shipping_cost_actual IS NOT NULL THEN 1 END) as with_tracking,
        COUNT(CASE WHEN o.shipping_cost_actual IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM order_tracking_numbers otn WHERE otn.order_id = o.id
        ) THEN 1 END) as without_tracking
      FROM orders o
      WHERE o.total_shipping IS NOT NULL AND o.total_shipping > 0
    `);
    
    console.log('1. Orders with Shipping Costs:');
    console.log(`   Total orders with shipping: ${ordersWithShipping[0].total}`);
    console.log(`   Orders with actual costs: ${ordersWithShipping[0].with_tracking}`);
    console.log(`   Orders missing tracking numbers: ${ordersWithShipping[0].without_tracking}`);
    
    // 2. Check tracking numbers table
    const trackingStats = await query<{
      total_tracking: string;
      orders_with_tracking: string;
      orders_with_multiple: string;
    }>(`
      SELECT 
        COUNT(*) as total_tracking,
        COUNT(DISTINCT order_id) as orders_with_tracking,
        COUNT(DISTINCT CASE WHEN cnt > 1 THEN order_id END) as orders_with_multiple
      FROM (
        SELECT order_id, COUNT(*) as cnt
        FROM order_tracking_numbers
        GROUP BY order_id
      ) subq
    `);
    
    console.log('\n2. Tracking Numbers Table:');
    console.log(`   Total tracking numbers stored: ${trackingStats[0].total_tracking}`);
    console.log(`   Orders with tracking numbers: ${trackingStats[0].orders_with_tracking}`);
    console.log(`   Orders with multiple tracking numbers: ${trackingStats[0].orders_with_multiple || '0'}`);
    
    // 3. Check for orders that should have tracking but don't
    const missingTracking = await query<{
      id: number;
      external_order_id: string;
      shipping_cost_actual: number | null;
      tracking_number: string | null;
    }>(`
      SELECT 
        o.id,
        o.external_order_id,
        o.shipping_cost_actual,
        o.tracking_number
      FROM orders o
      WHERE o.shipping_cost_actual IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM order_tracking_numbers otn WHERE otn.order_id = o.id
        )
      LIMIT 10
    `);
    
    console.log('\n3. Orders with Shipping Costs but No Tracking Numbers:');
    if (missingTracking.length === 0) {
      console.log('   ✅ All orders with shipping costs have tracking numbers!');
    } else {
      console.log(`   ⚠️  Found ${missingTracking.length} orders missing tracking numbers:`);
      missingTracking.forEach(o => {
        console.log(`      Order ${o.external_order_id} (ID: ${o.id}) - Cost: $${o.shipping_cost_actual}`);
      });
    }
    
    // 4. Verify data accuracy - check sample orders
    const sampleOrders = await query<{
      id: number;
      external_order_id: string;
      shipping_cost_actual: number | null;
      tracking_count: string;
      tracking_numbers: string;
      old_tracking: string | null;
    }>(`
      SELECT 
        o.id,
        o.external_order_id,
        o.shipping_cost_actual,
        COUNT(otn.id) as tracking_count,
        STRING_AGG(otn.tracking_number, ', ') as tracking_numbers,
        o.tracking_number as old_tracking
      FROM orders o
      LEFT JOIN order_tracking_numbers otn ON otn.order_id = o.id
      WHERE o.shipping_cost_actual IS NOT NULL
      GROUP BY o.id, o.external_order_id, o.shipping_cost_actual, o.tracking_number
      ORDER BY o.updated_row_at DESC
      LIMIT 5
    `);
    
    console.log('\n4. Sample Orders Verification:');
    sampleOrders.forEach((order, idx) => {
      console.log(`\n   Order ${order.external_order_id} (ID: ${order.id}):`);
      console.log(`     Shipping Cost: $${order.shipping_cost_actual}`);
      console.log(`     Tracking Numbers in table: ${order.tracking_count}`);
      if (order.tracking_numbers) {
        console.log(`     Tracking: ${order.tracking_numbers}`);
      }
      if (order.old_tracking) {
        const matches = order.tracking_numbers?.includes(order.old_tracking);
        console.log(`     Old tracking matches: ${matches ? '✅' : '⚠️'}`);
      }
    });
    
    // 5. Check for data consistency
    const consistencyCheck = await query<{
      mismatched: string;
    }>(`
      SELECT COUNT(*) as mismatched
      FROM orders o
      WHERE o.tracking_number IS NOT NULL
        AND o.tracking_number != ''
        AND NOT EXISTS (
          SELECT 1 FROM order_tracking_numbers otn 
          WHERE otn.order_id = o.id 
            AND otn.tracking_number = o.tracking_number
        )
    `);
    
    console.log('\n5. Data Consistency Check:');
    if (parseInt(consistencyCheck[0].mismatched) === 0) {
      console.log('   ✅ All tracking numbers from orders table are in tracking_numbers table');
    } else {
      console.log(`   ⚠️  Found ${consistencyCheck[0].mismatched} mismatched tracking numbers`);
    }
    
    // 6. Summary
    console.log('\n=== Summary ===');
    const totalOrdersWithShipping = parseInt(ordersWithShipping[0].total);
    const ordersWithTracking = parseInt(trackingStats[0].orders_with_tracking);
    const missingCount = parseInt(ordersWithShipping[0].without_tracking);
    
    if (missingCount === 0 && parseInt(consistencyCheck[0].mismatched) === 0) {
      console.log('✅ Backfill is COMPLETE and ACCURATE!');
      console.log(`   - ${ordersWithTracking} orders have tracking numbers`);
      console.log(`   - All tracking numbers are properly stored`);
      console.log(`   - Data is consistent`);
    } else {
      console.log('⚠️  Backfill may need attention:');
      if (missingCount > 0) {
        console.log(`   - ${missingCount} orders with shipping costs are missing tracking numbers`);
      }
      if (parseInt(consistencyCheck[0].mismatched) > 0) {
        console.log(`   - ${consistencyCheck[0].mismatched} tracking numbers need to be synced`);
      }
    }
    
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : 'Unknown');
    process.exit(1);
  }
  
  process.exit(0);
}

verifyBackfill();

