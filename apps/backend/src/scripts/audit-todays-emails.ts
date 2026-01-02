/**
 * Audit Today's Emails
 * 
 * Audits the emails sent today to find discrepancies between
 * what was sent and what the actual data shows.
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
  formatDateShort
} from '../utils/dates.js';
import { 
  getSalesMetrics, 
  getTopSKUs, 
  getTopStores,
  getPeriodReport
} from '../reports/summaryQueries.js';

const log = logger.child({ operation: 'audit_todays_emails' });

interface EmailLog {
  id: number;
  run_type: string;
  started_at: Date | string;
  finished_at: Date | string | null;
  status: string;
  details: any;
}

interface Discrepancy {
  type: 'missing_data' | 'incorrect_calculation' | 'date_range' | 'ordering' | 'comparison';
  severity: 'critical' | 'warning' | 'info';
  report: string;
  issue: string;
  expected: any;
  actual: any;
}

async function auditTodaysEmails() {
  log.info('Starting audit of today\'s emails...');

  console.log('\n' + '='.repeat(80));
  console.log('📧 AUDIT: TODAY\'S EMAIL REPORTS');
  console.log('='.repeat(80) + '\n');

  const config = loadConfig();
  initDatabase(config.databaseUrl);

  const today = new Date();
  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(today);
  todayEnd.setHours(23, 59, 59, 999);

  // Get today's email logs
  const emailLogs = await query<{
    id: number;
    run_type: string;
    started_at: Date | string;
    finished_at: Date | string | null;
    status: string;
    details: any;
  }>(
    `SELECT id, run_type, started_at, finished_at, status, details
     FROM sync_log
     WHERE run_type = 'summary_email'
       AND started_at >= $1
       AND started_at <= $2
     ORDER BY started_at DESC`,
    [todayStart, todayEnd]
  );

  console.log(`📊 Found ${emailLogs.length} email run(s) today\n`);

  if (emailLogs.length === 0) {
    console.log('⚠️  No emails were sent today. This may be normal if it\'s not a scheduled day.\n');
    return;
  }

  const discrepancies: Discrepancy[] = [];

  // Analyze each email log
  for (const emailLog of emailLogs) {
    console.log(`\n${'='.repeat(80)}`);
    console.log(`📬 Email Run #${emailLog.id}`);
    let startedAt: Date;
    try {
      const dateValue = emailLog.started_at;
      if (!dateValue) {
        console.log(`   ⚠️  Missing started_at field`);
        continue;
      }
      startedAt = dateValue instanceof Date 
        ? dateValue 
        : new Date(dateValue);
      if (isNaN(startedAt.getTime())) {
        console.log(`   ⚠️  Invalid date: ${dateValue}`);
        continue;
      }
      console.log(`   Started: ${startedAt.toISOString()}`);
    } catch (e) {
      console.log(`   ⚠️  Error parsing date: ${emailLog.started_at}`);
      continue;
    }
    console.log(`   Status: ${emailLog.status}`);
    console.log(`   Reports: ${JSON.stringify(emailLog.details?.reports || [])}`);
    console.log('-'.repeat(80));

    // Determine which reports were sent based on the date
    const reportDate = startedAt;
    const reports = emailLog.details?.reports || [];

    // Audit each report type
    if (reports.includes('daily')) {
      await auditDailyReport(reportDate, discrepancies);
    }
    if (reports.includes('weekly')) {
      await auditWeeklyReport(reportDate, discrepancies);
    }
    if (reports.includes('monthly')) {
      await auditMonthlyReport(reportDate, discrepancies);
    }
    if (reports.includes('yearly')) {
      await auditYearlyReport(reportDate, discrepancies);
    }
  }

  // Summary
  console.log('\n\n' + '='.repeat(80));
  console.log('📊 DISCREPANCY SUMMARY');
  console.log('='.repeat(80) + '\n');

  const critical = discrepancies.filter(d => d.severity === 'critical');
  const warnings = discrepancies.filter(d => d.severity === 'warning');
  const info = discrepancies.filter(d => d.severity === 'info');

  if (discrepancies.length === 0) {
    console.log('✅ No discrepancies found! All email data appears accurate.\n');
  } else {
    console.log(`❌ Found ${discrepancies.length} discrepancy(ies):`);
    console.log(`   🔴 Critical: ${critical.length}`);
    console.log(`   🟡 Warnings: ${warnings.length}`);
    console.log(`   🔵 Info: ${info.length}\n`);

    // Group by type
    const byType = new Map<string, Discrepancy[]>();
    discrepancies.forEach(d => {
      const key = d.type;
      if (!byType.has(key)) {
        byType.set(key, []);
      }
      byType.get(key)!.push(d);
    });

    byType.forEach((items, type) => {
      console.log(`\n📋 ${type.toUpperCase()} (${items.length}):`);
      items.forEach(item => {
        const icon = item.severity === 'critical' ? '🔴' : item.severity === 'warning' ? '🟡' : '🔵';
        console.log(`   ${icon} [${item.report}] ${item.issue}`);
        if (item.expected !== undefined && item.actual !== undefined) {
          console.log(`      Expected: ${JSON.stringify(item.expected)}`);
          console.log(`      Actual: ${JSON.stringify(item.actual)}`);
        }
      });
    });
  }

  log.info('Audit completed', { discrepancies: discrepancies.length });
}

async function auditDailyReport(date: Date, discrepancies: Discrepancy[]) {
  console.log('\n📅 DAILY REPORT AUDIT');
  console.log('-'.repeat(80));

  const dateRange = yesterday();
  const comparisonRange = yesterdayComparison();

  console.log(`   Date Range: ${dateRange.from.toISOString()} to ${dateRange.to.toISOString()}`);

  // Get actual data
  const report = await getPeriodReport('Daily', dateRange, comparisonRange, false);
  const directMetrics = await getSalesMetrics(dateRange);
  const directTopSKUs = await getTopSKUs(dateRange, 10);

  // Check date range includes full day
  const fromTime = dateRange.from.getTime();
  const toTime = dateRange.to.getTime();
  const dayStart = new Date(dateRange.from);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dateRange.from);
  dayEnd.setHours(23, 59, 59, 999);

  if (fromTime !== dayStart.getTime() || toTime < dayEnd.getTime()) {
    discrepancies.push({
      type: 'date_range',
      severity: 'critical',
      report: 'daily',
      issue: 'Date range does not include full day',
      expected: { from: dayStart.toISOString(), to: dayEnd.toISOString() },
      actual: { from: dateRange.from.toISOString(), to: dateRange.to.toISOString() },
    });
  }

  // Check metrics match
  if (Math.abs(report.metrics.totalRevenue - directMetrics.totalRevenue) > 0.01) {
    discrepancies.push({
      type: 'incorrect_calculation',
      severity: 'critical',
      report: 'daily',
      issue: 'Revenue mismatch',
      expected: directMetrics.totalRevenue,
      actual: report.metrics.totalRevenue,
    });
  }

  // Check top SKUs ordering (should be by units_sold DESC)
  for (let i = 0; i < report.topSkus.length - 1; i++) {
    if (report.topSkus[i].unitsSold < report.topSkus[i + 1].unitsSold) {
      discrepancies.push({
        type: 'ordering',
        severity: 'critical',
        report: 'daily',
        issue: `Top SKUs not ordered by units_sold DESC: ${report.topSkus[i].normalizedSku} (${report.topSkus[i].unitsSold}) < ${report.topSkus[i + 1].normalizedSku} (${report.topSkus[i + 1].unitsSold})`,
        expected: 'Ordered by units_sold DESC',
        actual: 'Not properly ordered',
      });
      break;
    }
  }

  // Check for negative margin with no revenue
  if (report.metrics.marginDollars < 0 && report.metrics.totalRevenue === 0 && report.metrics.orderCount === 0) {
    discrepancies.push({
      type: 'incorrect_calculation',
      severity: 'critical',
      report: 'daily',
      issue: 'Negative margin with no revenue/orders',
      expected: 0,
      actual: report.metrics.marginDollars,
    });
  }

  // Check comparison calculations
  if (report.comparison) {
    const { current, prior, change } = report.comparison;
    
    // Check for nonsensical comparisons
    if (prior.marginDollars === 0 && current.marginDollars === 0 && change.marginPercent !== 0) {
      discrepancies.push({
        type: 'comparison',
        severity: 'warning',
        report: 'daily',
        issue: 'Comparison shows percentage change when both periods are zero',
        expected: 0,
        actual: change.marginPercent,
      });
    }
  }

  console.log(`   ✅ Revenue: $${report.metrics.totalRevenue.toFixed(2)}`);
  console.log(`   ✅ Orders: ${report.metrics.orderCount}`);
  console.log(`   ✅ Units: ${report.metrics.unitsSold}`);
  console.log(`   ✅ Margin: $${report.metrics.marginDollars.toFixed(2)} (${report.metrics.marginPercent.toFixed(1)}%)`);
  console.log(`   ✅ Top SKUs: ${report.topSkus.length} (ordered by units_sold)`);
}

async function auditWeeklyReport(date: Date, discrepancies: Discrepancy[]) {
  console.log('\n📅 WEEKLY REPORT AUDIT');
  console.log('-'.repeat(80));

  const dateRange = priorWeek();
  const comparisonRange = priorWeekComparison();

  console.log(`   Date Range: ${dateRange.from.toISOString()} to ${dateRange.to.toISOString()}`);

  const report = await getPeriodReport('Weekly', dateRange, comparisonRange, true);
  const directMetrics = await getSalesMetrics(dateRange);

  // Similar checks as daily
  if (Math.abs(report.metrics.totalRevenue - directMetrics.totalRevenue) > 0.01) {
    discrepancies.push({
      type: 'incorrect_calculation',
      severity: 'critical',
      report: 'weekly',
      issue: 'Revenue mismatch',
      expected: directMetrics.totalRevenue,
      actual: report.metrics.totalRevenue,
    });
  }

  // Check top SKUs ordering
  for (let i = 0; i < report.topSkus.length - 1; i++) {
    if (report.topSkus[i].unitsSold < report.topSkus[i + 1].unitsSold) {
      discrepancies.push({
        type: 'ordering',
        severity: 'critical',
        report: 'weekly',
        issue: 'Top SKUs not ordered by units_sold DESC',
        expected: 'Ordered by units_sold DESC',
        actual: 'Not properly ordered',
      });
      break;
    }
  }

  console.log(`   ✅ Revenue: $${report.metrics.totalRevenue.toFixed(2)}`);
  console.log(`   ✅ Orders: ${report.metrics.orderCount}`);
  console.log(`   ✅ Margin: $${report.metrics.marginDollars.toFixed(2)}`);
}

async function auditMonthlyReport(date: Date, discrepancies: Discrepancy[]) {
  console.log('\n📅 MONTHLY REPORT AUDIT');
  console.log('-'.repeat(80));

  const dateRange = priorMonth();
  const comparisonRange = priorMonthComparison();

  console.log(`   Date Range: ${dateRange.from.toISOString()} to ${dateRange.to.toISOString()}`);

  const report = await getPeriodReport('Monthly', dateRange, comparisonRange, true);

  // Check that 12/31 is included if this is January
  if (date.getMonth() === 0) { // January
    const dec31 = new Date(date.getFullYear() - 1, 11, 31);
    const includesDec31 = dateRange.from <= dec31 && dateRange.to >= dec31;
    
    if (!includesDec31) {
      discrepancies.push({
        type: 'date_range',
        severity: 'critical',
        report: 'monthly',
        issue: 'December 31st not included in prior month report',
        expected: 'Should include 12/31',
        actual: 'Missing 12/31',
      });
    }
  }

  console.log(`   ✅ Revenue: $${report.metrics.totalRevenue.toFixed(2)}`);
  console.log(`   ✅ Orders: ${report.metrics.orderCount}`);
}

async function auditYearlyReport(date: Date, discrepancies: Discrepancy[]) {
  console.log('\n📅 YEARLY REPORT AUDIT');
  console.log('-'.repeat(80));

  const dateRange = priorYear();
  const comparisonRange = priorYearComparison();

  console.log(`   Date Range: ${dateRange.from.toISOString()} to ${dateRange.to.toISOString()}`);

  const report = await getPeriodReport('Yearly', dateRange, comparisonRange, true);

  // Check that 12/31 is included
  const dec31 = new Date(dateRange.to.getFullYear(), 11, 31);
  const includesDec31 = dateRange.from <= dec31 && dateRange.to >= dec31;
  
  if (!includesDec31) {
    discrepancies.push({
      type: 'date_range',
      severity: 'critical',
      report: 'yearly',
      issue: 'December 31st not included in prior year report',
      expected: 'Should include 12/31',
      actual: 'Missing 12/31',
    });
  }

  console.log(`   ✅ Revenue: $${report.metrics.totalRevenue.toFixed(2)}`);
  console.log(`   ✅ Orders: ${report.metrics.orderCount}`);
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('audit-todays-emails.ts')) {
  auditTodaysEmails()
    .then(() => {
      console.log('\n✅ Audit completed\n');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Audit failed:', error);
      log.error('Audit failed', error);
      process.exit(1);
    });
}

export { auditTodaysEmails };

