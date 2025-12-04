import 'dotenv/config';
import { query, initDatabase } from '../db.js';
import { loadConfig } from '../config.js';

async function testAPITracking() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  try {
    // Find an order with tracking numbers to test
    const testOrder = await query<{
      id: number;
      external_order_id: string;
    }>(`
      SELECT o.id, o.external_order_id
      FROM orders o
      JOIN order_tracking_numbers otn ON otn.order_id = o.id
      WHERE o.shipping_cost_actual IS NOT NULL
      LIMIT 1
    `);
    
    if (testOrder.length === 0) {
      console.log('No orders with tracking numbers found');
      process.exit(0);
    }
    
    const order = testOrder[0];
    console.log(`\n=== Testing Order ${order.external_order_id} (ID: ${order.id}) ===\n`);
    
    // Simulate what the API does
    const trackingNumbers = await query<{
      id: number;
      trackingNumber: string;
      carrier: string | null;
      status: string | null;
      shippoTransactionId: string | null;
      createdAt: Date;
    }>(`
      SELECT 
        id, 
        tracking_number as "trackingNumber",
        carrier,
        status,
        shippo_transaction_id as "shippoTransactionId",
        created_at as "createdAt"
      FROM order_tracking_numbers
      WHERE order_id = $1
      ORDER BY created_at ASC
    `, [order.id]);
    
    console.log('✅ API would return tracking numbers:');
    console.log(JSON.stringify(trackingNumbers, null, 2));
    
    console.log(`\n✅ Total tracking numbers: ${trackingNumbers.length}`);
    
    if (trackingNumbers.length > 0) {
      console.log('\n✅ Tracking numbers formatted for display:');
      trackingNumbers.forEach((tn, idx) => {
        console.log(`  ${idx + 1}. ${tn.trackingNumber}${tn.carrier ? ` (${tn.carrier})` : ''}${tn.status ? ` - ${tn.status}` : ''}`);
      });
    }
    
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : 'Unknown');
    process.exit(1);
  }
  
  process.exit(0);
}

testAPITracking();

