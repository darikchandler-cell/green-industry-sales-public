/**
 * Monitor CloudWatch and Amazon Sync Errors
 * 
 * Continuously monitors CloudWatch logs and Amazon-specific sync errors
 */

import { config } from 'dotenv';
config({ path: '.env' });

import { loadConfig } from '../config.js';
import { initDatabase, query } from '../db.js';
import { sendWarningAlert, sendCriticalAlert } from '../monitoring/alerts.js';
import { logger } from '../utils/logger.js';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const log = logger.child({ operation: 'monitor_cloudwatch_amazon' });

async function checkCloudWatchLogs(): Promise<{ errorCount: number; recentErrors: string[] }> {
  try {
    // Check CloudWatch logs for errors in last hour
    const { stdout, stderr } = await execAsync(
      `aws logs tail /aws/lambda/green-industry-sales-sync --region us-west-2 --since 1h --format short 2>&1 | grep -E "(ERROR|error|Error|FAILED|Failed|exception|Exception|403|401|500)" | tail -20 || true`
    );
    
    const errorLines = stdout.split('\n').filter(line => line.trim().length > 0);
    
    return {
      errorCount: errorLines.length,
      recentErrors: errorLines.slice(0, 10), // Last 10 errors
    };
  } catch (error) {
    log.warn('Failed to check CloudWatch logs', error as Error);
    return { errorCount: 0, recentErrors: [] };
  }
}

async function checkAmazonErrors(): Promise<{
  recentErrors: number;
  awsSellerStatus: {
    lastSynced: Date | null;
    hoursAgo: number | null;
    hasRecentErrors: boolean;
  } | null;
}> {
  try {
    const appConfig = loadConfig();
    initDatabase(appConfig.databaseUrl);
    
    // Check for Amazon-specific errors in last 24 hours
    const amazonErrors = await query<{
      id: number;
      started_at: Date;
      status: string;
      details: any;
    }>(
      `SELECT 
        id,
        started_at,
        status,
        details
       FROM sync_log
       WHERE run_type = 'nightly_sync'
         AND status IN ('partial', 'failed')
         AND details::text LIKE '%amazon%'
         AND started_at > NOW() - INTERVAL '24 hours'
       ORDER BY started_at DESC
       LIMIT 5`
    );
    
    // Check aws-seller status
    const awsSellerStatus = await query<{
      id: number;
      last_synced_at: Date | null;
      hours_ago: number | null;
    }>(
      `SELECT 
        s.id,
        sc.last_synced_at,
        ROUND(EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at))/3600, 1) as hours_ago
       FROM stores s
       LEFT JOIN sync_checkpoint sc ON sc.store_id = s.id
       WHERE s.platform = 'amazon' AND s.code = 'aws-seller'
       LIMIT 1`
    );
    
    // Check if aws-seller has recent errors
    let hasRecentErrors = false;
    if (amazonErrors.length > 0) {
      for (const errorLog of amazonErrors) {
        try {
          const details = typeof errorLog.details === 'string' 
            ? JSON.parse(errorLog.details) 
            : errorLog.details;
          if (details.summaries) {
            const amazon = details.summaries.find((s: any) => 
              s.platform === 'amazon' && s.storeCode === 'aws-seller'
            );
            if (amazon && amazon.errors && amazon.errors.length > 0) {
              hasRecentErrors = true;
              break;
            }
          }
        } catch {
          // Ignore parse errors
        }
      }
    }
    
    return {
      recentErrors: amazonErrors.length,
      awsSellerStatus: awsSellerStatus.length > 0 ? {
        lastSynced: awsSellerStatus[0].last_synced_at,
        hoursAgo: awsSellerStatus[0].hours_ago ? Math.round(awsSellerStatus[0].hours_ago) : null,
        hasRecentErrors,
      } : null,
    };
  } catch (error) {
    log.error('Failed to check Amazon errors', error as Error);
    return { recentErrors: 0, awsSellerStatus: null };
  }
}

async function monitorCloudWatchAmazon() {
  log.info('Checking CloudWatch and Amazon errors...');
  
  try {
    // Check CloudWatch logs
    const cloudWatch = await checkCloudWatchLogs();
    
    if (cloudWatch.errorCount > 0) {
      log.warn('CloudWatch errors detected', { errorCount: cloudWatch.errorCount });
      
      // Check if errors are critical (403, 401, 500)
      const criticalErrors = cloudWatch.recentErrors.filter(e => 
        e.includes('403') || e.includes('401') || e.includes('500') || e.includes('Unauthorized')
      );
      
      if (criticalErrors.length > 0) {
        await sendCriticalAlert(
          'CloudWatch Critical Errors Detected',
          `${criticalErrors.length} critical error(s) found in CloudWatch logs in the last hour.`,
          [
            { label: 'Total Errors', value: cloudWatch.errorCount },
            { label: 'Critical Errors', value: criticalErrors.length },
            { label: 'Sample Errors', value: criticalErrors.slice(0, 3).join('; ') },
          ]
        );
      } else {
        await sendWarningAlert(
          'CloudWatch Errors Detected',
          `${cloudWatch.errorCount} error(s) found in CloudWatch logs in the last hour.`,
          [
            { label: 'Error Count', value: cloudWatch.errorCount },
            { label: 'Sample Errors', value: cloudWatch.recentErrors.slice(0, 3).join('; ') },
          ]
        );
      }
    }
    
    // Check Amazon-specific errors
    const amazon = await checkAmazonErrors();
    
    if (amazon.recentErrors > 0) {
      log.warn('Amazon sync errors detected', { recentErrors: amazon.recentErrors });
      
      await sendWarningAlert(
        'Amazon Sync Errors Detected',
        `${amazon.recentErrors} Amazon sync error(s) in the last 24 hours.`,
        [
          { label: 'Recent Errors', value: amazon.recentErrors },
        ]
      );
    }
    
    // Check aws-seller status
    if (amazon.awsSellerStatus) {
      const { lastSynced, hoursAgo, hasRecentErrors } = amazon.awsSellerStatus;
      
      if (!lastSynced || (hoursAgo && hoursAgo > 24)) {
        await sendCriticalAlert(
          'Amazon aws-seller Not Syncing',
          `Amazon aws-seller store has not synced in ${hoursAgo || 'unknown'} hours.`,
          [
            { label: 'Last Synced', value: lastSynced ? new Date(lastSynced).toISOString() : 'Never' },
            { label: 'Hours Ago', value: hoursAgo?.toString() || 'N/A' },
            { label: 'Has Recent Errors', value: hasRecentErrors ? 'Yes' : 'No' },
          ]
        );
      } else if (hasRecentErrors) {
        await sendWarningAlert(
          'Amazon aws-seller Has Recent Errors',
          'Amazon aws-seller store has recent sync errors (likely 403 authentication issues).',
          [
            { label: 'Last Synced', value: new Date(lastSynced).toISOString() },
            { label: 'Hours Ago', value: hoursAgo?.toString() || 'N/A' },
          ]
        );
      }
    } else {
      log.warn('Amazon aws-seller store record not found');
    }
    
    log.info('CloudWatch and Amazon monitoring complete', {
      cloudWatchErrors: cloudWatch.errorCount,
      amazonErrors: amazon.recentErrors,
      awsSellerSynced: amazon.awsSellerStatus?.lastSynced ? 'Yes' : 'No',
    });
    
  } catch (error) {
    log.error('Monitoring failed', error as Error);
    throw error;
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('monitor-cloudwatch-amazon.ts')) {
  monitorCloudWatchAmazon()
    .then(() => {
      console.log('✅ CloudWatch and Amazon error check completed');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Error:', error);
      process.exit(1);
    });
}

export { monitorCloudWatchAmazon };

