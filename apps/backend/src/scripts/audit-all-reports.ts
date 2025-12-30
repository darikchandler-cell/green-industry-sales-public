/**
 * Full Reporting Audit Script
 * 
 * Comprehensive audit of all report types (daily, weekly, monthly, quarterly, yearly)
 * Checks for data issues, calculation errors, and cost allocation problems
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
import { 
  yesterday, 
  priorWeek, 
  priorMonth, 
  priorQuarter, 
  priorYear,
  yesterdayComparison,
  priorWeekComparison,
  priorMonthComparison,
  priorQuarterComparison,
  priorYearComparison
} from '../utils/dates.js';
import { getSalesMetrics, getPeriodReport } from '../reports/summaryQueries.js';

const log = logger.child({ operation: 'audit_all_reports' });

interface ReportAuditResult {
  reportType: string;
  period: string;
  from: string;
  to: string;
  revenue: number;
  orders: number;
  margin: number;
  marginPercent: number;
  issues: string[];
  warnings: string[];
  costBreakdown: {
    grossProfit: number;
    shippingProfit: number;
    platformFees: number;
    paymentProcessingFees: number;
    monthlyOperationalCosts: number;
    infrastructureCosts: number;
    returnCost: number;
    adSpend: number;
  };
}

async function auditAllReports() {
  log.info('Starting comprehensive report audit...');

  console.log('\n' + '='.repeat(80));
  console.log('📊 COMPREHENSIVE REPORTING AUDIT');
  console.log('='.repeat(80) + '\n');

  const auditResults: ReportAuditResult[] = [];

  // 1. Daily Report Audit
  console.log('📅 AUDITING DAILY REPORTS...');
  console.log('-'.repeat(80));
  
  const dailyRange = yesterday();
  const dailyComparison = yesterdayComparison();
  
  try {
    const dailyMetrics = await getSalesMetrics(dailyRange);
    const dailyComparisonMetrics = await getSalesMetrics(dailyComparison);
    
    const dailyIssues: string[] = [];
    const dailyWarnings: string[] = [];
    
    // Check for issues
    if (dailyMetrics.orderCount === 0 && dailyMetrics.marginDollars < 0) {
      dailyIssues.push('Negative margin with no orders - costs should not be allocated');
    }
    
    if (dailyMetrics.orderCount === 0 && dailyMetrics.totalRevenue === 0 && dailyMetrics.infrastructureCosts > 0) {
      dailyIssues.push('Infrastructure costs allocated to day with no orders');
    }
    
    if (dailyMetrics.marginPercent < -50) {
      dailyWarnings.push(`Very negative margin: ${dailyMetrics.marginPercent.toFixed(1)}%`);
    }
    
    if (dailyMetrics.totalRevenue > 0 && dailyMetrics.marginDollars < 0) {
      dailyWarnings.push('Negative margin despite having revenue');
    }
    
    // Check cost allocation
    const daysInMonth = new Date(dailyRange.from.getFullYear(), dailyRange.from.getMonth() + 1, 0).getDate();
    const expectedInfraCost = dailyMetrics.orderCount > 0 ? (46.27 / daysInMonth) : 0;
    if (Math.abs(dailyMetrics.infrastructureCosts - expectedInfraCost) > 1 && dailyMetrics.orderCount > 0) {
      dailyWarnings.push(`Infrastructure cost allocation may be incorrect: $${dailyMetrics.infrastructureCosts.toFixed(2)} (expected ~$${expectedInfraCost.toFixed(2)})`);
    }
    
    auditResults.push({
      reportType: 'Daily',
      period: `${dailyRange.from.toISOString().split('T')[0]}`,
      from: dailyRange.from.toISOString().split('T')[0],
      to: dailyRange.to.toISOString().split('T')[0],
      revenue: dailyMetrics.totalRevenue,
      orders: dailyMetrics.orderCount,
      margin: dailyMetrics.marginDollars,
      marginPercent: dailyMetrics.marginPercent,
      issues: dailyIssues,
      warnings: dailyWarnings,
      costBreakdown: {
        grossProfit: dailyMetrics.grossProfit,
        shippingProfit: dailyMetrics.shippingProfit,
        platformFees: dailyMetrics.platformFees,
        paymentProcessingFees: dailyMetrics.paymentProcessingFees,
        monthlyOperationalCosts: dailyMetrics.monthlyOperationalCosts,
        infrastructureCosts: dailyMetrics.infrastructureCosts,
        returnCost: dailyMetrics.returnCost,
        adSpend: dailyMetrics.adSpend,
      },
    });
    
    console.log(`   ✅ Daily Report (${dailyRange.from.toISOString().split('T')[0]})`);
    console.log(`      Revenue: $${dailyMetrics.totalRevenue.toFixed(2)}, Orders: ${dailyMetrics.orderCount}, Margin: $${dailyMetrics.marginDollars.toFixed(2)}`);
    if (dailyIssues.length > 0) {
      console.log(`      ❌ Issues: ${dailyIssues.join(', ')}`);
    }
    if (dailyWarnings.length > 0) {
      console.log(`      ⚠️  Warnings: ${dailyWarnings.join(', ')}`);
    }
  } catch (error) {
    console.log(`   ❌ Error auditing daily report: ${error}`);
  }
  
  console.log('');

  // 2. Weekly Report Audit
  console.log('📅 AUDITING WEEKLY REPORTS...');
  console.log('-'.repeat(80));
  
  const weeklyRange = priorWeek();
  const weeklyComparison = priorWeekComparison();
  
  try {
    const weeklyMetrics = await getSalesMetrics(weeklyRange);
    const weeklyComparisonMetrics = await getSalesMetrics(weeklyComparison);
    
    const weeklyIssues: string[] = [];
    const weeklyWarnings: string[] = [];
    
    if (weeklyMetrics.orderCount === 0 && weeklyMetrics.marginDollars < 0) {
      weeklyIssues.push('Negative margin with no orders');
    }
    
    if (weeklyMetrics.marginPercent < -50) {
      weeklyWarnings.push(`Very negative margin: ${weeklyMetrics.marginPercent.toFixed(1)}%`);
    }
    
    // Check cost allocation (should be ~$10-15 for infrastructure per week)
    if (weeklyMetrics.infrastructureCosts > 50) {
      weeklyWarnings.push(`Suspicious infrastructure cost: $${weeklyMetrics.infrastructureCosts.toFixed(2)} (expected ~$10-15 per week)`);
    }
    
    auditResults.push({
      reportType: 'Weekly',
      period: `${weeklyRange.from.toISOString().split('T')[0]} to ${weeklyRange.to.toISOString().split('T')[0]}`,
      from: weeklyRange.from.toISOString().split('T')[0],
      to: weeklyRange.to.toISOString().split('T')[0],
      revenue: weeklyMetrics.totalRevenue,
      orders: weeklyMetrics.orderCount,
      margin: weeklyMetrics.marginDollars,
      marginPercent: weeklyMetrics.marginPercent,
      issues: weeklyIssues,
      warnings: weeklyWarnings,
      costBreakdown: {
        grossProfit: weeklyMetrics.grossProfit,
        shippingProfit: weeklyMetrics.shippingProfit,
        platformFees: weeklyMetrics.platformFees,
        paymentProcessingFees: weeklyMetrics.paymentProcessingFees,
        monthlyOperationalCosts: weeklyMetrics.monthlyOperationalCosts,
        infrastructureCosts: weeklyMetrics.infrastructureCosts,
        returnCost: weeklyMetrics.returnCost,
        adSpend: weeklyMetrics.adSpend,
      },
    });
    
    console.log(`   ✅ Weekly Report (${weeklyRange.from.toISOString().split('T')[0]} to ${weeklyRange.to.toISOString().split('T')[0]})`);
    console.log(`      Revenue: $${weeklyMetrics.totalRevenue.toFixed(2)}, Orders: ${weeklyMetrics.orderCount}, Margin: $${weeklyMetrics.marginDollars.toFixed(2)}`);
    if (weeklyIssues.length > 0) {
      console.log(`      ❌ Issues: ${weeklyIssues.join(', ')}`);
    }
    if (weeklyWarnings.length > 0) {
      console.log(`      ⚠️  Warnings: ${weeklyWarnings.join(', ')}`);
    }
  } catch (error) {
    console.log(`   ❌ Error auditing weekly report: ${error}`);
  }
  
  console.log('');

  // 3. Monthly Report Audit
  console.log('📅 AUDITING MONTHLY REPORTS...');
  console.log('-'.repeat(80));
  
  const monthlyRange = priorMonth();
  const monthlyComparison = priorMonthComparison();
  
  try {
    const monthlyMetrics = await getSalesMetrics(monthlyRange);
    const monthlyComparisonMetrics = await getSalesMetrics(monthlyComparison);
    
    const monthlyIssues: string[] = [];
    const monthlyWarnings: string[] = [];
    
    if (monthlyMetrics.orderCount === 0 && monthlyMetrics.marginDollars < 0) {
      monthlyIssues.push('Negative margin with no orders');
    }
    
    if (monthlyMetrics.marginPercent < -50) {
      monthlyWarnings.push(`Very negative margin: ${monthlyMetrics.marginPercent.toFixed(1)}%`);
    }
    
    auditResults.push({
      reportType: 'Monthly',
      period: `${monthlyRange.from.toISOString().split('T')[0]} to ${monthlyRange.to.toISOString().split('T')[0]}`,
      from: monthlyRange.from.toISOString().split('T')[0],
      to: monthlyRange.to.toISOString().split('T')[0],
      revenue: monthlyMetrics.totalRevenue,
      orders: monthlyMetrics.orderCount,
      margin: monthlyMetrics.marginDollars,
      marginPercent: monthlyMetrics.marginPercent,
      issues: monthlyIssues,
      warnings: monthlyWarnings,
      costBreakdown: {
        grossProfit: monthlyMetrics.grossProfit,
        shippingProfit: monthlyMetrics.shippingProfit,
        platformFees: monthlyMetrics.platformFees,
        paymentProcessingFees: monthlyMetrics.paymentProcessingFees,
        monthlyOperationalCosts: monthlyMetrics.monthlyOperationalCosts,
        infrastructureCosts: monthlyMetrics.infrastructureCosts,
        returnCost: monthlyMetrics.returnCost,
        adSpend: monthlyMetrics.adSpend,
      },
    });
    
    console.log(`   ✅ Monthly Report (${monthlyRange.from.toISOString().split('T')[0]} to ${monthlyRange.to.toISOString().split('T')[0]})`);
    console.log(`      Revenue: $${monthlyMetrics.totalRevenue.toFixed(2)}, Orders: ${monthlyMetrics.orderCount}, Margin: $${monthlyMetrics.marginDollars.toFixed(2)}`);
    if (monthlyIssues.length > 0) {
      console.log(`      ❌ Issues: ${monthlyIssues.join(', ')}`);
    }
    if (monthlyWarnings.length > 0) {
      console.log(`      ⚠️  Warnings: ${monthlyWarnings.join(', ')}`);
    }
  } catch (error) {
    console.log(`   ❌ Error auditing monthly report: ${error}`);
  }
  
  console.log('');

  // 4. Quarterly Report Audit
  console.log('📅 AUDITING QUARTERLY REPORTS...');
  console.log('-'.repeat(80));
  
  const quarterlyRange = priorQuarter();
  const quarterlyComparison = priorQuarterComparison();
  
  try {
    const quarterlyMetrics = await getSalesMetrics(quarterlyRange);
    const quarterlyComparisonMetrics = await getSalesMetrics(quarterlyComparison);
    
    const quarterlyIssues: string[] = [];
    const quarterlyWarnings: string[] = [];
    
    if (quarterlyMetrics.orderCount === 0 && quarterlyMetrics.marginDollars < 0) {
      quarterlyIssues.push('Negative margin with no orders');
    }
    
    auditResults.push({
      reportType: 'Quarterly',
      period: `${quarterlyRange.from.toISOString().split('T')[0]} to ${quarterlyRange.to.toISOString().split('T')[0]}`,
      from: quarterlyRange.from.toISOString().split('T')[0],
      to: quarterlyRange.to.toISOString().split('T')[0],
      revenue: quarterlyMetrics.totalRevenue,
      orders: quarterlyMetrics.orderCount,
      margin: quarterlyMetrics.marginDollars,
      marginPercent: quarterlyMetrics.marginPercent,
      issues: quarterlyIssues,
      warnings: quarterlyWarnings,
      costBreakdown: {
        grossProfit: quarterlyMetrics.grossProfit,
        shippingProfit: quarterlyMetrics.shippingProfit,
        platformFees: quarterlyMetrics.platformFees,
        paymentProcessingFees: quarterlyMetrics.paymentProcessingFees,
        monthlyOperationalCosts: quarterlyMetrics.monthlyOperationalCosts,
        infrastructureCosts: quarterlyMetrics.infrastructureCosts,
        returnCost: quarterlyMetrics.returnCost,
        adSpend: quarterlyMetrics.adSpend,
      },
    });
    
    console.log(`   ✅ Quarterly Report (${quarterlyRange.from.toISOString().split('T')[0]} to ${quarterlyRange.to.toISOString().split('T')[0]})`);
    console.log(`      Revenue: $${quarterlyMetrics.totalRevenue.toFixed(2)}, Orders: ${quarterlyMetrics.orderCount}, Margin: $${quarterlyMetrics.marginDollars.toFixed(2)}`);
  } catch (error) {
    console.log(`   ❌ Error auditing quarterly report: ${error}`);
  }
  
  console.log('');

  // Summary
  console.log('📊 AUDIT SUMMARY');
  console.log('='.repeat(80));
  
  const totalIssues = auditResults.reduce((sum, r) => sum + r.issues.length, 0);
  const totalWarnings = auditResults.reduce((sum, r) => sum + r.warnings.length, 0);
  
  console.log(`   Total Report Types Audited: ${auditResults.length}`);
  console.log(`   Total Issues Found: ${totalIssues}`);
  console.log(`   Total Warnings Found: ${totalWarnings}`);
  console.log('');
  
  if (totalIssues === 0 && totalWarnings === 0) {
    console.log('   ✅ All reports look good! No issues or warnings found.');
  } else {
    console.log('   📋 DETAILED BREAKDOWN:');
    console.log('');
    
    auditResults.forEach(result => {
      if (result.issues.length > 0 || result.warnings.length > 0) {
        console.log(`   ${result.reportType} Report (${result.period}):`);
        console.log(`      Revenue: $${result.revenue.toFixed(2)}, Orders: ${result.orders}, Margin: $${result.margin.toFixed(2)} (${result.marginPercent.toFixed(1)}%)`);
        
        if (result.issues.length > 0) {
          result.issues.forEach(issue => console.log(`      ❌ ${issue}`));
        }
        
        if (result.warnings.length > 0) {
          result.warnings.forEach(warning => console.log(`      ⚠️  ${warning}`));
        }
        
        console.log(`      Cost Breakdown:`);
        console.log(`        - Gross Profit: $${result.costBreakdown.grossProfit.toFixed(2)}`);
        console.log(`        - Shipping Profit: $${result.costBreakdown.shippingProfit.toFixed(2)}`);
        console.log(`        - Platform Fees: $${result.costBreakdown.platformFees.toFixed(2)}`);
        console.log(`        - Payment Processing Fees: $${result.costBreakdown.paymentProcessingFees.toFixed(2)}`);
        console.log(`        - Monthly Operational Costs: $${result.costBreakdown.monthlyOperationalCosts.toFixed(2)}`);
        console.log(`        - Infrastructure Costs: $${result.costBreakdown.infrastructureCosts.toFixed(2)}`);
        console.log(`        - Return Cost: $${result.costBreakdown.returnCost.toFixed(2)}`);
        console.log(`        - Ad Spend: $${result.costBreakdown.adSpend.toFixed(2)}`);
        console.log('');
      }
    });
  }
  
  // Data quality checks
  console.log('🔍 DATA QUALITY CHECKS:');
  console.log('-'.repeat(80));
  
  // Check for orders without revenue
  const ordersWithoutRevenue = await query<{ count: string }>(
    `SELECT COUNT(*) as count
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE o.placed_at >= NOW() - INTERVAL '30 days'
       AND oi.line_total = 0
       AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')`
  );
  
  const zeroRevenueCount = parseInt(ordersWithoutRevenue[0]?.count || '0');
  if (zeroRevenueCount > 0) {
    console.log(`   ⚠️  Found ${zeroRevenueCount} orders with $0.00 revenue in last 30 days`);
  } else {
    console.log(`   ✅ No orders with zero revenue found`);
  }
  
  // Check for negative margins on successful orders
  const negativeMarginOrders = await query<{ count: string }>(
    `SELECT COUNT(DISTINCT o.id) as count
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE o.placed_at >= NOW() - INTERVAL '30 days'
       AND o.status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
       AND (oi.line_total - (get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity)) < 0`
  );
  
  const negMarginCount = parseInt(negativeMarginOrders[0]?.count || '0');
  if (negMarginCount > 0) {
    console.log(`   ⚠️  Found ${negMarginCount} successful orders with negative gross profit in last 30 days`);
  } else {
    console.log(`   ✅ No successful orders with negative gross profit found`);
  }
  
  console.log('');
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);

    await auditAllReports();

  } catch (error) {
    log.error('Audit all reports failed', error as Error);
    console.error('\n❌ Error auditing reports:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

