/**
 * Audit Weekly Report Script
 * 
 * Checks the last month's weekly reports to identify issues
 * with negative margins or incorrect data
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
import { priorWeek, priorWeekComparison } from '../utils/dates.js';
import { getSalesMetrics, getPeriodReport } from '../reports/summaryQueries.js';

const log = logger.child({ operation: 'audit_weekly_report' });

interface WeeklyReportData {
  week: string;
  from: string;
  to: string;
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
  comparisonMargin?: number;
  comparisonRevenue?: number;
}

async function auditWeeklyReports() {
  log.info('Auditing weekly reports for last 2 months...');

  console.log('\n' + '='.repeat(80));
  console.log('📊 WEEKLY REPORT AUDIT - Last 8 Weeks');
  console.log('='.repeat(80) + '\n');

  const weeklyData: WeeklyReportData[] = [];

  // Get last 8 weeks of data
  for (let i = 0; i < 8; i++) {
    // Calculate week start (Sunday)
    const today = new Date();
    today.setDate(today.getDate() - (i * 7));
    
    // Find previous Sunday
    const dayOfWeek = today.getDay();
    const daysToSubtract = dayOfWeek === 0 ? 7 : dayOfWeek;
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - daysToSubtract);
    weekStart.setHours(0, 0, 0, 0);
    
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);
    weekEnd.setHours(23, 59, 59, 999);
    
    const dateRange = {
      from: weekStart,
      to: weekEnd,
    };

    // Get comparison week (previous week)
    const prevWeekStart = new Date(weekStart);
    prevWeekStart.setDate(weekStart.getDate() - 7);
    const prevWeekEnd = new Date(weekStart);
    
    const comparisonRange = {
      from: prevWeekStart,
      to: prevWeekEnd,
    };

    try {
      const metrics = await getSalesMetrics(dateRange);
      const comparisonMetrics = await getSalesMetrics(comparisonRange);
      
      weeklyData.push({
        week: `Week ${8 - i}`,
        from: weekStart.toISOString().split('T')[0],
        to: weekEnd.toISOString().split('T')[0],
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
        comparisonMargin: comparisonMetrics.marginDollars,
        comparisonRevenue: comparisonMetrics.totalRevenue,
      });
    } catch (error) {
      log.error('Error getting metrics for week', error as Error, { 
        from: weekStart.toISOString(),
        to: weekEnd.toISOString()
      });
    }
  }

  // Sort by date (most recent first)
  weeklyData.sort((a, b) => b.from.localeCompare(a.from));

  // Find issues
  console.log('🔍 ISSUES FOUND:\n');
  console.log('-'.repeat(80));

  const issues: string[] = [];
  const negativeMarginWeeks: WeeklyReportData[] = [];
  const noDataWeeks: WeeklyReportData[] = [];
  const negativeMarginWithNoRevenue: WeeklyReportData[] = [];
  const suspiciousCosts: WeeklyReportData[] = [];

  weeklyData.forEach(week => {
    if (week.orders === 0 && week.revenue === 0) {
      noDataWeeks.push(week);
      if (week.margin < 0) {
        negativeMarginWithNoRevenue.push(week);
        issues.push(`❌ ${week.from} to ${week.to}: Negative margin ($${week.margin.toFixed(2)}) with NO orders or revenue`);
      }
    } else if (week.margin < 0) {
      negativeMarginWeeks.push(week);
      issues.push(`⚠️  ${week.from} to ${week.to}: Negative margin ($${week.margin.toFixed(2)}) with ${week.orders} orders, $${week.revenue.toFixed(2)} revenue`);
    }
    
    // Check for suspicious cost allocations
    const daysInWeek = 7;
    const expectedInfraCost = week.infrastructureCosts;
    const expectedMonthlyCost = week.monthlyOperationalCosts;
    
    // Infrastructure costs should be prorated (roughly $46.27 / 31 * 7 = ~$10.44 per week)
    // If it's the full month amount, that's wrong
    if (week.infrastructureCosts > 50) {
      suspiciousCosts.push(week);
      issues.push(`⚠️  ${week.from} to ${week.to}: Suspicious infrastructure cost ($${week.infrastructureCosts.toFixed(2)}) - should be ~$10-15 per week`);
    }
    
    // Monthly operational costs should be prorated (roughly $30 / 31 * 7 = ~$6.77 per week)
    if (week.monthlyOperationalCosts > 20) {
      suspiciousCosts.push(week);
      issues.push(`⚠️  ${week.from} to ${week.to}: Suspicious monthly operational cost ($${week.monthlyOperationalCosts.toFixed(2)}) - should be ~$6-7 per week`);
    }
  });

  if (issues.length === 0) {
    console.log('   ✅ No issues found! All weekly reports look good.\n');
  } else {
    issues.forEach(issue => console.log(`   ${issue}`));
    console.log('');
  }

  // Show summary statistics
  console.log('📈 SUMMARY STATISTICS (Last 8 Weeks):');
  console.log('-'.repeat(80));
  
  const totalRevenue = weeklyData.reduce((sum, w) => sum + w.revenue, 0);
  const totalOrders = weeklyData.reduce((sum, w) => sum + w.orders, 0);
  const totalMargin = weeklyData.reduce((sum, w) => sum + w.margin, 0);
  const weeksWithOrders = weeklyData.filter(w => w.orders > 0).length;
  const weeksWithNegativeMargin = negativeMarginWeeks.length;
  const weeksWithNoData = noDataWeeks.length;
  const avgRevenuePerWeek = totalRevenue / weeklyData.length;
  const avgMarginPerWeek = totalMargin / weeklyData.length;

  console.log(`   Total Revenue:        $${totalRevenue.toFixed(2)}`);
  console.log(`   Total Orders:         ${totalOrders}`);
  console.log(`   Total Margin:         $${totalMargin.toFixed(2)}`);
  console.log(`   Avg Revenue/Week:     $${avgRevenuePerWeek.toFixed(2)}`);
  console.log(`   Avg Margin/Week:      $${avgMarginPerWeek.toFixed(2)}`);
  console.log(`   Weeks with Orders:    ${weeksWithOrders} / ${weeklyData.length}`);
  console.log(`   Weeks with No Data:   ${weeksWithNoData} / ${weeklyData.length}`);
  console.log(`   Weeks with Neg Margin: ${weeksWithNegativeMargin} / ${weeklyData.length}`);
  console.log('');

  // Show weeks with negative margin and no revenue (the problem)
  if (negativeMarginWithNoRevenue.length > 0) {
    console.log('🚨 CRITICAL: Weeks with Negative Margin but NO Revenue/Orders:');
    console.log('-'.repeat(80));
    
    negativeMarginWithNoRevenue.forEach(week => {
      console.log(`\n   Week: ${week.from} to ${week.to}`);
      console.log(`   Revenue: $${week.revenue.toFixed(2)}`);
      console.log(`   Orders: ${week.orders}`);
      console.log(`   Margin: $${week.margin.toFixed(2)}`);
      console.log(`   Breakdown:`);
      console.log(`     - Gross Profit: $${week.grossProfit.toFixed(2)}`);
      console.log(`     - Shipping Profit: $${week.shippingProfit.toFixed(2)}`);
      console.log(`     - Platform Fees: $${week.platformFees.toFixed(2)}`);
      console.log(`     - Payment Processing Fees: $${week.paymentProcessingFees.toFixed(2)}`);
      console.log(`     - Monthly Operational Costs: $${week.monthlyOperationalCosts.toFixed(2)}`);
      console.log(`     - Infrastructure Costs: $${week.infrastructureCosts.toFixed(2)}`);
      console.log(`     - Return Cost: $${week.returnCost.toFixed(2)}`);
      console.log(`     - Ad Spend: $${week.adSpend.toFixed(2)}`);
      console.log(`     - Custom Orders Revenue: $${week.customOrdersRevenue.toFixed(2)}`);
    });
    console.log('');
  }

  // Show all weekly data in a table
  console.log('📋 WEEKLY BREAKDOWN (Last 8 Weeks):');
  console.log('-'.repeat(80));
  console.log('Week Start    | Revenue    | Orders | Margin      | Margin % | Infra Cost | Monthly Cost');
  console.log('-'.repeat(80));
  
  weeklyData.forEach(week => {
    const marginIcon = week.margin < 0 ? '❌' : week.margin === 0 ? '🟡' : '✅';
    console.log(
      `${week.from} | $${week.revenue.toFixed(2).padStart(9)} | ${week.orders.toString().padStart(6)} | ${marginIcon} $${week.margin.toFixed(2).padStart(9)} | ${week.marginPercent.toFixed(1).padStart(6)}% | $${week.infrastructureCosts.toFixed(2).padStart(9)} | $${week.monthlyOperationalCosts.toFixed(2).padStart(10)}`
    );
  });
  console.log('');

  // Check cost allocation logic
  console.log('💰 COST ALLOCATION VERIFICATION:');
  console.log('-'.repeat(80));
  
  // Check if costs are being prorated correctly
  const recentWeek = weeklyData[0];
  if (recentWeek) {
    const daysInWeek = 7;
    const daysInMonth = new Date(recentWeek.from).getDate() === 1 
      ? new Date(new Date(recentWeek.from).getFullYear(), new Date(recentWeek.from).getMonth() + 1, 0).getDate()
      : 31;
    
    const expectedInfraPerWeek = (46.27 / daysInMonth) * daysInWeek;
    const expectedMonthlyPerWeek = (30.00 / daysInMonth) * daysInWeek;
    
    console.log(`   Expected Infrastructure Cost per Week: ~$${expectedInfraPerWeek.toFixed(2)}`);
    console.log(`   Expected Monthly Operational Cost per Week: ~$${expectedMonthlyPerWeek.toFixed(2)}`);
    console.log(`   Actual Infrastructure Cost (most recent week): $${recentWeek.infrastructureCosts.toFixed(2)}`);
    console.log(`   Actual Monthly Operational Cost (most recent week): $${recentWeek.monthlyOperationalCosts.toFixed(2)}`);
    
    const infraDiff = Math.abs(recentWeek.infrastructureCosts - expectedInfraPerWeek);
    const monthlyDiff = Math.abs(recentWeek.monthlyOperationalCosts - expectedMonthlyPerWeek);
    
    if (infraDiff > 5) {
      console.log(`   ⚠️  Infrastructure cost differs significantly from expected (diff: $${infraDiff.toFixed(2)})`);
    } else {
      console.log(`   ✅ Infrastructure cost allocation looks correct`);
    }
    
    if (monthlyDiff > 3) {
      console.log(`   ⚠️  Monthly operational cost differs significantly from expected (diff: $${monthlyDiff.toFixed(2)})`);
    } else {
      console.log(`   ✅ Monthly operational cost allocation looks correct`);
    }
    console.log('');
  }

  // Show most recent week's detailed breakdown
  if (weeklyData.length > 0) {
    const mostRecent = weeklyData[0];
    console.log('📅 MOST RECENT WEEK DETAILED BREAKDOWN:');
    console.log('-'.repeat(80));
    console.log(`   Week: ${mostRecent.from} to ${mostRecent.to}`);
    console.log(`   Revenue: $${mostRecent.revenue.toFixed(2)}`);
    console.log(`   Orders: ${mostRecent.orders}`);
    console.log(`   Margin: $${mostRecent.margin.toFixed(2)} (${mostRecent.marginPercent.toFixed(2)}%)`);
    console.log(`   Breakdown:`);
    console.log(`     - Gross Profit: $${mostRecent.grossProfit.toFixed(2)}`);
    console.log(`     - Shipping Profit: $${mostRecent.shippingProfit.toFixed(2)}`);
    console.log(`     - Platform Fees: $${mostRecent.platformFees.toFixed(2)}`);
    console.log(`     - Payment Processing Fees: $${mostRecent.paymentProcessingFees.toFixed(2)}`);
    console.log(`     - Monthly Operational Costs: $${mostRecent.monthlyOperationalCosts.toFixed(2)}`);
    console.log(`     - Infrastructure Costs: $${mostRecent.infrastructureCosts.toFixed(2)}`);
    console.log(`     - Return Cost: $${mostRecent.returnCost.toFixed(2)}`);
    console.log(`     - Ad Spend: $${mostRecent.adSpend.toFixed(2)}`);
    console.log(`     - Custom Orders Revenue: $${mostRecent.customOrdersRevenue.toFixed(2)}`);
    
    if (mostRecent.comparisonMargin !== undefined && mostRecent.comparisonRevenue !== undefined) {
      const marginChange = mostRecent.margin - mostRecent.comparisonMargin;
      const revenueChange = mostRecent.revenue - mostRecent.comparisonRevenue;
      console.log(`   Comparison to Previous Week:`);
      console.log(`     - Revenue Change: $${revenueChange >= 0 ? '+' : ''}${revenueChange.toFixed(2)}`);
      console.log(`     - Margin Change: $${marginChange >= 0 ? '+' : ''}${marginChange.toFixed(2)}`);
    }
    console.log('');
  }

  // Recommendations
  console.log('💡 RECOMMENDATIONS:');
  console.log('-'.repeat(80));
  
  if (negativeMarginWithNoRevenue.length > 0) {
    console.log('   1. Fix weekly report to show $0.00 margin when there are no orders');
    console.log('   2. Only allocate monthly/infrastructure costs to weeks with actual revenue');
    console.log('   3. OR show a message "No orders this week" instead of negative margin');
    console.log('');
  }
  
  if (suspiciousCosts.length > 0) {
    console.log('   4. Verify cost proration logic is working correctly for weekly reports');
    console.log('   5. Weekly costs should be ~$10-15 for infrastructure, ~$6-7 for monthly operational');
    console.log('');
  }
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);

    await auditWeeklyReports();

  } catch (error) {
    log.error('Audit weekly reports failed', error as Error);
    console.error('\n❌ Error auditing weekly reports:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

