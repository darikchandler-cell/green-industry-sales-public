/**
 * Verify Shopify Sync Status
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';

async function verify() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  console.log('📊 Shopify Sync Verification\n');
  console.log('='.repeat(50));
  
  // Orders by year
  const stats = await query<{
    year: number;
    order_count: string;
    revenue: string;
  }>(`
    SELECT 
      EXTRACT(YEAR FROM placed_at)::int as year,
      COUNT(*)::text as order_count,
      COALESCE(SUM(total_gross), 0)::text as revenue
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
    GROUP BY EXTRACT(YEAR FROM placed_at)
    ORDER BY year DESC
  `);
  
  console.log('\n📅 Orders by Year:');
  stats.forEach(s => {
    console.log(`   ${s.year}: ${s.order_count} orders - $${parseFloat(s.revenue || '0').toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  });
  
  // Total count
  const total = await query<{ total: string }>(`
    SELECT COUNT(*)::text as total
    FROM orders o
    JOIN stores s ON s.id = o.store_id  
    WHERE s.platform = 'shopify'
  `);
  
  console.log(`\n📦 Total Shopify Orders: ${total[0].total}`);
  
  // 2025 breakdown by month
  const monthly2025 = await query<{
    month: number;
    order_count: string;
    revenue: string;
  }>(`
    SELECT 
      EXTRACT(MONTH FROM placed_at)::int as month,
      COUNT(*)::text as order_count,
      COALESCE(SUM(total_gross), 0)::text as revenue
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
      AND EXTRACT(YEAR FROM placed_at) = 2025
    GROUP BY EXTRACT(MONTH FROM placed_at)
    ORDER BY month
  `);
  
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  
  console.log('\n📊 2025 Monthly Breakdown:');
  monthly2025.forEach(m => {
    console.log(`   ${monthNames[m.month - 1]}: ${m.order_count} orders - $${parseFloat(m.revenue || '0').toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  });
  
  // Sync checkpoint
  const checkpoint = await query<{
    name: string;
    last_synced_at: Date;
  }>(`
    SELECT s.name, sc.last_synced_at
    FROM sync_checkpoint sc
    JOIN stores s ON s.id = sc.store_id
    WHERE s.platform = 'shopify'
  `);
  
  console.log('\n⏱️  Sync Checkpoint:');
  checkpoint.forEach(c => {
    console.log(`   ${c.name}: Last synced ${new Date(c.last_synced_at).toLocaleString()}`);
  });
  
  console.log('\n' + '='.repeat(50));
  console.log('✅ Shopify sync verification complete!');
  
  process.exit(0);
}

verify();

