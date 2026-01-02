/**
 * Debug Weekly Report Script
 * 
 * Checks what date range is being used and if there are orders in that range
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { loadConfig } from '../config.js';
import { initDatabase, query } from '../db.js';
import { priorWeek, priorWeekComparison } from '../utils/dates.js';
import { getPeriodReport } from '../reports/summaryQueries.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ action: 'debugWeeklyReport' });

async function checkDateRange(): Promise<{ dateRange: { from: Date; to: Date }; comparisonRange: { from: Date; to: Date } }> {
  console.log('\n📅 Checking Date Range Calculation...\n');
  
  const now = new Date();
  const dateRange = priorWeek(now);
  const comparisonRange = priorWeekComparison(now);
  
  console.log('Current Date:', now.toISOString());
  console.log('Current Date (PST):', now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  console.log('');
  console.log('Prior Week Range:');
  console.log('  From (UTC):', dateRange.from.toISOString());
  console.log('  From (PST):', dateRange.from.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  console.log('  To (UTC):', dateRange.to.toISOString());
  console.log('  To (PST):', dateRange.to.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  console.log('');
  console.log('Comparison Week Range:');
  console.log('  From (UTC):', comparisonRange.from.toISOString());
  console.log('  From (PST):', comparisonRange.from.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  console.log('  To (UTC):', comparisonRange.to.toISOString());
  console.log('  To (PST):', comparisonRange.to.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  
  return { dateRange, comparisonRange };
}

async function checkOrdersInRange(dateRange: { from: Date; to: Date }): Promise<void> {
  console.log('\n📦 Checking Orders in Date Range...\n');
  
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    // Check total orders in range
    const orderCount = await query<{ count: string }>(
      `SELECT COUNT(*) as count
       FROM orders
       WHERE placed_at >= $1::timestamp
         AND placed_at <= $2::timestamp`,
      [dateRange.from.toISOString(), dateRange.to.toISOString()]
    );
    
    console.log(`Total orders in range: ${orderCount[0]?.count || 0}`);
    
    // Check orders by status
    const ordersByStatus = await query<{ status: string; count: string }>(
      `SELECT status, COUNT(*) as count
       FROM orders
       WHERE placed_at >= $1::timestamp
         AND placed_at <= $2::timestamp
       GROUP BY status
       ORDER BY count DESC`,
      [dateRange.from.toISOString(), dateRange.to.toISOString()]
    );
    
    console.log('\nOrders by status:');
    ordersByStatus.forEach(row => {
      console.log(`  ${row.status}: ${row.count}`);
    });
    
    // Check orders that would be included (not excluded by status filter)
    const includedOrders = await query<{ count: string; revenue: string }>(
      `SELECT 
         COUNT(DISTINCT o.id) as count,
         COALESCE(SUM(oi.line_total), 0) as revenue
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.placed_at >= $1::timestamp
         AND o.placed_at <= $2::timestamp
         AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      [dateRange.from.toISOString(), dateRange.to.toISOString()]
    );
    
    console.log('\nIncluded orders (after status filter):');
    console.log(`  Count: ${includedOrders[0]?.count || 0}`);
    console.log(`  Revenue: $${parseFloat(includedOrders[0]?.revenue || '0').toFixed(2)}`);
    
    // Check recent orders to see what dates they have
    const recentOrders = await query<{ id: number; order_number: string; placed_at: Date; status: string; total: string }>(
      `SELECT id, order_number, placed_at, status, total
       FROM orders
       ORDER BY placed_at DESC
       LIMIT 10`,
      []
    );
    
    console.log('\nMost recent 10 orders:');
    recentOrders.forEach(order => {
      const isInRange = new Date(order.placed_at) >= dateRange.from && new Date(order.placed_at) <= dateRange.to;
      console.log(`  ${order.order_number}: ${new Date(order.placed_at).toISOString()} (${order.status}) - ${isInRange ? '✅ IN RANGE' : '❌ OUT OF RANGE'}`);
    });
    
  } catch (error) {
    console.error('Error checking orders:', error);
    log.error('Failed to check orders', error as Error);
  }
}

async function testReportGeneration(): Promise<void> {
  console.log('\n📊 Testing Report Generation...\n');
  
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    const dateRange = priorWeek();
    const comparisonRange = priorWeekComparison();
    
    console.log('Generating report...');
    const report = await getPeriodReport(
      'Weekly',
      dateRange,
      comparisonRange,
      true
    );
    
    console.log('\nReport Metrics:');
    console.log(`  Revenue: $${report.metrics.revenue.toFixed(2)}`);
    console.log(`  Orders: ${report.metrics.orderCount}`);
    console.log(`  Units Sold: ${report.metrics.unitsSold}`);
    console.log(`  Gross Profit: $${report.metrics.grossProfit.toFixed(2)}`);
    console.log(`  Net Profit: $${report.metrics.netProfit.toFixed(2)}`);
    console.log(`  Top SKUs: ${report.topSkus.length}`);
    console.log(`  Top Stores: ${report.topStores.length}`);
    
    if (report.metrics.revenue === 0 && report.metrics.orderCount === 0) {
      console.log('\n⚠️  WARNING: Report has no data!');
      console.log('   This could mean:');
      console.log('   1. No orders in the date range');
      console.log('   2. All orders are excluded by status filter');
      console.log('   3. Date range calculation is incorrect');
      console.log('   4. Timezone mismatch between stored dates and query dates');
    } else {
      console.log('\n✅ Report has data');
    }
    
  } catch (error) {
    console.error('Error generating report:', error);
    log.error('Failed to generate report', error as Error);
  }
}

async function main(): Promise<void> {
  console.log('🔍 Weekly Report Debug Tool\n');
  console.log('='.repeat(60));
  
  const { dateRange, comparisonRange } = await checkDateRange();
  await checkOrdersInRange(dateRange);
  await testReportGeneration();
  
  console.log('\n' + '='.repeat(60));
  console.log('\n✅ Debug complete');
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

