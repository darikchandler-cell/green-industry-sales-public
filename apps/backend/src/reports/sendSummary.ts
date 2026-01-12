/**
 * Summary Email Lambda Handler
 * 
 * Determines which report to send based on the current date and sends it.
 * 
 * Schedule (8 AM PST / 4 PM UTC):
 * - Daily: Every day at 8 AM PST for previous day
 * - Weekly: Sundays at 8 AM PST for prior week
 * - Monthly: 1st of month at 8 AM PST for prior month
 * - Quarterly: 1st day of quarter at 8 AM PST for prior quarter
 * - Yearly: January 1st at 8 AM PST for prior year
 * 
 * All reports include WoW, MoM, YoY, QoQ comparisons when applicable.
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
import { initDatabase, createSyncLog, updateSyncLog } from '../db.js';
import { sendEmail } from '../email/sendEmail.js';
import { logger } from '../utils/logger.js';
import {
  priorWeek,
  priorMonth,
  priorQuarter,
  priorYear,
  priorWeekComparison,
  priorMonthComparison,
  priorQuarterComparison,
  priorYearComparison,
  yesterday,
  yesterdayComparison,
  isSunday,
  isFirstOfMonth,
  isJanuaryFirst,
  isFirstDayOfQuarter,
  formatDateShort,
} from '../utils/dates.js';
import { getPeriodReport } from './summaryQueries.js';
import { buildSummaryEmail } from './buildSummaryEmail.js';

async function sendWeeklyReport(): Promise<void> {
  const log = logger.child({ reportType: 'weekly' });
  log.info('Generating weekly report');
  
  const dateRange = priorWeek();
  const comparisonRange = priorWeekComparison();
  
  log.info('Weekly report date ranges', {
    from: dateRange.from.toISOString(),
    to: dateRange.to.toISOString(),
    comparisonFrom: comparisonRange.from.toISOString(),
    comparisonTo: comparisonRange.to.toISOString(),
  });
  
  const report = await getPeriodReport(
    'Weekly',
    dateRange,
    comparisonRange,
    true // Include tax report
  );
  
  log.info('Weekly report metrics', {
    revenue: report.metrics.totalRevenue,
    orders: report.metrics.orderCount,
    unitsSold: report.metrics.unitsSold,
    margin: report.metrics.marginDollars,
    marginPercent: report.metrics.marginPercent,
    topSKUsCount: report.topSkus.length,
    topSKUs: report.topSkus.slice(0, 5).map(sku => ({
      sku: sku.normalizedSku,
      unitsSold: sku.unitsSold,
      revenue: sku.revenue,
    })),
    comparison: report.comparison ? {
      revenueChange: report.comparison.change.revenue,
      revenuePercent: report.comparison.change.revenuePercent,
      marginChange: report.comparison.change.margin,
      marginPercent: report.comparison.change.marginPercent,
    } : null,
  });
  
  const { html, text } = await buildSummaryEmail(report);
  
  const config = loadConfig();
  await sendEmail(
    config.summaryEmailTo,
    `Weekly Sales Report - ${formatDateShort(dateRange.from)} to ${formatDateShort(dateRange.to)}`,
    html,
    text,
    config.alertEmailFrom,
    undefined,
    'Revnitic Reports'
  );
  
  log.info('Weekly report sent');
}

async function sendMonthlyReport(): Promise<void> {
  const log = logger.child({ reportType: 'monthly' });
  log.info('Generating monthly report');
  
  const dateRange = priorMonth();
  const comparisonRange = priorMonthComparison();
  
  log.info('Monthly report date ranges', {
    from: dateRange.from.toISOString(),
    to: dateRange.to.toISOString(),
    comparisonFrom: comparisonRange.from.toISOString(),
    comparisonTo: comparisonRange.to.toISOString(),
  });
  
  const report = await getPeriodReport(
    'Monthly',
    dateRange,
    comparisonRange,
    true // Include tax report
  );
  
  log.info('Monthly report metrics', {
    revenue: report.metrics.totalRevenue,
    orders: report.metrics.orderCount,
    unitsSold: report.metrics.unitsSold,
    margin: report.metrics.marginDollars,
    marginPercent: report.metrics.marginPercent,
    topSKUsCount: report.topSkus.length,
    comparison: report.comparison ? {
      revenueChange: report.comparison.change.revenue,
      revenuePercent: report.comparison.change.revenuePercent,
      marginChange: report.comparison.change.margin,
      marginPercent: report.comparison.change.marginPercent,
    } : null,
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

async function sendQuarterlyReport(): Promise<void> {
  const log = logger.child({ reportType: 'quarterly' });
  log.info('Generating quarterly report');
  
  const dateRange = priorQuarter();
  const comparisonRange = priorQuarterComparison();
  
  const report = await getPeriodReport(
    'Quarterly',
    dateRange,
    comparisonRange,
    true // Include tax report
  );
  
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

async function sendYearlyReport(): Promise<void> {
  const log = logger.child({ reportType: 'yearly' });
  log.info('Generating yearly report');
  
  const dateRange = priorYear();
  const comparisonRange = priorYearComparison();
  
  log.info('Yearly report date ranges', {
    from: dateRange.from.toISOString(),
    to: dateRange.to.toISOString(),
    comparisonFrom: comparisonRange.from.toISOString(),
    comparisonTo: comparisonRange.to.toISOString(),
  });
  
  const report = await getPeriodReport(
    'Yearly',
    dateRange,
    comparisonRange,
    true // Include tax report
  );
  
  log.info('Yearly report metrics', {
    revenue: report.metrics.totalRevenue,
    orders: report.metrics.orderCount,
    unitsSold: report.metrics.unitsSold,
    margin: report.metrics.marginDollars,
    marginPercent: report.metrics.marginPercent,
    comparison: report.comparison ? {
      revenueChange: report.comparison.change.revenue,
      revenuePercent: report.comparison.change.revenuePercent,
      marginChange: report.comparison.change.margin,
      marginPercent: report.comparison.change.marginPercent,
    } : null,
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

async function sendDailyReport(): Promise<void> {
  const log = logger.child({ reportType: 'daily' });
  log.info('Generating daily report');
  
  const dateRange = yesterday();
  const comparisonRange = yesterdayComparison();
  
  log.info('Daily report date ranges', {
    from: dateRange.from.toISOString(),
    to: dateRange.to.toISOString(),
    comparisonFrom: comparisonRange.from.toISOString(),
    comparisonTo: comparisonRange.to.toISOString(),
  });
  
  const report = await getPeriodReport(
    'Daily',
    dateRange,
    comparisonRange,
    false // Don't include tax report for daily (too granular)
  );
  
  log.info('Daily report metrics', {
    revenue: report.metrics.totalRevenue,
    orders: report.metrics.orderCount,
    unitsSold: report.metrics.unitsSold,
    margin: report.metrics.marginDollars,
    marginPercent: report.metrics.marginPercent,
    topSKUsCount: report.topSkus.length,
    topSKUs: report.topSkus.slice(0, 5).map(sku => ({
      sku: sku.normalizedSku,
      unitsSold: sku.unitsSold,
      revenue: sku.revenue,
    })),
    comparison: report.comparison ? {
      revenueChange: report.comparison.change.revenue,
      revenuePercent: report.comparison.change.revenuePercent,
      marginChange: report.comparison.change.margin,
      marginPercent: report.comparison.change.marginPercent,
    } : null,
    edgeCases: {
      negativeMarginWithNoRevenue: report.metrics.marginDollars < 0 && report.metrics.totalRevenue === 0,
      zeroRevenue: report.metrics.totalRevenue === 0,
      zeroOrders: report.metrics.orderCount === 0,
    },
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

async function handler(): Promise<{ statusCode: number; body: string }> {
  const log = logger.child({ runType: 'summary_email' });
  let syncLogId: number | null = null;
  
  try {
    log.info('Starting summary email generation');
    
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    syncLogId = await createSyncLog('summary_email');
    
    const now = new Date();
    const reportResults: { name: string; status: 'sent' | 'failed'; error?: string }[] = [];

    const sendWithResilience = async (name: string, fn: () => Promise<void>) => {
      try {
        await fn();
        reportResults.push({ name, status: 'sent' });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        reportResults.push({ name, status: 'failed', error: message });
        log.error(`${name} report failed`, error as Error);
      }
    };
    
    log.info('Determining which reports to send', {
      currentDate: now.toISOString(),
      isSunday: isSunday(now),
      isFirstOfMonth: isFirstOfMonth(now),
      isFirstDayOfQuarter: isFirstDayOfQuarter(now),
      isJanuaryFirst: isJanuaryFirst(now),
    });
    
    // Determine which reports to send based on current date
    // All reports are sent at 8 AM PST (4 PM UTC), so we check the day
    
    // Daily report is sent every day
    await sendWithResilience('daily', sendDailyReport);
    
    // Weekly report on Sundays
    if (isSunday(now)) {
      await sendWithResilience('weekly', sendWeeklyReport);
    }
    
    // Monthly report on 1st of month
    if (isFirstOfMonth(now)) {
      await sendWithResilience('monthly', sendMonthlyReport);
      
      // Check if it's also the start of a quarter
      if (isFirstDayOfQuarter(now)) {
        await sendWithResilience('quarterly', sendQuarterlyReport);
      }
      
      // Check if it's January 1st
      if (isJanuaryFirst(now)) {
        await sendWithResilience('yearly', sendYearlyReport);
      }
    }

    const sentReports = reportResults.filter(r => r.status === 'sent').map(r => r.name);
    const failedReports = reportResults.filter(r => r.status === 'failed');
    const hasFailures = failedReports.length > 0;
    const hasSuccess = sentReports.length > 0;
    const syncStatus = hasFailures ? (hasSuccess ? 'partial' : 'failed') : 'success';
    
    await updateSyncLog(syncLogId, syncStatus, {
      reports: reportResults,
      date: now.toISOString(),
    });
    
    log.info('Summary emails processed', { reportResults, syncStatus });
    
    return {
      statusCode: hasFailures ? (hasSuccess ? 207 : 500) : 200,
      body: JSON.stringify({
        success: syncStatus === 'success',
        partial: syncStatus === 'partial',
        reports: reportResults,
      }),
    };
  } catch (error) {
    log.error('Summary email failed', error as Error);
    
    if (syncLogId) {
      await updateSyncLog(syncLogId, 'failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    
    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }),
    };
  }
}

// Export for Lambda
export { handler };

// For local testing
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('sendSummary.ts')) {
  handler()
    .then(result => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.statusCode === 200 ? 0 : 1);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

