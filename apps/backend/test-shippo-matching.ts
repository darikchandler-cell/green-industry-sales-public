/**
 * Test Shippo matching logic
 */

// Load .env
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {}
}

import { initDatabase, query } from './src/db.js';
import { loadConfig } from './src/config.js';
import { extractOrderNumberFromShippoTransaction } from './src/sources/shippoTransactions.js';

function normalizeOrderIdForMatching(orderId: string | null | undefined): string {
  if (!orderId) return '';
  return orderId
    .toLowerCase()
    .replace(/\s+copy\s*/g, '')
    .replace(/\s+/g, '')
    .trim();
}

async function main() {
  const cfg = loadConfig();
  initDatabase(cfg.databaseUrl);

  console.log('\n🔍 TESTING SHIPPO MATCHING LOGIC\n');
  console.log('='.repeat(60));

  // Test extraction
  const testTransaction = { metadata: 'Order 48676' };
  const extracted = extractOrderNumberFromShippoTransaction(testTransaction as any);
  console.log(`Extracted from 'Order 48676': ${extracted}`);

  // Check if order 48676 exists
  const order = await query(`
    SELECT 
      id,
      external_order_id,
      order_number,
      shipping_cost_actual,
      total_shipping,
      placed_at
    FROM orders
    WHERE external_order_id = '48676' OR order_number = '48676'
    LIMIT 1
  `);

  if (order.length > 0) {
    const o = order[0];
    console.log(`\n📦 Order 48676 exists:`);
    console.log(`   ID: ${o.id}`);
    console.log(`   External ID: ${o.external_order_id}`);
    console.log(`   Order Number: ${o.order_number}`);
    console.log(`   Placed: ${new Date(o.placed_at).toISOString().split('T')[0]}`);
    console.log(`   Total Shipping: ${o.total_shipping}`);
    console.log(`   Has Shippo: ${o.shipping_cost_actual ? 'YES' : 'NO'}`);
    
    // Test the actual query
    const placedDate = new Date(o.placed_at);
    const dateFrom = new Date(placedDate);
    dateFrom.setDate(dateFrom.getDate() - 15);
    const dateTo = new Date(placedDate);
    dateTo.setDate(dateTo.getDate() + 15);
    
    console.log(`\n🧪 Testing query with date range:`);
    console.log(`   From: ${dateFrom.toISOString().split('T')[0]}`);
    console.log(`   To: ${dateTo.toISOString().split('T')[0]}`);
    console.log(`   Search term: ${extracted}`);
    
    const numericMatch = extracted?.match(/\d+/);
    const numericValue = numericMatch ? numericMatch[0] : extracted;
    const normalizedValue = normalizeOrderIdForMatching(extracted);
    
    console.log(`   Numeric value: ${numericValue}`);
    console.log(`   Normalized value: ${normalizedValue}`);
    
    const testQuery = await query(`
      SELECT 
        id,
        external_order_id,
        order_number,
        placed_at,
        total_shipping,
        shipping_cost_actual
      FROM orders
      WHERE placed_at >= $1::date 
        AND placed_at <= $2::date
        AND (
          external_order_id::text = ANY($3::text[])
          OR order_number::text = ANY($3::text[])
          OR LOWER(REPLACE(REPLACE(COALESCE(external_order_id, ''), ' ', ''), 'copy', '')) = ANY($4::text[])
          OR LOWER(REPLACE(REPLACE(COALESCE(order_number, ''), ' ', ''), 'copy', '')) = ANY($4::text[])
        )
        AND shipping_cost_actual IS NULL
        AND total_shipping IS NOT NULL
        AND total_shipping > 0
    `, [
      dateFrom.toISOString().split('T')[0],
      dateTo.toISOString().split('T')[0],
      [numericValue],
      [normalizedValue.toLowerCase()],
    ]);
    
    console.log(`\n   Query result: ${testQuery.length} order(s) found`);
    if (testQuery.length > 0) {
      console.log(`   ✅ MATCH WORKS!`);
      testQuery.forEach(o => {
        console.log(`      ID: ${o.id}, External: ${o.external_order_id}`);
      });
    } else {
      console.log(`   ❌ NO MATCH - checking why...`);
      
      // Check without filters
      const noFilters = await query(`
        SELECT id, external_order_id, total_shipping, shipping_cost_actual
        FROM orders
        WHERE placed_at >= $1::date 
          AND placed_at <= $2::date
          AND (external_order_id::text = $3 OR order_number::text = $3)
      `, [
        dateFrom.toISOString().split('T')[0],
        dateTo.toISOString().split('T')[0],
        numericValue,
      ]);
      
      if (noFilters.length > 0) {
        const o = noFilters[0];
        console.log(`   Found order but filtered out:`);
        console.log(`      Has Shippo: ${o.shipping_cost_actual ? 'YES (filtered)' : 'NO'}`);
        console.log(`      Total Shipping: ${o.total_shipping} ${o.total_shipping && o.total_shipping > 0 ? '' : '(filtered)'}`);
      }
    }
  } else {
    console.log('Order 48676 not found in database');
  }

  process.exit(0);
}

main();






