/**
 * Comprehensive Email Data Validation
 * 
 * Deep validation of email data accuracy across all report types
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
  yesterdayComparison,
  priorWeek, 
  priorWeekComparison,
  priorMonth, 
  priorMonthComparison,
  priorYear,
  priorYearComparison,
  endOfDay,
  startOfDay
} from '../utils/dates.js';
import { 
  getSalesMetrics, 
  getTopSKUs, 
  getTopStores,
  getPeriodReport
} from '../reports/summaryQueries.js';

const log = logger.child({ operation: 'comprehensive_email_validation' });

interface ValidationIssue {
  severity: 'critical' | 'warning' | 'info';
  report: string;
  metric: string;
  issue: string;
  emailValue: any;
  expectedValue: any;
  difference?: number;
}

async function comprehensiveValidation() {
  log.info('Starting comprehensive email validation...');

  console.log('\n' + '='.repeat(80));
  console.log('🔍 COMPREHENSIVE EMAIL DATA VALIDATION');
  console.log('='.repeat(80) + '\n');

  const config = loadConfig();
  initDatabase(config.databaseUrl);

  const issues: ValidationIssue[] = [];

  // 1. Validate Daily Report
  console.log('1️⃣  DAILY REPORT VALIDATION');
  console.log('-'.repeat(80));
  await validateReport('Daily', yesterday(), yesterdayComparison(), issues);

  // 2. Validate Weekly Report
  console.log('\n\n2️⃣  WEEKLY REPORT VALIDATION');
  console.log('-'.repeat(80));
  await validateReport('Weekly', priorWeek(), priorWeekComparison(), issues);

  // 3. Validate Monthly Report
  console.log('\n\n3️⃣  MONTHLY REPORT VALIDATION');
  console.log('-'.repeat(80));
  await validateReport('Monthly', priorMonth(), priorMonthComparison(), issues);

  // 4. Validate Yearly Report
  console.log('\n\n4️⃣  YEARLY REPORT VALIDATION');
  console.log('-'.repeat(80));
  await validateReport('Yearly', priorYear(), priorYearComparison(), issues);

  // 5. Validate Date Range Boundaries
  console.log('\n\n5️⃣  DATE RANGE BOUNDARY VALIDATION');
  console.log('-'.repeat(80));
  await validateDateRanges(issues);

  // 6. Validate Top SKUs Ordering and Data
  console.log('\n\n6️⃣  TOP SKUs VALIDATION');
  console.log('-'.repeat(80));
  await validateTopSKUs(issues);

  // 7. Validate Comparison Calculations
  console.log('\n\n7️⃣  COMPARISON CALCULATIONS VALIDATION');
  console.log('-'.repeat(80));
  await validateComparisons(issues);

  // Summary
  console.log('\n\n' + '='.repeat(80));
  console.log('📊 VALIDATION SUMMARY');
  console.log('='.repeat(80) + '\n');

  const critical = issues.filter(i => i.severity === 'critical');
  const warnings = issues.filter(i => i.severity === 'warning');
  const info = issues.filter(i => i.severity === 'info');

  if (issues.length === 0) {
    console.log('✅ ALL VALIDATIONS PASSED! Email data is 100% accurate.\n');
  } else {
    console.log(`Found ${issues.length} issue(s):`);
    console.log(`  🔴 Critical: ${critical.length}`);
    console.log(`  🟡 Warnings: ${warnings.length}`);
    console.log(`  🔵 Info: ${info.length}\n`);

    if (critical.length > 0) {
      console.log('🔴 CRITICAL ISSUES:');
      critical.forEach(issue => {
        console.log(`\n  [${issue.report}] ${issue.metric}: ${issue.issue}`);
        console.log(`     Email: ${JSON.stringify(issue.emailValue)}`);
        console.log(`     Expected: ${JSON.stringify(issue.expectedValue)}`);
        if (issue.difference !== undefined) {
          console.log(`     Difference: ${issue.difference}`);
        }
      });
    }

    if (warnings.length > 0) {
      console.log('\n🟡 WARNINGS:');
      warnings.forEach(issue => {
        console.log(`\n  [${issue.report}] ${issue.metric}: ${issue.issue}`);
      });
    }
  }

  log.info('Comprehensive validation completed', { 
    totalIssues: issues.length,
    critical: critical.length,
    warnings: warnings.length
  });

  return { allAccurate: issues.length === 0, issues };
}

async function validateReport(
  reportType: string,
  dateRange: { from: Date; to: Date },
  comparisonRange: { from: Date; to: Date } | undefined,
  issues: ValidationIssue[]
) {
  console.log(`Date Range: ${dateRange.from.toISOString()} to ${dateRange.to.toISOString()}`);

  // Get email report data
  const report = await getPeriodReport(reportType, dateRange, comparisonRange, reportType !== 'Daily');
  
  // Get direct query data
  const directMetrics = await getSalesMetrics(dateRange);

  // Verify revenue
  const revenueDiff = Math.abs(report.metrics.totalRevenue - directMetrics.totalRevenue);
  if (revenueDiff > 0.01) {
    issues.push({
      severity: 'critical',
      report: reportType,
      metric: 'Revenue',
      issue: 'Revenue mismatch between email and direct query',
      emailValue: report.metrics.totalRevenue,
      expectedValue: directMetrics.totalRevenue,
      difference: revenueDiff,
    });
    console.log(`❌ Revenue mismatch: Email=${report.metrics.totalRevenue}, Direct=${directMetrics.totalRevenue}`);
  } else {
    console.log(`✅ Revenue: $${report.metrics.totalRevenue.toFixed(2)} (matches)`);
  }

  // Verify orders
  if (report.metrics.orderCount !== directMetrics.orderCount) {
    issues.push({
      severity: 'critical',
      report: reportType,
      metric: 'Order Count',
      issue: 'Order count mismatch',
      emailValue: report.metrics.orderCount,
      expectedValue: directMetrics.orderCount,
      difference: Math.abs(report.metrics.orderCount - directMetrics.orderCount),
    });
    console.log(`❌ Orders mismatch: Email=${report.metrics.orderCount}, Direct=${directMetrics.orderCount}`);
  } else {
    console.log(`✅ Orders: ${report.metrics.orderCount} (matches)`);
  }

  // Verify units
  if (report.metrics.unitsSold !== directMetrics.unitsSold) {
    issues.push({
      severity: 'critical',
      report: reportType,
      metric: 'Units Sold',
      issue: 'Units sold mismatch',
      emailValue: report.metrics.unitsSold,
      expectedValue: directMetrics.unitsSold,
      difference: Math.abs(report.metrics.unitsSold - directMetrics.unitsSold),
    });
    console.log(`❌ Units mismatch: Email=${report.metrics.unitsSold}, Direct=${directMetrics.unitsSold}`);
  } else {
    console.log(`✅ Units: ${report.metrics.unitsSold} (matches)`);
  }

  // Verify margin calculation
  const marginDiff = Math.abs(report.metrics.marginDollars - directMetrics.marginDollars);
  if (marginDiff > 0.01) {
    issues.push({
      severity: 'critical',
      report: reportType,
      metric: 'Margin',
      issue: 'Margin calculation mismatch',
      emailValue: report.metrics.marginDollars,
      expectedValue: directMetrics.marginDollars,
      difference: marginDiff,
    });
    console.log(`❌ Margin mismatch: Email=${report.metrics.marginDollars}, Direct=${directMetrics.marginDollars}`);
  } else {
    console.log(`✅ Margin: $${report.metrics.marginDollars.toFixed(2)} (${report.metrics.marginPercent.toFixed(1)}%)`);
  }

  // Check for negative margin with no revenue
  if (report.metrics.marginDollars < 0 && report.metrics.totalRevenue === 0 && report.metrics.orderCount === 0) {
    issues.push({
      severity: 'critical',
      report: reportType,
      metric: 'Margin',
      issue: 'Negative margin with no revenue/orders (costs allocated incorrectly)',
      emailValue: report.metrics.marginDollars,
      expectedValue: 0,
    });
    console.log(`❌ Negative margin with no revenue: ${report.metrics.marginDollars}`);
  }

  // Verify custom orders revenue
  const customRevenueDiff = Math.abs(report.metrics.customOrdersRevenue - directMetrics.customOrdersRevenue);
  if (customRevenueDiff > 0.01) {
    issues.push({
      severity: 'warning',
      report: reportType,
      metric: 'Custom Orders Revenue',
      issue: 'Custom orders revenue mismatch',
      emailValue: report.metrics.customOrdersRevenue,
      expectedValue: directMetrics.customOrdersRevenue,
      difference: customRevenueDiff,
    });
  }
}

async function validateDateRanges(issues: ValidationIssue[]) {
  // Check that date ranges include full days
  const dailyRange = yesterday();
  const fromTime = dailyRange.from.getTime();
  const toTime = dailyRange.to.getTime();
  const dayStart = startOfDay(dailyRange.from).getTime();
  const dayEnd = endOfDay(dailyRange.from).getTime();

  if (fromTime !== dayStart || toTime < dayEnd) {
    issues.push({
      severity: 'critical',
      report: 'Daily',
      metric: 'Date Range',
      issue: 'Date range does not include full day',
      emailValue: { from: dailyRange.from.toISOString(), to: dailyRange.to.toISOString() },
      expectedValue: { from: new Date(dayStart).toISOString(), to: new Date(dayEnd).toISOString() },
    });
    console.log(`❌ Daily date range incomplete`);
  } else {
    console.log(`✅ Daily date range includes full day`);
  }

  // Check monthly includes 12/31 if it's January
  const now = new Date();
  if (now.getMonth() === 0) { // January
    const monthlyRange = priorMonth();
    const dec31 = new Date(now.getFullYear() - 1, 11, 31);
    const includesDec31 = monthlyRange.from <= dec31 && monthlyRange.to >= dec31;
    
    if (!includesDec31) {
      issues.push({
        severity: 'critical',
        report: 'Monthly',
        metric: 'Date Range',
        issue: 'December 31st not included in prior month report',
        emailValue: { from: monthlyRange.from.toISOString(), to: monthlyRange.to.toISOString() },
        expectedValue: 'Should include 12/31',
      });
      console.log(`❌ Monthly report missing 12/31`);
    } else {
      console.log(`✅ Monthly report includes 12/31`);
    }
  }

  // Check yearly includes 12/31
  const yearlyRange = priorYear();
  const dec31 = new Date(yearlyRange.to.getFullYear(), 11, 31);
  const yearIncludesDec31 = yearlyRange.from <= dec31 && yearlyRange.to >= dec31;
  
  if (!yearIncludesDec31) {
    issues.push({
      severity: 'critical',
      report: 'Yearly',
      metric: 'Date Range',
      issue: 'December 31st not included in prior year report',
      emailValue: { from: yearlyRange.from.toISOString(), to: yearlyRange.to.toISOString() },
      expectedValue: 'Should include 12/31',
    });
    console.log(`❌ Yearly report missing 12/31`);
  } else {
    console.log(`✅ Yearly report includes 12/31`);
  }
}

async function validateTopSKUs(issues: ValidationIssue[]) {
  const dailyRange = yesterday();
  const reportTopSKUs = await getTopSKUs(dailyRange, 10);
  
  // Direct query for top SKUs by units
  const directTopSKUs = await query<{
    normalized_sku: string;
    units_sold: string;
    revenue: string;
  }>(
    `SELECT
      oi.normalized_sku,
      SUM(oi.quantity) as units_sold,
      SUM(oi.line_total) as revenue
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.placed_at >= $1::timestamp
      AND o.placed_at <= $2::timestamp
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
    GROUP BY oi.normalized_sku
    ORDER BY units_sold DESC
    LIMIT 10`,
    [dailyRange.from.toISOString(), dailyRange.to.toISOString()]
  );

  // Check ordering
  let orderingCorrect = true;
  for (let i = 0; i < reportTopSKUs.length - 1; i++) {
    if (reportTopSKUs[i].unitsSold < reportTopSKUs[i + 1].unitsSold) {
      orderingCorrect = false;
      issues.push({
        severity: 'critical',
        report: 'All',
        metric: 'Top SKUs Ordering',
        issue: `SKUs not ordered by units_sold DESC: ${reportTopSKUs[i].normalizedSku} (${reportTopSKUs[i].unitsSold}) < ${reportTopSKUs[i + 1].normalizedSku} (${reportTopSKUs[i + 1].unitsSold})`,
        emailValue: 'Not ordered correctly',
        expectedValue: 'Ordered by units_sold DESC',
      });
      break;
    }
  }

  if (orderingCorrect) {
    console.log(`✅ Top SKUs correctly ordered by units_sold DESC`);
  } else {
    console.log(`❌ Top SKUs ordering incorrect`);
  }

  // Compare first SKU
  if (reportTopSKUs.length > 0 && directTopSKUs.length > 0) {
    const firstMatch = reportTopSKUs[0].normalizedSku === directTopSKUs[0].normalized_sku &&
                      reportTopSKUs[0].unitsSold === parseInt(directTopSKUs[0].units_sold);
    
    if (!firstMatch) {
      issues.push({
        severity: 'critical',
        report: 'All',
        metric: 'Top SKU',
        issue: 'Top SKU mismatch between email and direct query',
        emailValue: { sku: reportTopSKUs[0].normalizedSku, units: reportTopSKUs[0].unitsSold },
        expectedValue: { sku: directTopSKUs[0].normalized_sku, units: parseInt(directTopSKUs[0].units_sold) },
      });
      console.log(`❌ Top SKU mismatch`);
    } else {
      console.log(`✅ Top SKU matches: ${reportTopSKUs[0].normalizedSku} (${reportTopSKUs[0].unitsSold} units)`);
    }
  }
}

async function validateComparisons(issues: ValidationIssue[]) {
  const dailyRange = yesterday();
  const comparisonRange = yesterdayComparison();
  const report = await getPeriodReport('Daily', dailyRange, comparisonRange, false);

  if (report.comparison) {
    const { current, prior, change } = report.comparison;

    // Verify comparison calculations
    const expectedRevenueChange = current.revenue - prior.revenue;
    const actualRevenueChange = change.revenue;
    
    if (Math.abs(expectedRevenueChange - actualRevenueChange) > 0.01) {
      issues.push({
        severity: 'critical',
        report: 'Daily',
        metric: 'Comparison Revenue',
        issue: 'Revenue change calculation incorrect',
        emailValue: actualRevenueChange,
        expectedValue: expectedRevenueChange,
      });
      console.log(`❌ Revenue change calculation incorrect`);
    } else {
      console.log(`✅ Revenue change: ${formatCurrency(change.revenue)} (${change.revenuePercent.toFixed(1)}%)`);
    }

    // Check for nonsensical comparisons
    if (prior.marginDollars === 0 && current.marginDollars === 0 && change.marginPercent !== 0) {
      issues.push({
        severity: 'warning',
        report: 'Daily',
        metric: 'Comparison Margin',
        issue: 'Comparison shows percentage change when both periods are zero',
        emailValue: change.marginPercent,
        expectedValue: 0,
      });
      console.log(`⚠️  Comparison shows % change when both periods are zero`);
    }

    // Check margin comparison
    const expectedMarginChange = current.marginDollars - prior.marginDollars;
    if (Math.abs(expectedMarginChange - change.margin) > 0.01) {
      issues.push({
        severity: 'critical',
        report: 'Daily',
        metric: 'Comparison Margin',
        issue: 'Margin change calculation incorrect',
        emailValue: change.margin,
        expectedValue: expectedMarginChange,
      });
      console.log(`❌ Margin change calculation incorrect`);
    } else {
      console.log(`✅ Margin change: ${formatCurrency(change.margin)} (${change.marginPercent.toFixed(1)}%)`);
    }
  }
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('comprehensive-email-validation.ts')) {
  comprehensiveValidation()
    .then(({ allAccurate }) => {
      console.log(allAccurate ? '\n✅ ALL VALIDATIONS PASSED\n' : '\n❌ VALIDATION ISSUES FOUND\n');
      process.exit(allAccurate ? 0 : 1);
    })
    .catch((error) => {
      console.error('\n❌ Validation failed:', error);
      log.error('Validation failed', error);
      process.exit(1);
    });
}

export { comprehensiveValidation };

