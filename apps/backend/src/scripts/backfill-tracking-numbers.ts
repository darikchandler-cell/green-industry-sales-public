import 'dotenv/config';
import { query, initDatabase } from '../db.js';
import { loadConfig } from '../config.js';

async function backfillTrackingNumbers() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  try {
    console.log('🔄 Backfilling tracking numbers from orders table...');
    
    // Find orders with tracking numbers that aren't in the new table
    const ordersToBackfill = await query<{
      id: number;
      tracking_number: string;
      shippo_credential_id: number | null;
    }>(`
      SELECT 
        o.id,
        o.tracking_number,
        o.shippo_credential_id
      FROM orders o
      WHERE o.tracking_number IS NOT NULL
        AND o.tracking_number != ''
        AND NOT EXISTS (
          SELECT 1 
          FROM order_tracking_numbers otn 
          WHERE otn.order_id = o.id 
            AND otn.tracking_number = o.tracking_number
        )
      ORDER BY o.id
    `);
    
    console.log(`Found ${ordersToBackfill.length} orders to backfill`);
    
    let inserted = 0;
    for (const order of ordersToBackfill) {
      try {
        await query(
          `INSERT INTO order_tracking_numbers (order_id, tracking_number, shippo_transaction_id)
           VALUES ($1, $2, NULL)
           ON CONFLICT (order_id, tracking_number) DO NOTHING`,
          [order.id, order.tracking_number]
        );
        inserted++;
        
        if (inserted % 10 === 0) {
          console.log(`  Processed ${inserted}/${ordersToBackfill.length} orders...`);
        }
      } catch (error) {
        console.error(`Error inserting tracking number for order ${order.id}:`, error);
      }
    }
    
    console.log(`✅ Backfill complete! Inserted ${inserted} tracking numbers`);
    
    // Show summary
    const summary = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM order_tracking_numbers`
    );
    console.log(`\nTotal tracking numbers in table: ${summary[0].count}`);
    
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : 'Unknown');
    process.exit(1);
  }
  
  process.exit(0);
}

backfillTrackingNumbers();

