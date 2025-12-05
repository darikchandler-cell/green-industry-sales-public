/**
 * Diagnostic script to check revenue calculation accuracy
 * Run with: npx tsx apps/web/scripts/diagnose-revenue.ts
 */

import { query } from '../lib/db';

async function diagnoseRevenue() {
  try {
    console.log('🔍 Diagnosing Revenue Calculation Issues...\n');

    // 1. Check total orders and revenue without any filters
    console.log('1️⃣  Total Orders (No Filters):');
    const allOrders = await query<{
      count: string;
      total_gross: string;
      min_date: Date;
      max_date: Date;
    }>(
      `SELECT 
        COUNT(*) as count,
        COALESCE(SUM(total_gross), 0) as total_gross,
        MIN(placed_at) as min_date,
        MAX(placed_at) as max_date
      FROM orders`
    );
    console.log(`   Total Orders: ${allOrders[0]?.count || 0}`);
    console.log(`   Total Revenue (total_gross): $${parseFloat(allOrders[0]?.total_gross || '0').toLocaleString()}`);
    console.log(`   Date Range: ${allOrders[0]?.min_date} to ${allOrders[0]?.max_date}\n`);

    // 2. Check orders by status
    console.log('2️⃣  Orders by Status:');
    const byStatus = await query<{
      status: string;
      count: string;
      revenue: string;
    }>(
      `SELECT 
        COALESCE(status, 'NULL') as status,
        COUNT(*) as count,
        COALESCE(SUM(total_gross), 0) as revenue
      FROM orders
      GROUP BY status
      ORDER BY count DESC`
    );
    byStatus.forEach(row => {
      console.log(`   ${row.status}: ${row.count} orders, $${parseFloat(row.revenue).toLocaleString()}`);
    });
    console.log('');

    // 3. Check orders excluded by current filters
    console.log('3️⃣  Orders EXCLUDED by Current Filters:');
    const excluded = await query<{
      status: string;
      count: string;
      revenue: string;
    }>(
      `SELECT 
        COALESCE(status, 'NULL') as status,
        COUNT(*) as count,
        COALESCE(SUM(total_gross), 0) as revenue
      FROM orders
      WHERE status IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      GROUP BY status
      ORDER BY count DESC`
    );
    if (excluded.length > 0) {
      excluded.forEach(row => {
        console.log(`   ${row.status}: ${row.count} orders, $${parseFloat(row.revenue).toLocaleString()}`);
      });
      const totalExcluded = excluded.reduce((sum, row) => sum + parseFloat(row.revenue), 0);
      console.log(`   TOTAL EXCLUDED: $${totalExcluded.toLocaleString()}\n`);
    } else {
      console.log('   No orders excluded\n');
    }

    // 4. Check orders INCLUDED by current filters
    console.log('4️⃣  Orders INCLUDED by Current Filters:');
    const included = await query<{
      count: string;
      revenue: string;
    }>(
      `SELECT 
        COUNT(*) as count,
        COALESCE(SUM(total_gross), 0) as revenue
      FROM orders
      WHERE status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`
    );
    console.log(`   Included Orders: ${included[0]?.count || 0}`);
    console.log(`   Included Revenue: $${parseFloat(included[0]?.revenue || '0').toLocaleString()}\n`);

    // 5. Compare total_gross vs sum of line_total from order_items
    console.log('5️⃣  Revenue Comparison (total_gross vs sum of line_total):');
    const comparison = await query<{
      orders_revenue: string;
      items_revenue: string;
      difference: string;
      orders_without_items: string;
    }>(
      `SELECT 
        COALESCE(SUM(o.total_gross), 0) as orders_revenue,
        COALESCE(SUM(oi.line_total), 0) as items_revenue,
        COALESCE(SUM(o.total_gross), 0) - COALESCE(SUM(oi.line_total), 0) as difference,
        COUNT(DISTINCT CASE WHEN NOT EXISTS (SELECT 1 FROM order_items oi2 WHERE oi2.order_id = o.id) THEN o.id END) as orders_without_items
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`
    );
    const comp = comparison[0];
    console.log(`   Revenue from orders.total_gross: $${parseFloat(comp?.orders_revenue || '0').toLocaleString()}`);
    console.log(`   Revenue from order_items.line_total: $${parseFloat(comp?.items_revenue || '0').toLocaleString()}`);
    console.log(`   Difference: $${parseFloat(comp?.difference || '0').toLocaleString()}`);
    console.log(`   Orders without items: ${comp?.orders_without_items || 0}\n`);

    // 6. Check for NULL or zero total_gross
    console.log('6️⃣  Orders with NULL or Zero total_gross:');
    const nullRevenue = await query<{
      count: string;
      sample_ids: string;
    }>(
      `SELECT 
        COUNT(*) as count,
        STRING_AGG(CAST(id AS TEXT), ', ') FILTER (WHERE ROWNUM <= 10) as sample_ids
      FROM (
        SELECT id, ROW_NUMBER() OVER () as ROWNUM
        FROM orders
        WHERE (total_gross IS NULL OR total_gross = 0)
          AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ) sub`
    );
    console.log(`   Count: ${nullRevenue[0]?.count || 0}`);
    if (nullRevenue[0]?.sample_ids) {
      console.log(`   Sample IDs: ${nullRevenue[0].sample_ids}\n`);
    } else {
      console.log('');
    }

    // 7. Check date range for last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    console.log(`7️⃣  Last 30 Days Revenue (${thirtyDaysAgo.toISOString().split('T')[0]} to ${today.toISOString().split('T')[0]}):`);
    const last30Days = await query<{
      count: string;
      revenue_total_gross: string;
      revenue_line_total: string;
    }>(
      `SELECT 
        COUNT(DISTINCT o.id) as count,
        COALESCE(SUM(o.total_gross), 0) as revenue_total_gross,
        COALESCE(SUM(oi.line_total), 0) as revenue_line_total
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      [thirtyDaysAgo, today]
    );
    const last30 = last30Days[0];
    console.log(`   Orders: ${last30?.count || 0}`);
    console.log(`   Revenue (total_gross): $${parseFloat(last30?.revenue_total_gross || '0').toLocaleString()}`);
    console.log(`   Revenue (line_total): $${parseFloat(last30?.revenue_line_total || '0').toLocaleString()}\n`);

    // 8. Check custom orders
    console.log('8️⃣  Custom Orders:');
    try {
      const customOrders = await query<{
        count: string;
        revenue: string;
      }>(
        `SELECT 
          COUNT(*) as count,
          COALESCE(SUM(total_customer_paid), 0) as revenue
        FROM custom_orders
        WHERE status = 'paid'`
      );
      console.log(`   Paid Custom Orders: ${customOrders[0]?.count || 0}`);
      console.log(`   Custom Orders Revenue: $${parseFloat(customOrders[0]?.revenue || '0').toLocaleString()}\n`);
    } catch (error) {
      console.log('   Custom orders table does not exist or error occurred\n');
    }

    console.log('✅ Diagnosis Complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during diagnosis:', error);
    process.exit(1);
  }
}

diagnoseRevenue();

