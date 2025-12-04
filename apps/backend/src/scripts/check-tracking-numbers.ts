import 'dotenv/config';
import { query, initDatabase } from '../db.js';
import { loadConfig } from '../config.js';

async function checkTrackingNumbers() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  try {
    // Check orders with tracking numbers
    const ordersWithTracking = await query<{
      order_id: number;
      external_order_id: string;
      tracking_count: string;
      tracking_numbers: string;
    }>(`
      SELECT 
        otn.order_id,
        o.external_order_id,
        COUNT(otn.id) as tracking_count,
        STRING_AGG(otn.tracking_number, ', ') as tracking_numbers
      FROM order_tracking_numbers otn
      JOIN orders o ON o.id = otn.order_id
      GROUP BY otn.order_id, o.external_order_id
      ORDER BY tracking_count DESC
      LIMIT 10
    `);
    
    console.log('\n=== Orders with Multiple Tracking Numbers ===');
    if (ordersWithTracking.length === 0) {
      console.log('No orders with tracking numbers found in order_tracking_numbers table yet.');
      console.log('This is expected if the sync hasn\'t run since the migration.');
    } else {
      ordersWithTracking.forEach((order, idx) => {
        console.log(`\n${idx + 1}. Order ${order.external_order_id} (ID: ${order.order_id})`);
        console.log(`   Tracking Numbers (${order.tracking_count}): ${order.tracking_numbers}`);
      });
    }
    
    // Check total count
    const totalCount = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM order_tracking_numbers`
    );
    console.log(`\n=== Total Tracking Numbers Stored ===`);
    console.log(`Total: ${totalCount[0].count}`);
    
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : 'Unknown');
    process.exit(1);
  }
  
  process.exit(0);
}

checkTrackingNumbers();

