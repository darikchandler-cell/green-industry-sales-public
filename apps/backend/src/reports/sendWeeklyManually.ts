/**
 * Manually Send Weekly Report
 * 
 * Forces sending of the weekly report regardless of day of week.
 * Use this to send missed weekly emails.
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
  priorWeekComparison,
  formatDateShort,
} from '../utils/dates.js';
import { getPeriodReport } from './summaryQueries.js';
import { buildSummaryEmail } from './buildSummaryEmail.js';

async function handler(): Promise<{ statusCode: number; body: string }> {
  const log = logger.child({ runType: 'manual_weekly_email' });
  let syncLogId: number | null = null;
  
  try {
    log.info('Manually sending weekly report');
    
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    syncLogId = await createSyncLog('summary_email');
    
    // Get prior week date range
    const dateRange = priorWeek();
    const comparisonRange = priorWeekComparison();
    
    log.info('Generating weekly report', {
      from: dateRange.from.toISOString(),
      to: dateRange.to.toISOString(),
    });
    
    const report = await getPeriodReport(
      'Weekly',
      dateRange,
      comparisonRange,
      true // Include tax report
    );
    
    const { html, text } = await buildSummaryEmail(report);
    
    await sendEmail(
      config.summaryEmailTo,
      `Weekly Sales Report - ${formatDateShort(dateRange.from)} to ${formatDateShort(dateRange.to)}`,
      html,
      text,
      config.alertEmailFrom,
      undefined,
      'Revnitic Reports'
    );
    
    await updateSyncLog(syncLogId, 'success', {
      reportType: 'weekly',
      dateRange: {
        from: dateRange.from.toISOString(),
        to: dateRange.to.toISOString(),
      },
    });
    
    log.info('Weekly report sent manually');
    
    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        message: 'Weekly report sent successfully',
        dateRange: {
          from: dateRange.from.toISOString(),
          to: dateRange.to.toISOString(),
        },
      }),
    };
  } catch (error) {
    log.error('Failed to send weekly report manually', error as Error);
    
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
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('sendWeeklyManually.ts')) {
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

