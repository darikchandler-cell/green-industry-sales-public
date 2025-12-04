import 'dotenv/config';
import { query, initDatabase } from '../db.js';
import { loadConfig } from '../config.js';

async function checkUpdates() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  try {
    const result = await query<{
      total_orders: string;
      orders_with_tracking: string;
      orders_with_credential: string;
      orders_with_actual_cost: string;
    }>(`
      SELECT 
        COUNT(*) as total_orders,
        COUNT(tracking_number) as orders_with_tracking,
        COUNT(shippo_credential_id) as orders_with_credential,
        COUNT(CASE WHEN shipping_cost_actual IS NOT NULL THEN 1 END) as orders_with_actual_cost
      FROM orders
      WHERE shipping_cost_actual IS NOT NULL 
         OR tracking_number IS NOT NULL
         OR shippo_credential_id IS NOT NULL
    `);
    
    console.log('\n=== Shippo Updates Summary ===');
    console.log(JSON.stringify(result[0], null, 2));
    
    // Get recent updates
    const recent = await query<{
      id: number;
      external_order_id: string;
      tracking_number: string | null;
      shipping_cost_actual: number | null;
      shippo_credential_id: number | null;
      updated_row_at: Date;
    }>(`
      SELECT 
        id,
        external_order_id,
        tracking_number,
        shipping_cost_actual,
        shippo_credential_id,
        updated_row_at
      FROM orders
      WHERE shipping_cost_actual IS NOT NULL
         OR tracking_number IS NOT NULL
      ORDER BY updated_row_at DESC
      LIMIT 10
    `);
    
    console.log('\n=== Recent Updates (Last 10) ===');
    recent.forEach((order, idx) => {
      console.log(`\n${idx + 1}. Order ${order.external_order_id} (ID: ${order.id})`);
      console.log(`   Tracking: ${order.tracking_number || 'N/A'}`);
      console.log(`   Actual Cost: $${typeof order.shipping_cost_actual === 'number' ? order.shipping_cost_actual.toFixed(2) : order.shipping_cost_actual || 'N/A'}`);
      console.log(`   Credential ID: ${order.shippo_credential_id || 'N/A'}`);
      console.log(`   Updated: ${order.updated_row_at}`);
    });
    
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : 'Unknown');
    process.exit(1);
  }
  
  process.exit(0);
}

checkUpdates();

