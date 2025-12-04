import 'dotenv/config';
import { query, initDatabase } from '../db.js';
import { loadConfig } from '../config.js';

async function checkCounts() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  // Get detailed breakdown
  const breakdown = await query<{
    cnt: string;
    orders: string;
  }>(`
    SELECT 
      COUNT(*) as cnt,
      COUNT(DISTINCT order_id) as orders
    FROM order_tracking_numbers
  `);
  
  const multiBreakdown = await query<{
    order_id: number;
    tracking_count: string;
  }>(`
    SELECT 
      order_id,
      COUNT(*) as tracking_count
    FROM order_tracking_numbers
    GROUP BY order_id
    HAVING COUNT(*) > 1
    ORDER BY tracking_count DESC
    LIMIT 20
  `);
  
  console.log('\n=== Tracking Numbers Breakdown ===\n');
  console.log(`Total tracking numbers: ${breakdown[0].cnt}`);
  console.log(`Total orders: ${breakdown[0].orders}`);
  console.log(`\nOrders with multiple tracking (${multiBreakdown.length}):`);
  
  multiBreakdown.forEach((row) => {
    console.log(`  Order ID ${row.order_id}: ${row.tracking_count} tracking numbers`);
  });
  
  const totalMultiTracking = multiBreakdown.reduce((sum, row) => sum + parseInt(row.tracking_count), 0);
  const singleTrackingOrders = parseInt(breakdown[0].orders) - multiBreakdown.length;
  const expectedTotal = singleTrackingOrders + totalMultiTracking;
  const actualTotal = parseInt(breakdown[0].cnt);
  
  console.log(`\n=== Calculation ===`);
  console.log(`Single tracking orders: ${singleTrackingOrders}`);
  console.log(`Multiple tracking orders: ${multiBreakdown.length}`);
  console.log(`Total from multiple orders: ${totalMultiTracking} tracking numbers`);
  console.log(`Expected total: ${expectedTotal}`);
  console.log(`Actual total: ${actualTotal}`);
  
  if (expectedTotal === actualTotal) {
    console.log(`\n✅ Counts match! Average should be: ${(actualTotal / parseInt(breakdown[0].orders)).toFixed(2)}`);
  } else {
    console.log(`\n⚠️  Count mismatch! Difference: ${expectedTotal - actualTotal}`);
  }
  
  process.exit(0);
}

checkCounts();

