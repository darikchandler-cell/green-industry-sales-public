
import { config } from 'dotenv';
import { resolve } from 'path';
import { neon } from '@neondatabase/serverless';

// Load environment variables
config({ path: resolve(process.cwd(), '.env') });

const sql = neon(process.env.NEON_DATABASE_URL!);

async function checkCOGSData() {
  console.log('🔍 Diagnosing COGS Data Issue...\n');

  try {
    // 1. Check table counts
    const counts = await sql`
      SELECT 
        (SELECT COUNT(*) FROM sku_catalog) as catalog_count,
        (SELECT COUNT(*) FROM sku_price_history) as price_history_count,
        (SELECT COUNT(*) FROM order_items) as order_items_count
    `;
    console.log('📊 Table Counts:');
    console.table(counts);

    // 2. Check a specific recent item to trace the link
    console.log('\n🕵️‍♀️ Tracing a specific item:');
    const sampleItem = await sql`
      SELECT 
        oi.id, 
        oi.raw_sku, 
        oi.normalized_sku, 
        o.placed_at
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      ORDER BY o.placed_at DESC
      LIMIT 1
    `;

    if (sampleItem.length > 0) {
      const item = sampleItem[0];
      console.log('Sample Item:', item);

      // Check if this normalized_sku exists in catalog
      const inCatalog = await sql`
        SELECT * FROM sku_catalog WHERE normalized_sku = ${item.normalized_sku}
      `;
      console.log('In Catalog:', inCatalog.length > 0 ? '✅ Yes' : '❌ No');

      // Check if price history exists for this SKU
      const priceHistory = await sql`
        SELECT * FROM sku_price_history 
        WHERE normalized_sku = ${item.normalized_sku}
      `;
      console.log('Price History Entries:', priceHistory.length);
      if (priceHistory.length > 0) {
        console.table(priceHistory.map(p => ({
          sku: p.normalized_sku,
          cost: p.cost_of_goods,
          from: p.effective_from,
          to: p.effective_to
        })));
        
        // Check effective date match
        console.log(`Checking date match for placed_at: ${item.placed_at}`);
      } else {
        console.log('❌ No price history found for this SKU.');
      }
    }

  } catch (error) {
    console.error('Error:', error);
  }
}

checkCOGSData();

