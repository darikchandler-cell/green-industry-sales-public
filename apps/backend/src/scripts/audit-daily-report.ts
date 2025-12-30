/**
 * Audit Daily Report Script
 * 
 * Checks the last month's data to identify issues with daily reports
 * that show negative margins or no data
 */

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { logger } from '../utils/logger.js';
import { yesterday, priorMonth } from '../utils/dates.js';
import { getSalesMetrics } from '../reports/summaryQueries.js';

const log = logger.child({ operation: 'audit_daily_report' });

interface DailyReportData {
  date: string;
  revenue: number;
  orders: number;
  margin: number;
  marginPercent: number;
  grossProfit: number;
  shippingProfit: number;
  platformFees: number;
  paymentProcessingFees: number;
  monthlyOperationalCosts: number;
  infrastructureCosts: number;
  returnCost: number;
  adSpend: number;
  customOrdersRevenue: number;
}

async function auditDailyReports() {
  log.info('Auditing daily reports for last month...');

  console.log('\n' + '='.repeat(80));
  console.log('📊 DAILY REPORT AUDIT - Last 30 Days');
  console.log('='.repeat(80) + '\n');

  // Get last 30 days of data
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  
  const dailyData: DailyReportData[] = [];

  // Check each day
  for (let i = 0; i < 30; i++) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    date.setHours(0, 0, 0, 0);
    
    const nextDay = new Date(date);
    nextDay.setDate(nextDay.getDate() + 1);
    
    const dateRange = {
      from: date,
      to: nextDay,
    };

    try {
      const metrics = await getSalesMetrics(dateRange);
      
      dailyData.push({
        date: date.toISOString().split('T')[0],
        revenue: metrics.totalRevenue,
        orders: metrics.orderCount,
        margin: metrics.marginDollars,
        marginPercent: metrics.marginPercent,
        grossProfit: metrics.grossProfit,
        shippingProfit: metrics.shippingProfit,
        platformFees: metrics.platformFees,
        paymentProcessingFees: metrics.paymentProcessingFees,
        monthlyOperationalCosts: metrics.monthlyOperationalCosts,
        infrastructureCosts: metrics.infrastructureCosts,
        returnCost: metrics.returnCost,
        adSpend: metrics.adSpend,
        customOrdersRevenue: metrics.customOrdersRevenue,
      });
    } catch (error) {
      log.error('Error getting metrics for date', error as Error, { date: date.toISOString() });
    }
  }

  // Sort by date (most recent first)
  dailyData.sort((a, b) => b.date.localeCompare(a.date));

  // Find issues
  console.log('🔍 ISSUES FOUND:\n');
  console.log('-'.repeat(80));

  const issues: string[] = [];
  const negativeMarginDays: DailyReportData[] = [];
  const noDataDays: DailyReportData[] = [];
  const negativeMarginWithNoRevenue: DailyReportData[] = [];

  dailyData.forEach(day => {
    if (day.orders === 0 && day.revenue === 0) {
      noDataDays.push(day);
      if (day.margin < 0) {
        negativeMarginWithNoRevenue.push(day);
        issues.push(`❌ ${day.date}: Negative margin ($${day.margin.toFixed(2)}) with NO orders or revenue`);
      }
    } else if (day.margin < 0) {
      negativeMarginDays.push(day);
      issues.push(`⚠️  ${day.date}: Negative margin ($${day.margin.toFixed(2)}) with ${day.orders} orders, $${day.revenue.toFixed(2)} revenue`);
    }
  });

  if (issues.length === 0) {
    console.log('   ✅ No issues found! All daily reports look good.\n');
  } else {
    issues.forEach(issue => console.log(`   ${issue}`));
    console.log('');
  }

  // Show summary statistics
  console.log('📈 SUMMARY STATISTICS (Last 30 Days):');
  console.log('-'.repeat(80));
  
  const totalRevenue = dailyData.reduce((sum, d) => sum + d.revenue, 0);
  const totalOrders = dailyData.reduce((sum, d) => sum + d.orders, 0);
  const totalMargin = dailyData.reduce((sum, d) => sum + d.margin, 0);
  const daysWithOrders = dailyData.filter(d => d.orders > 0).length;
  const daysWithNegativeMargin = negativeMarginDays.length;
  const daysWithNoData = noDataDays.length;

  console.log(`   Total Revenue:        $${totalRevenue.toFixed(2)}`);
  console.log(`   Total Orders:         ${totalOrders}`);
  console.log(`   Total Margin:         $${totalMargin.toFixed(2)}`);
  console.log(`   Days with Orders:     ${daysWithOrders} / 30`);
  console.log(`   Days with No Data:    ${daysWithNoData} / 30`);
  console.log(`   Days with Neg Margin: ${daysWithNegativeMargin} / 30`);
  console.log('');

  // Show days with negative margin and no revenue (the problem)
  if (negativeMarginWithNoRevenue.length > 0) {
    console.log('🚨 CRITICAL: Days with Negative Margin but NO Revenue/Orders:');
    console.log('-'.repeat(80));
    
    negativeMarginWithNoRevenue.forEach(day => {
      console.log(`\n   Date: ${day.date}`);
      console.log(`   Revenue: $${day.revenue.toFixed(2)}`);
      console.log(`   Orders: ${day.orders}`);
      console.log(`   Margin: $${day.margin.toFixed(2)}`);
      console.log(`   Breakdown:`);
      console.log(`     - Gross Profit: $${day.grossProfit.toFixed(2)}`);
      console.log(`     - Shipping Profit: $${day.shippingProfit.toFixed(2)}`);
      console.log(`     - Platform Fees: $${day.platformFees.toFixed(2)}`);
      console.log(`     - Payment Processing Fees: $${day.paymentProcessingFees.toFixed(2)}`);
      console.log(`     - Monthly Operational Costs: $${day.monthlyOperationalCosts.toFixed(2)}`);
      console.log(`     - Infrastructure Costs: $${day.infrastructureCosts.toFixed(2)}`);
      console.log(`     - Return Cost: $${day.returnCost.toFixed(2)}`);
      console.log(`     - Ad Spend: $${day.adSpend.toFixed(2)}`);
      console.log(`     - Custom Orders Revenue: $${day.customOrdersRevenue.toFixed(2)}`);
    });
    console.log('');
  }

  // Check monthly operational costs allocation
  console.log('💰 MONTHLY COSTS ALLOCATION CHECK:');
  console.log('-'.repeat(80));
  
  const monthlyCostsQuery = await query<{
    month: Date;
    amount: string;
    cost_type: string;
  }>(
    `SELECT 
      month,
      SUM(amount) as amount,
      cost_type
    FROM monthly_operational_costs
    WHERE month >= DATE_TRUNC('month', NOW() - INTERVAL '2 months')
    GROUP BY month, cost_type
    ORDER BY month DESC, cost_type`
  );

  if (monthlyCostsQuery.length > 0) {
    console.log('   Monthly Operational Costs by Month:');
    monthlyCostsQuery.forEach(row => {
      const month = new Date(row.month).toISOString().split('T')[0];
      console.log(`     ${month}: $${parseFloat(row.amount).toFixed(2)} (${row.cost_type})`);
    });
    console.log('');
    console.log('   ⚠️  NOTE: Monthly costs are allocated to ALL days in the month,');
    console.log('      even days with no orders. This causes negative margins on days with no revenue.');
    console.log('');
  } else {
    console.log('   ✅ No monthly operational costs found\n');
  }

  // Check infrastructure costs
  const infraCostsQuery = await query<{
    month: Date;
    total_usd: string;
  }>(
    `SELECT 
      month,
      SUM(amount_usd) as total_usd
    FROM infrastructure_costs
    WHERE month >= DATE_TRUNC('month', NOW() - INTERVAL '2 months')
    GROUP BY month
    ORDER BY month DESC`
  );

  if (infraCostsQuery.length > 0) {
    console.log('   Infrastructure Costs by Month:');
    infraCostsQuery.forEach(row => {
      const month = new Date(row.month).toISOString().split('T')[0];
      console.log(`     ${month}: $${parseFloat(row.total_usd).toFixed(2)}`);
    });
    console.log('');
    console.log('   ⚠️  NOTE: Infrastructure costs are allocated to ALL days in the month,');
    console.log('      even days with no orders. This causes negative margins on days with no revenue.');
    console.log('');
  } else {
    console.log('   ✅ No infrastructure costs found\n');
  }

  // Recommendations
  console.log('💡 RECOMMENDATIONS:');
  console.log('-'.repeat(80));
  
  if (negativeMarginWithNoRevenue.length > 0) {
    console.log('   1. Fix daily report to show $0.00 margin when there are no orders');
    console.log('   2. Only allocate monthly/infrastructure costs to days with actual revenue');
    console.log('   3. OR show a message "No orders today" instead of negative margin');
    console.log('   4. Consider prorating monthly costs based on revenue percentage');
    console.log('');
  }

  // Show yesterday's data specifically
  const yesterdayRange = yesterday();
  const yesterdayMetrics = await getSalesMetrics(yesterdayRange);
  
  console.log('📅 YESTERDAY\'S REPORT DATA:');
  console.log('-'.repeat(80));
  console.log(`   Date: ${yesterdayRange.from.toISOString().split('T')[0]}`);
  console.log(`   Revenue: $${yesterdayMetrics.totalRevenue.toFixed(2)}`);
  console.log(`   Orders: ${yesterdayMetrics.orderCount}`);
  console.log(`   Margin: $${yesterdayMetrics.marginDollars.toFixed(2)}`);
  console.log(`   Margin %: ${yesterdayMetrics.marginPercent.toFixed(2)}%`);
  console.log(`   Gross Profit: $${yesterdayMetrics.grossProfit.toFixed(2)}`);
  console.log(`   Shipping Profit: $${yesterdayMetrics.shippingProfit.toFixed(2)}`);
  console.log(`   Platform Fees: $${yesterdayMetrics.platformFees.toFixed(2)}`);
  console.log(`   Payment Processing Fees: $${yesterdayMetrics.paymentProcessingFees.toFixed(2)}`);
  console.log(`   Monthly Operational Costs: $${yesterdayMetrics.monthlyOperationalCosts.toFixed(2)}`);
  console.log(`   Infrastructure Costs: $${yesterdayMetrics.infrastructureCosts.toFixed(2)}`);
  console.log(`   Return Cost: $${yesterdayMetrics.returnCost.toFixed(2)}`);
  console.log(`   Ad Spend: $${yesterdayMetrics.adSpend.toFixed(2)}`);
  console.log(`   Custom Orders Revenue: $${yesterdayMetrics.customOrdersRevenue.toFixed(2)}`);
  console.log('');

  if (yesterdayMetrics.orderCount === 0 && yesterdayMetrics.marginDollars < 0) {
    console.log('   ⚠️  ISSUE: Yesterday had no orders but shows negative margin!');
    console.log('      This is because monthly/infrastructure costs are allocated to all days.');
    console.log('');
  }
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);

    await auditDailyReports();

  } catch (error) {
    log.error('Audit daily reports failed', error as Error);
    console.error('\n❌ Error auditing daily reports:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

