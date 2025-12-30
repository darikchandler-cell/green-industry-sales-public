/**
 * Check Email Report Errors Script
 * 
 * Checks for errors in the Lambda email report system by:
 * 1. Querying sync_log for summary_email failures
 * 2. Showing recent email report runs
 * 3. Providing CloudWatch log checking commands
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

const log = logger.child({ operation: 'check_email_report_errors' });

interface SyncLogRow {
  id: number;
  run_type: string;
  started_at: Date;
  finished_at: Date | null;
  status: string;
  details: any;
}

async function checkEmailReportErrors() {
  log.info('Checking email report errors...');

  console.log('\n' + '='.repeat(80));
  console.log('📧 LAMBDA EMAIL REPORT ERROR CHECK');
  console.log('='.repeat(80) + '\n');

  // 1. Get all summary_email logs (last 30)
  const allEmailLogs = await query<SyncLogRow>(
    `SELECT id, run_type, started_at, finished_at, status, details
     FROM sync_log
     WHERE run_type = 'summary_email'
     ORDER BY started_at DESC
     LIMIT 30`
  );

  // 2. Get failed email logs
  const failedEmailLogs = await query<SyncLogRow>(
    `SELECT id, run_type, started_at, finished_at, status, details
     FROM sync_log
     WHERE run_type = 'summary_email'
       AND status = 'failed'
     ORDER BY started_at DESC
     LIMIT 20`
  );

  // 3. Get success rate stats
  const stats = await query<{
    total: string;
    successful: string;
    failed: string;
    running: string;
    success_rate: string;
  }>(
    `SELECT 
       COUNT(*) as total,
       COUNT(*) FILTER (WHERE status = 'success') as successful,
       COUNT(*) FILTER (WHERE status = 'failed') as failed,
       COUNT(*) FILTER (WHERE status = 'running') as running,
       ROUND(
         COUNT(*) FILTER (WHERE status = 'success')::numeric / 
         NULLIF(COUNT(*) FILTER (WHERE status IN ('success', 'failed')), 0) * 100, 
         2
       ) as success_rate
     FROM sync_log
     WHERE run_type = 'summary_email'
       AND started_at >= NOW() - INTERVAL '30 days'`
  );

  const stat = stats[0] || {
    total: '0',
    successful: '0',
    failed: '0',
    running: '0',
    success_rate: '0',
  };

  // Display stats
  console.log('📊 EMAIL REPORT STATISTICS (Last 30 Days)');
  console.log('-'.repeat(80));
  console.log(`   Total Runs:     ${stat.total}`);
  console.log(`   Successful:     ${stat.successful} ✅`);
  console.log(`   Failed:         ${stat.failed} ${stat.failed !== '0' ? '❌' : ''}`);
  console.log(`   Running:        ${stat.running} ${stat.running !== '0' ? '⏳' : ''}`);
  console.log(`   Success Rate:   ${stat.success_rate}%`);
  console.log('');

  // Display recent logs
  console.log('📋 RECENT EMAIL REPORT RUNS (Last 30)');
  console.log('-'.repeat(80));
  
  if (allEmailLogs.length === 0) {
    console.log('   ⚠️  No email report logs found. Lambda may not have run yet.\n');
  } else {
    allEmailLogs.forEach((logRow, index) => {
      const started = new Date(logRow.started_at);
      const finished = logRow.finished_at ? new Date(logRow.finished_at) : null;
      const isRunning = !finished && logRow.status === 'running';
      
      const duration = finished
        ? `${Math.round((finished.getTime() - started.getTime()) / 1000)}s`
        : isRunning
        ? 'running...'
        : 'N/A';

      const statusIcon = 
        logRow.status === 'success' ? '✅' :
        logRow.status === 'failed' ? '❌' :
        logRow.status === 'running' ? '⏳' :
        '🟡';

      const dateStr = started.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      });

      console.log(
        `   ${statusIcon} [${dateStr}] Status: ${logRow.status.padEnd(10)} Duration: ${duration.padEnd(10)} ID: ${logRow.id}`
      );

      // Show details for failed or recent successful runs
      if (logRow.details) {
        try {
          const details = typeof logRow.details === 'string' 
            ? JSON.parse(logRow.details) 
            : logRow.details;

          if (logRow.status === 'failed' && details.error) {
            console.log(`      ❌ Error: ${details.error}`);
          }

          if (logRow.status === 'success' && details.reports) {
            const reports = Array.isArray(details.reports) 
              ? details.reports.join(', ') 
              : details.reports;
            console.log(`      📧 Reports sent: ${reports}`);
          }

          if (details.date) {
            console.log(`      📅 Date: ${details.date}`);
          }
        } catch (e) {
          // Details not JSON, skip
        }
      }
    });
  }
  console.log('');

  // Display failures
  console.log('❌ FAILED EMAIL REPORTS (Last 20)');
  console.log('-'.repeat(80));
  
  if (failedEmailLogs.length === 0) {
    console.log('   ✅ No failed email reports found!\n');
  } else {
    console.log(`   ⚠️  Found ${failedEmailLogs.length} failed email report(s):\n`);
    
    failedEmailLogs.forEach((logRow) => {
      const started = new Date(logRow.started_at);
      const dateStr = started.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      });

      console.log(`   ❌ Failed: ${dateStr} (ID: ${logRow.id})`);
      
      if (logRow.details) {
        try {
          const details = typeof logRow.details === 'string' 
            ? JSON.parse(logRow.details) 
            : logRow.details;

          if (details.error) {
            console.log(`      Error: ${details.error}`);
          }

          if (details.stack) {
            console.log(`      Stack: ${details.stack.substring(0, 200)}...`);
          }

          // Show any other error details
          Object.keys(details).forEach((key) => {
            if (key !== 'error' && key !== 'stack') {
              console.log(`      ${key}: ${JSON.stringify(details[key])}`);
            }
          });
        } catch (e) {
          console.log(`      Details: ${logRow.details}`);
        }
      }
      console.log('');
    });
  }

  // Show CloudWatch commands
  console.log('🔍 CLOUDWATCH LOG CHECK COMMANDS');
  console.log('-'.repeat(80));
  console.log('');
  console.log('To check CloudWatch logs for errors, run:');
  console.log('');
  console.log('  # View recent logs (last 7 days)');
  console.log('  aws logs tail /aws/lambda/green-industry-sales-summary \\');
  console.log('    --since 7d \\');
  console.log('    --region us-west-2 \\');
  console.log('    --format short');
  console.log('');
  console.log('  # Filter for errors only');
  console.log('  aws logs filter-log-events \\');
  console.log('    --log-group-name /aws/lambda/green-industry-sales-summary \\');
  console.log('    --region us-west-2 \\');
  console.log('    --start-time $(($(date +%s) - 604800))000 \\');
  console.log('    --filter-pattern "ERROR"');
  console.log('');
  console.log('  # Check Lambda error metrics');
  console.log('  aws cloudwatch get-metric-statistics \\');
  console.log('    --namespace AWS/Lambda \\');
  console.log('    --metric-name Errors \\');
  console.log('    --dimensions Name=FunctionName,Value=green-industry-sales-summary \\');
  console.log('    --start-time $(date -u -d "24 hours ago" +%Y-%m-%dT%H:%M:%S) \\');
  console.log('    --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \\');
  console.log('    --period 3600 \\');
  console.log('    --statistics Sum \\');
  console.log('    --region us-west-2');
  console.log('');

  // Summary
  const hasFailures = failedEmailLogs.length > 0;
  const recentFailures = failedEmailLogs.filter(
    (log) => new Date(log.started_at) > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  ).length;

  console.log('📝 SUMMARY');
  console.log('-'.repeat(80));
  if (hasFailures) {
    console.log(`   ⚠️  Found ${failedEmailLogs.length} total failure(s)`);
    if (recentFailures > 0) {
      console.log(`   ⚠️  ${recentFailures} failure(s) in the last 7 days`);
    }
    console.log('   💡 Check the error details above and CloudWatch logs for more information');
  } else {
    console.log('   ✅ No errors found! Email reports are running successfully.');
  }
  console.log('');
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);

    await checkEmailReportErrors();

  } catch (error) {
    log.error('Check email report errors failed', error as Error);
    console.error('\n❌ Error checking email report errors:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

