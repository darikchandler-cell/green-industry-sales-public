/**
 * Send Historical Weekly Reports Lambda Handler
 * 
 * Sends weekly reports for the last N weeks (default: 3)
 * Can be invoked via Lambda or run locally
 * 
 * Payload: { weeks?: number } (default: 3)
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
import { priorWeek, priorWeekComparison, formatDateShort } from '../utils/dates.js';
import { getPeriodReport } from './summaryQueries.js';
import { buildSummaryEmail } from './buildSummaryEmail.js';

/**
 * Get date range for a specific week (n weeks ago)
 * 0 = last week, 1 = 2 weeks ago, 2 = 3 weeks ago
 */
function getWeekDateRange(weeksAgo: number): { from: Date; to: Date; comparison: { from: Date; to: Date } } {
  const today = new Date();
  // Go back the specified number of weeks
  const targetDate = new Date(today);
  targetDate.setDate(today.getDate() - (weeksAgo * 7));
  
  // Get the prior week for that date
  const weekRange = priorWeek(targetDate);
  const comparisonRange = priorWeekComparison(targetDate);
  
  return {
    from: weekRange.from,
    to: weekRange.to,
    comparison: {
      from: comparisonRange.from,
      to: comparisonRange.to,
    },
  };
}

async function sendWeeklyReportForDateRange(
  dateRange: { from: Date; to: Date },
  comparisonRange: { from: Date; to: Date }
): Promise<void> {
  const log = logger.child({ reportType: 'weekly', dateRange });
  log.info('Generating weekly report for date range');
  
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
  
  log.info('Weekly report sent', {
    from: dateRange.from.toISOString(),
    to: dateRange.to.toISOString(),
  });
}

async function handler(event: { weeks?: number } = {}): Promise<{ statusCode: number; body: string }> {
  const log = logger.child({ runType: 'historical_weeks' });
  let syncLogId: number | null = null;
  
  try {
    log.info('Starting historical weekly reports', { weeks: event.weeks || 3 });
    
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    syncLogId = await createSyncLog('summary_email'); // Use summary_email type for historical weeks
    
    const numberOfWeeks = event.weeks || 3;
    const sentReports: string[] = [];
    const errors: string[] = [];
    
    for (let i = 0; i < numberOfWeeks; i++) {
      const weekLabel = i === 0 ? 'Last week' : i === 1 ? '2 weeks ago' : `${i + 1} weeks ago`;
      log.info(`Processing ${weekLabel}`, { weeksAgo: i });
      
      try {
        const dateRange = getWeekDateRange(i);
        await sendWeeklyReportForDateRange(dateRange, dateRange.comparison);
        sentReports.push(`${weekLabel}: ${formatDateShort(dateRange.from)} to ${formatDateShort(dateRange.to)}`);
      } catch (error) {
        const errorMsg = `Failed to send ${weekLabel}: ${error instanceof Error ? error.message : String(error)}`;
        errors.push(errorMsg);
        log.error(`Failed to send ${weekLabel}`, error as Error);
      }
    }
    
    await updateSyncLog(syncLogId, errors.length === 0 ? 'success' : (errors.length < numberOfWeeks ? 'partial' : 'failed'), {
      sentReports,
      errors,
      totalWeeks: numberOfWeeks,
      successful: sentReports.length,
      failed: errors.length,
    });
    
    return {
      statusCode: errors.length === 0 ? 200 : 207, // 207 = Multi-Status (some succeeded)
      body: JSON.stringify({
        success: errors.length === 0,
        sentReports,
        errors: errors.length > 0 ? errors : undefined,
        totalWeeks: numberOfWeeks,
        successful: sentReports.length,
        failed: errors.length,
      }),
    };
  } catch (error) {
    log.error('Fatal error sending historical weeks', error as Error);
    
    if (syncLogId) {
      await updateSyncLog(syncLogId, 'failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    
    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      }),
    };
  }
}

// Export for Lambda
export { handler };

// For local testing
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('sendHistoricalWeeks.ts')) {
  const weeks = process.argv[2] ? parseInt(process.argv[2], 10) : 3;
  handler({ weeks })
    .then(result => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.statusCode === 200 ? 0 : 1);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

