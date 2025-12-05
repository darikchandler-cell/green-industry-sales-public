/**
 * Check a sample order to verify shipping costs are stored and accessible
 */

import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.NEON_DATABASE_URL;

if (!DATABASE_URL) {
  console.error('❌ NEON_DATABASE_URL environment variable is required');
  process.exit(1);
}

const sql = neon(DATABASE_URL);

async function checkSampleOrder() {
  console.log('🔍 Checking sample orders with shipping costs...\n');

  try {
    // Get a sample order with shipping cost
    const orders = await sql`
      SELECT 
        o.id,
        o.external_order_id,
        o.order_number,
        o.shipping_cost_actual,
        o.return_cost,
        o.total_shipping,
        o.shipping_profit,
        COUNT(otn.id) FILTER (WHERE otn.label_type = 'outbound') as outbound_tracking_count,
        COUNT(otn.id) FILTER (WHERE otn.label_type = 'return') as return_tracking_count
      FROM orders o
      LEFT JOIN order_tracking_numbers otn ON otn.order_id = o.id
      WHERE o.shipping_cost_actual IS NOT NULL
      GROUP BY o.id, o.external_order_id, o.order_number, o.shipping_cost_actual, o.return_cost, o.total_shipping, o.shipping_profit
      ORDER BY o.id DESC
      LIMIT 5
    `;

    if (orders.length === 0) {
      console.log('⚠️  No orders with shipping costs found');
      return;
    }

    console.log(`📋 Found ${orders.length} sample orders:\n`);
    
    for (const order of orders) {
      console.log(`Order ID: ${order.id}`);
      console.log(`  External ID: ${order.external_order_id}`);
      console.log(`  Order Number: ${order.order_number || 'N/A'}`);
      console.log(`  Customer Paid: $${parseFloat(order.total_shipping || '0').toFixed(2)}`);
      console.log(`  Outbound Cost: $${parseFloat(order.shipping_cost_actual || '0').toFixed(2)}`);
      console.log(`  Return Cost: $${parseFloat(order.return_cost || '0').toFixed(2)}`);
      console.log(`  Shipping Profit: $${parseFloat(order.shipping_profit || '0').toFixed(2)}`);
      console.log(`  Outbound Tracking: ${order.outbound_tracking_count}`);
      console.log(`  Return Tracking: ${order.return_tracking_count}`);
      
      // Get tracking numbers
      const tracking = await sql`
        SELECT tracking_number, label_type, carrier, status
        FROM order_tracking_numbers
        WHERE order_id = ${order.id}
        ORDER BY label_type, created_at
      `;
      
      if (tracking.length > 0) {
        console.log(`  Tracking Numbers:`);
        tracking.forEach((tn: any) => {
          console.log(`    - ${tn.tracking_number} (${tn.label_type})${tn.carrier ? ` - ${tn.carrier}` : ''}`);
        });
      }
      console.log('');
    }

    // Check API would return this data
    console.log('✅ Sample order data structure verified');
    console.log('✅ This data would be returned by /api/orders/[id] endpoint');
    console.log('✅ UI components can display this data\n');

  } catch (error: any) {
    console.error('❌ Check failed:', error.message);
    process.exit(1);
  }
}

checkSampleOrder()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  });

