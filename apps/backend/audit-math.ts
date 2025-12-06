
import { config } from 'dotenv';
import { resolve } from 'path';
import { neon } from '@neondatabase/serverless';

// Load environment variables
config({ path: resolve(process.cwd(), '.env') });

const sql = neon(process.env.NEON_DATABASE_URL!);

async function auditMath() {
  console.log('🔍 Starting Comprehensive Math Audit...\n');

  try {
    // 1. Revenue Integrity Check (Last 50 Orders)
    console.log('1️⃣  Revenue Integrity Check (Sample of 10 Orders)');
    console.log('   Verifying: Sum(Item Line Totals) vs (Order Total Gross - Tax - Shipping)');
    
    const revenueCheck = await sql`
      SELECT 
        o.order_number,
        o.store_id,
        s.platform,
        o.total_gross::numeric as gross,
        COALESCE(o.total_tax::numeric, 0) as tax,
        COALESCE(o.total_shipping::numeric, 0) as shipping,
        COALESCE(o.total_discount::numeric, 0) as discount,
        (SELECT COALESCE(SUM(line_total::numeric), 0) FROM order_items WHERE order_id = o.id) as item_sum
      FROM orders o
      JOIN stores s ON o.store_id = s.id
      WHERE o.status NOT IN ('failed', 'cancelled', 'refunded')
      ORDER BY o.placed_at DESC
      LIMIT 10
    `;

    console.table(revenueCheck.map(r => {
      const expectedNet = Number(r.gross) - Number(r.tax) - Number(r.shipping);
      const diff = Number(r.item_sum) - expectedNet;
      // Note: total_gross usually includes tax/shipping but is post-discount.
      // line_total usually is quantity * price (post-discount if applied at line level).
      // WooCommerce sends line_total.
      
      return {
        order: r.order_number,
        platform: r.platform,
        gross: r.gross,
        'tax+ship': Number(r.tax) + Number(r.shipping),
        'calc_net': expectedNet.toFixed(2),
        'item_sum': r.item_sum,
        'diff': diff.toFixed(2),
        'status': Math.abs(diff) < 0.05 ? '✅ OK' : '❌ MISMATCH'
      };
    }));

    // 2. COGS Coverage Check
    console.log('\n2️⃣  COGS Coverage Check (Last 30 Days)');
    const cogsCheck = await sql`
      SELECT 
        COUNT(*) as total_items,
        COUNT(*) FILTER (WHERE cogs = 0) as missing_cogs,
        ROUND(COUNT(*) FILTER (WHERE cogs = 0)::numeric / COUNT(*) * 100, 1) as missing_pct
      FROM (
        SELECT 
          oi.id,
          get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) as cogs
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        WHERE o.placed_at > NOW() - INTERVAL '30 days'
      ) t
    `;
    console.log(`   Total Items: ${cogsCheck[0].total_items}`);
    console.log(`   Missing COGS: ${cogsCheck[0].missing_cogs} (${cogsCheck[0].missing_pct}%)`);
    if (Number(cogsCheck[0].missing_pct) > 10) console.log('   ⚠️  High percentage of items with 0 COGS. Margins will be inflated.');

    // 3. Platform Fee Logic Check
    console.log('\n3️⃣  Platform Fee Check (Amazon/Walmart)');
    // We calculate fees on the fly as 15%. Let's see if that aligns with any stored data if it exists, 
    // or just verify the logic matches the platforms.
    const feeCheck = await sql`
      SELECT 
        s.platform,
        COUNT(*) as order_count,
        SUM(oi.line_total::numeric) as total_revenue,
        SUM(oi.line_total::numeric * 0.15) as calculated_fees_15pct
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN stores s ON o.store_id = s.id
      WHERE o.placed_at > NOW() - INTERVAL '30 days'
      AND s.platform IN ('amazon', 'walmart')
      GROUP BY s.platform
    `;
    console.table(feeCheck.map(r => ({
      platform: r.platform,
      revenue: r.total_revenue,
      'calc_fee (15%)': r.calculated_fees_15pct
    })));

    // 4. Date/Timezone Query Check
    console.log('\n4️⃣  Date Boundary Check');
    // Check if there are orders near the midnight boundary that might be skipped
    const midnightCheck = await sql`
      SELECT 
        id, 
        order_number, 
        placed_at,
        EXTRACT(HOUR FROM placed_at) as hour_utc
      FROM orders 
      WHERE placed_at > NOW() - INTERVAL '7 days'
      AND (EXTRACT(HOUR FROM placed_at) < 2 OR EXTRACT(HOUR FROM placed_at) > 22)
      ORDER BY placed_at DESC
      LIMIT 5
    `;
    if (midnightCheck.length > 0) {
        console.log('   Found orders near midnight UTC (potential edge cases for date splitting):');
        console.table(midnightCheck.map(r => ({
            order: r.order_number,
            placed_utc: new Date(r.placed_at).toISOString(),
            hour: r.hour_utc
        })));
    } else {
        console.log('   No orders found near midnight UTC in last 7 days.');
    }

  } catch (error) {
    console.error('❌ Audit Failed:', error);
  }
}

auditMath();

