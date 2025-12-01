/**
 * Force Send All Reports
 * 
 * Sends all available reports (weekly, monthly, quarterly, yearly)
 * regardless of the current date. Useful for testing or manual triggers.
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
import { initDatabase } from '../db.js';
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
  formatDateShort,
} from '../utils/dates.js';
import { getPeriodReport } from './summaryQueries.js';
import { buildSummaryEmail } from './buildSummaryEmail.js';

async function sendWeeklyReport(): Promise<void> {
  const log = logger.child({ reportType: 'weekly' });
  log.info('Generating weekly report');
  
  const dateRange = priorWeek();
  const comparisonRange = priorWeekComparison();
  
  const report = await getPeriodReport(
    'Weekly',
    dateRange,
    comparisonRange,
    true // Include tax report
  );
  
  const { html, text } = await buildSummaryEmail(report);
  
  const config = loadConfig();
  await sendEmail(
    config.summaryEmailTo,
    `Weekly Sales Report - ${formatDateShort(dateRange.from)} to ${formatDateShort(dateRange.to)}`,
    html,
    text,
    config.alertEmailFrom
  );
  
  log.info('Weekly report sent');
}

async function sendMonthlyReport(): Promise<void> {
  const log = logger.child({ reportType: 'monthly' });
  log.info('Generating monthly report');
  
  const dateRange = priorMonth();
  const comparisonRange = priorMonthComparison();
  
  const report = await getPeriodReport(
    'Monthly',
    dateRange,
    comparisonRange,
    true // Include tax report
  );
  
  const { html, text } = await buildSummaryEmail(report);
  
  const config = loadConfig();
  await sendEmail(
    config.summaryEmailTo,
    `Monthly Sales Report - ${formatDateShort(dateRange.from)} to ${formatDateShort(dateRange.to)}`,
    html,
    text,
    config.alertEmailFrom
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
    config.alertEmailFrom
  );
  
  log.info('Quarterly report sent');
}

async function sendYearlyReport(): Promise<void> {
  const log = logger.child({ reportType: 'yearly' });
  log.info('Generating yearly report');
  
  const dateRange = priorYear();
  const comparisonRange = priorYearComparison();
  
  const report = await getPeriodReport(
    'Yearly',
    dateRange,
    comparisonRange,
    true // Include tax report
  );
  
  const { html, text } = await buildSummaryEmail(report);
  
  const config = loadConfig();
  await sendEmail(
    config.summaryEmailTo,
    `Yearly Sales Report - ${formatDateShort(dateRange.from)} to ${formatDateShort(dateRange.to)}`,
    html,
    text,
    config.alertEmailFrom
  );
  
  log.info('Yearly report sent');
}

async function main() {
  const log = logger.child({ runType: 'send_all_reports' });
  
  try {
    log.info('Starting to send all reports');
    
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    const reports: string[] = [];
    
    // Send all reports regardless of date
    try {
      await sendWeeklyReport();
      reports.push('weekly');
    } catch (error) {
      log.error('Failed to send weekly report', error as Error);
    }
    
    try {
      await sendMonthlyReport();
      reports.push('monthly');
    } catch (error) {
      log.error('Failed to send monthly report', error as Error);
    }
    
    try {
      await sendQuarterlyReport();
      reports.push('quarterly');
    } catch (error) {
      log.error('Failed to send quarterly report', error as Error);
    }
    
    try {
      await sendYearlyReport();
      reports.push('yearly');
    } catch (error) {
      log.error('Failed to send yearly report', error as Error);
    }
    
    log.info('All reports sent', { reports });
    console.log(JSON.stringify({ success: true, reports }, null, 2));
    process.exit(0);
  } catch (error) {
    log.error('Failed to send reports', error as Error);
    console.error('Fatal error:', error);
    process.exit(1);
  }
}

main();

