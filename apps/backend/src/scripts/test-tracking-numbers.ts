import 'dotenv/config';
import { query, initDatabase } from '../db.js';
import { loadConfig } from '../config.js';

async function testTrackingNumbers() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  try {
    // Find an order that was recently synced with tracking numbers
    const recentOrder = await query<{
      id: number;
      external_order_id: string;
      tracking_count: string;
    }>(`
      SELECT 
        o.id, 
        o.external_order_id, 
        COUNT(otn.id) as tracking_count
      FROM orders o
      LEFT JOIN order_tracking_numbers otn ON otn.order_id = o.id
      WHERE o.shipping_cost_actual IS NOT NULL
      GROUP BY o.id, o.external_order_id
      ORDER BY o.updated_row_at DESC
      LIMIT 5
    `);
    
    console.log('\n=== Recent Orders with Tracking Numbers ===');
    recentOrder.forEach((o, idx) => {
      console.log(`${idx + 1}. Order ${o.external_order_id} (ID: ${o.id}) - ${o.tracking_count} tracking number(s)`);
    });
    
    // Get detailed tracking info for the first order
    if (recentOrder.length > 0) {
      const firstOrder = recentOrder[0];
      const trackingDetails = await query<{
        id: number;
        tracking_number: string;
        carrier: string | null;
        status: string | null;
        shippo_transaction_id: string | null;
        created_at: Date;
      }>(`
        SELECT 
          id,
          tracking_number,
          carrier,
          status,
          shippo_transaction_id,
          created_at
        FROM order_tracking_numbers
        WHERE order_id = $1
        ORDER BY created_at ASC
      `, [firstOrder.id]);
      
      console.log(`\n=== Tracking Details for Order ${firstOrder.external_order_id} ===`);
      trackingDetails.forEach((tn, idx) => {
        console.log(`\n  Tracking #${idx + 1}:`);
        console.log(`    Number: ${tn.tracking_number}`);
        console.log(`    Carrier: ${tn.carrier || 'N/A'}`);
        console.log(`    Status: ${tn.status || 'N/A'}`);
        console.log(`    Shippo Transaction ID: ${tn.shippo_transaction_id || 'N/A'}`);
        console.log(`    Created: ${tn.created_at}`);
      });
    }
    
    // Find orders with multiple tracking numbers
    const multiTracking = await query<{
      id: number;
      external_order_id: string;
      tracking_count: string;
      tracking_numbers: string;
    }>(`
      SELECT 
        o.id,
        o.external_order_id,
        COUNT(otn.id) as tracking_count,
        STRING_AGG(otn.tracking_number, ', ') as tracking_numbers
      FROM orders o
      JOIN order_tracking_numbers otn ON otn.order_id = o.id
      GROUP BY o.id, o.external_order_id
      HAVING COUNT(otn.id) > 1
      ORDER BY tracking_count DESC
      LIMIT 5
    `);
    
    console.log('\n=== Orders with Multiple Tracking Numbers ===');
    if (multiTracking.length === 0) {
      console.log('  None found yet (this is expected if no orders have copy labels)');
      console.log('  When an order has multiple Shippo labels, they will appear here');
    } else {
      multiTracking.forEach((o, idx) => {
        console.log(`\n${idx + 1}. Order ${o.external_order_id} (ID: ${o.id}) - ${o.tracking_count} tracking numbers:`);
        console.log(`   ${o.tracking_numbers}`);
      });
    }
    
    // Summary stats
    const stats = await query<{
      total_orders: string;
      orders_with_tracking: string;
      total_tracking_numbers: string;
      avg_per_order: string;
    }>(`
      SELECT 
        COUNT(DISTINCT o.id) as total_orders,
        COUNT(DISTINCT CASE WHEN otn.id IS NOT NULL THEN o.id END) as orders_with_tracking,
        COUNT(otn.id) as total_tracking_numbers,
        ROUND(COUNT(otn.id)::numeric / NULLIF(COUNT(DISTINCT CASE WHEN otn.id IS NOT NULL THEN o.id END), 0), 2) as avg_per_order
      FROM orders o
      LEFT JOIN order_tracking_numbers otn ON otn.order_id = o.id
      WHERE o.shipping_cost_actual IS NOT NULL
    `);
    
    console.log('\n=== Summary Statistics ===');
    console.log(`Total orders with shipping costs: ${stats[0].total_orders}`);
    console.log(`Orders with tracking numbers: ${stats[0].orders_with_tracking}`);
    console.log(`Total tracking numbers stored: ${stats[0].total_tracking_numbers}`);
    console.log(`Average tracking numbers per order: ${stats[0].avg_per_order || '0'}`);
    
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : 'Unknown');
    process.exit(1);
  }
  
  process.exit(0);
}

testTrackingNumbers();

