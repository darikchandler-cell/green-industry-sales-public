/**
 * Send All Emails for January 1, 2026
 * 
 * Resends all emails that were sent on 1/1/2026:
 * - Daily report (for 12/31/2025)
 * - Monthly report (for December 2025)
 * - Quarterly report (for Q4 2025)
 * - Yearly report (for 2025)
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

import { loadConfig } from '../config.js';
import { initDatabase, createSyncLog, updateSyncLog } from '../db.js';
import { sendEmail } from '../email/sendEmail.js';
import { logger } from '../utils/logger.js';
import {
  yesterday,
  yesterdayComparison,
  priorWeek,
  priorWeekComparison,
  priorMonth,
  priorMonthComparison,
  priorQuarter,
  priorQuarterComparison,
  priorYear,
  priorYearComparison,
  formatDateShort,
} from '../utils/dates.js';
import { getPeriodReport } from '../reports/summaryQueries.js';
import { buildSummaryEmail } from '../reports/buildSummaryEmail.js';

const log = logger.child({ runType: 'send_jan_1_2026_emails' });

/**
 * Simulate date functions for January 1, 2026 at 8 AM PST (4 PM UTC)
 * This ensures we get the exact same date ranges as on 1/1/2026
 */
function getJan1DateRanges() {
  // January 1, 2026 at 8 AM PST = 4 PM UTC
  const jan1_2026_8am_pst = new Date('2026-01-01T16:00:00.000Z');
  
  // For date calculations, we need to simulate what the functions would return
  // when called on 1/1/2026
  
  // Daily: Yesterday = 12/31/2025
  const dailyFrom = new Date('2025-12-31T08:00:00.000Z'); // 12/31 8 AM PST
  const dailyTo = new Date('2026-01-01T07:59:59.999Z');   // 1/1 7:59:59 AM PST
  
  // Monthly: December 2025
  const monthlyFrom = new Date('2025-12-01T08:00:00.000Z'); // Dec 1 8 AM PST
  const monthlyTo = new Date('2026-01-01T07:59:59.999Z');   // Jan 1 7:59:59 AM PST
  
  // Quarterly: Q4 2025 (Oct 1 - Dec 31)
  const quarterlyFrom = new Date('2025-10-01T08:00:00.000Z'); // Oct 1 8 AM PST
  const quarterlyTo = new Date('2026-01-01T07:59:59.999Z');  // Jan 1 7:59:59 AM PST
  
  // Yearly: 2025
  const yearlyFrom = new Date('2025-01-01T08:00:00.000Z'); // Jan 1 2025 8 AM PST
  const yearlyTo = new Date('2026-01-01T07:59:59.999Z');   // Jan 1 2026 7:59:59 AM PST
  
  // Comparison ranges
  const dailyComparisonFrom = new Date('2025-12-30T08:00:00.000Z');
  const dailyComparisonTo = new Date('2025-12-31T07:59:59.999Z');
  
  const monthlyComparisonFrom = new Date('2025-11-01T08:00:00.000Z');
  const monthlyComparisonTo = new Date('2025-12-01T07:59:59.999Z');
  
  const quarterlyComparisonFrom = new Date('2025-07-01T08:00:00.000Z');
  const quarterlyComparisonTo = new Date('2025-10-01T07:59:59.999Z');
  
  const yearlyComparisonFrom = new Date('2024-01-01T08:00:00.000Z');
  const yearlyComparisonTo = new Date('2025-01-01T07:59:59.999Z');
  
  return {
    daily: {
      from: dailyFrom,
      to: dailyTo,
      comparison: {
        from: dailyComparisonFrom,
        to: dailyComparisonTo,
      },
    },
    monthly: {
      from: monthlyFrom,
      to: monthlyTo,
      comparison: {
        from: monthlyComparisonFrom,
        to: monthlyComparisonTo,
      },
    },
    quarterly: {
      from: quarterlyFrom,
      to: quarterlyTo,
      comparison: {
        from: quarterlyComparisonFrom,
        to: quarterlyComparisonTo,
      },
    },
    yearly: {
      from: yearlyFrom,
      to: yearlyTo,
      comparison: {
        from: yearlyComparisonFrom,
        to: yearlyComparisonTo,
      },
    },
  };
}

async function sendDailyReport() {
  const log = logger.child({ reportType: 'daily' });
  log.info('Generating daily report for 12/31/2025');
  
  const ranges = getJan1DateRanges();
  const dateRange = ranges.daily;
  
  log.info('Daily report date ranges', {
    from: dateRange.from.toISOString(),
    to: dateRange.to.toISOString(),
    comparisonFrom: dateRange.comparison.from.toISOString(),
    comparisonTo: dateRange.comparison.to.toISOString(),
  });
  
  const report = await getPeriodReport(
    'Daily',
    dateRange,
    dateRange.comparison,
    false // Don't include tax report for daily
  );
  
  log.info('Daily report metrics', {
    revenue: report.metrics.totalRevenue,
    orders: report.metrics.orderCount,
    unitsSold: report.metrics.unitsSold,
    margin: report.metrics.marginDollars,
  });
  
  const { html, text } = await buildSummaryEmail(report);
  
  const config = loadConfig();
  await sendEmail(
    config.summaryEmailTo,
    `Daily Sales Report - ${formatDateShort(dateRange.from)}`,
    html,
    text,
    config.alertEmailFrom,
    undefined,
    'Revnitic Reports'
  );
  
  log.info('Daily report sent');
}

async function sendMonthlyReport() {
  const log = logger.child({ reportType: 'monthly' });
  log.info('Generating monthly report for December 2025');
  
  const ranges = getJan1DateRanges();
  const dateRange = ranges.monthly;
  
  log.info('Monthly report date ranges', {
    from: dateRange.from.toISOString(),
    to: dateRange.to.toISOString(),
    comparisonFrom: dateRange.comparison.from.toISOString(),
    comparisonTo: dateRange.comparison.to.toISOString(),
  });
  
  const report = await getPeriodReport(
    'Monthly',
    dateRange,
    dateRange.comparison,
    true // Include tax report
  );
  
  log.info('Monthly report metrics', {
    revenue: report.metrics.totalRevenue,
    orders: report.metrics.orderCount,
    unitsSold: report.metrics.unitsSold,
    margin: report.metrics.marginDollars,
  });
  
  const { html, text } = await buildSummaryEmail(report);
  
  const config = loadConfig();
  await sendEmail(
    config.summaryEmailTo,
    `Monthly Sales Report - ${formatDateShort(dateRange.from)} to ${formatDateShort(dateRange.to)}`,
    html,
    text,
    config.alertEmailFrom,
    undefined,
    'Revnitic Reports'
  );
  
  log.info('Monthly report sent');
}

async function sendQuarterlyReport() {
  const log = logger.child({ reportType: 'quarterly' });
  log.info('Generating quarterly report for Q4 2025');
  
  const ranges = getJan1DateRanges();
  const dateRange = ranges.quarterly;
  
  log.info('Quarterly report date ranges', {
    from: dateRange.from.toISOString(),
    to: dateRange.to.toISOString(),
    comparisonFrom: dateRange.comparison.from.toISOString(),
    comparisonTo: dateRange.comparison.to.toISOString(),
  });
  
  const report = await getPeriodReport(
    'Quarterly',
    dateRange,
    dateRange.comparison,
    true // Include tax report
  );
  
  log.info('Quarterly report metrics', {
    revenue: report.metrics.totalRevenue,
    orders: report.metrics.orderCount,
    unitsSold: report.metrics.unitsSold,
    margin: report.metrics.marginDollars,
  });
  
  const { html, text } = await buildSummaryEmail(report);
  
  const config = loadConfig();
  await sendEmail(
    config.summaryEmailTo,
    `Quarterly Sales Report - ${formatDateShort(dateRange.from)} to ${formatDateShort(dateRange.to)}`,
    html,
    text,
    config.alertEmailFrom,
    undefined,
    'Revnitic Reports'
  );
  
  log.info('Quarterly report sent');
}

async function sendYearlyReport() {
  const log = logger.child({ reportType: 'yearly' });
  log.info('Generating yearly report for 2025');
  
  const ranges = getJan1DateRanges();
  const dateRange = ranges.yearly;
  
  log.info('Yearly report date ranges', {
    from: dateRange.from.toISOString(),
    to: dateRange.to.toISOString(),
    comparisonFrom: dateRange.comparison.from.toISOString(),
    comparisonTo: dateRange.comparison.to.toISOString(),
  });
  
  const report = await getPeriodReport(
    'Yearly',
    dateRange,
    dateRange.comparison,
    true // Include tax report
  );
  
  log.info('Yearly report metrics', {
    revenue: report.metrics.totalRevenue,
    orders: report.metrics.orderCount,
    unitsSold: report.metrics.unitsSold,
    margin: report.metrics.marginDollars,
  });
  
  const { html, text } = await buildSummaryEmail(report);
  
  const config = loadConfig();
  await sendEmail(
    config.summaryEmailTo,
    `Yearly Sales Report - ${formatDateShort(dateRange.from)} to ${formatDateShort(dateRange.to)}`,
    html,
    text,
    config.alertEmailFrom,
    undefined,
    'Revnitic Reports'
  );
  
  log.info('Yearly report sent');
}

async function main() {
  let syncLogId: number | null = null;
  
  try {
    log.info('Starting to send all emails for January 1, 2026');
    
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    syncLogId = await createSyncLog('summary_email');
    
    const reports: string[] = [];
    
    console.log('\n' + '='.repeat(80));
    console.log('📧 SENDING ALL EMAILS FOR JANUARY 1, 2026');
    console.log('='.repeat(80) + '\n');
    
    // Send Daily Report (12/31/2025)
    console.log('📅 Sending Daily Report (12/31/2025)...');
    try {
      await sendDailyReport();
      reports.push('daily');
      console.log('✅ Daily report sent\n');
    } catch (error) {
      console.error('❌ Failed to send daily report:', error);
      log.error('Failed to send daily report', error as Error);
    }
    
    // Send Monthly Report (December 2025)
    console.log('📅 Sending Monthly Report (December 2025)...');
    try {
      await sendMonthlyReport();
      reports.push('monthly');
      console.log('✅ Monthly report sent\n');
    } catch (error) {
      console.error('❌ Failed to send monthly report:', error);
      log.error('Failed to send monthly report', error as Error);
    }
    
    // Send Quarterly Report (Q4 2025)
    console.log('📅 Sending Quarterly Report (Q4 2025)...');
    try {
      await sendQuarterlyReport();
      reports.push('quarterly');
      console.log('✅ Quarterly report sent\n');
    } catch (error) {
      console.error('❌ Failed to send quarterly report:', error);
      log.error('Failed to send quarterly report', error as Error);
    }
    
    // Send Yearly Report (2025)
    console.log('📅 Sending Yearly Report (2025)...');
    try {
      await sendYearlyReport();
      reports.push('yearly');
      console.log('✅ Yearly report sent\n');
    } catch (error) {
      console.error('❌ Failed to send yearly report:', error);
      log.error('Failed to send yearly report', error as Error);
    }
    
    await updateSyncLog(syncLogId, 'success', {
      reports,
      date: '2026-01-01',
      manualTrigger: true,
    });
    
    console.log('='.repeat(80));
    console.log(`✅ All emails sent successfully! Reports: ${reports.join(', ')}`);
    console.log('='.repeat(80) + '\n');
    
    log.info('All emails sent for January 1, 2026', { reports });
    
    process.exit(0);
  } catch (error) {
    log.error('Failed to send emails for January 1, 2026', error as Error);
    
    if (syncLogId) {
      await updateSyncLog(syncLogId, 'failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    
    console.error('\n❌ Fatal error:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('send-jan-1-2026-emails.ts')) {
  main();
}

export { main };

