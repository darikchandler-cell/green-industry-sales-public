/**
 * Send Last 3 Weeks of Emails
 * 
 * Sends weekly report emails for the last 3 completed weeks.
 * Useful for catching up on missed emails or testing.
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
import { priorWeek, priorWeekComparison, formatDateShort } from '../utils/dates.js';
import { getPeriodReport } from '../reports/summaryQueries.js';
import { buildSummaryEmail } from '../reports/buildSummaryEmail.js';

const log = logger.child({ action: 'sendLastWeeksEmails' });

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

async function main(): Promise<void> {
  const log = logger.child({ action: 'sendLastWeeksEmails' });
  
  try {
    log.info('Starting to send last 3 weeks of emails');
    
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    const weeks = [
      { label: 'Last week (1 week ago)', weeksAgo: 0 },
      { label: '2 weeks ago', weeksAgo: 1 },
      { label: '3 weeks ago', weeksAgo: 2 },
    ];
    
    console.log('\n📧 Sending Last 3 Weeks of Weekly Reports\n');
    console.log('='.repeat(60));
    
    for (const week of weeks) {
      console.log(`\n📅 ${week.label}:`);
      
      const dateRange = getWeekDateRange(week.weeksAgo);
      console.log(`   From: ${dateRange.from.toISOString()} (${formatDateShort(dateRange.from)})`);
      console.log(`   To: ${dateRange.to.toISOString()} (${formatDateShort(dateRange.to)})`);
      console.log(`   Comparison: ${dateRange.comparison.from.toISOString()} to ${dateRange.comparison.to.toISOString()}`);
      
      try {
        await sendWeeklyReportForDateRange(dateRange, dateRange.comparison);
        console.log(`   ✅ Email sent successfully`);
      } catch (error) {
        console.error(`   ❌ Failed to send email:`, error);
        log.error('Failed to send weekly report', error as Error, {
          weeksAgo: week.weeksAgo,
          dateRange,
        });
        // Continue with next week even if one fails
      }
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('\n✅ Completed sending last 3 weeks of emails');
    console.log(`\n📬 Emails sent to: ${config.summaryEmailTo.join(', ')}`);
    
  } catch (error) {
    console.error('Fatal error:', error);
    log.error('Fatal error sending last weeks emails', error as Error);
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});








