/**
 * Daily Health Check Lambda Handler
 * 
 * Runs daily at 4 AM UTC (after sync should complete at 2 AM UTC)
 * Checks:
 * 1. Last sync ran successfully
 * 2. No stuck syncs
 * 3. All stores synced in last 24 hours
 * 
 * Sends alerts if any check fails.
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
import { initDatabase, query } from '../db.js';
import { sendCriticalAlert, sendWarningAlert } from './alerts.js';
import { logger } from '../utils/logger.js';

interface SyncLog {
  id: number;
  run_type: string;
  started_at: Date;
  finished_at: Date | null;
  status: string;
}

interface Checkpoint {
  platform: string;
  code: string;
  name: string;
  last_synced_at: Date;
  hours_ago: number;
}

async function handler(): Promise<{ statusCode: number; body: string }> {
  const log = logger.child({ operation: 'daily_health_check' });
  
  try {
    log.info('Starting daily sync health check');
    
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    const issues: string[] = [];
    const warnings: string[] = [];
    
    // Check 1: Last sync ran in last 26 hours (2h buffer after 2 AM UTC)
    const lastSync = await query<SyncLog>(
      `SELECT id, run_type, started_at, finished_at, status
       FROM sync_log
       WHERE run_type = 'nightly_sync'
       ORDER BY started_at DESC
       LIMIT 1`
    );
    
    if (lastSync.length === 0) {
      issues.push('No nightly sync logs found - sync may have never run');
    } else {
      const sync = lastSync[0];
      const hoursSinceSync = (Date.now() - new Date(sync.started_at).getTime()) / (1000 * 60 * 60);
      
      if (hoursSinceSync > 26) {
        issues.push(`Last sync was ${Math.round(hoursSinceSync)} hours ago (expected within 26 hours)`);
      } else if (sync.status !== 'success' && sync.status !== 'partial') {
        if (sync.status === 'running' && hoursSinceSync > 2) {
          issues.push(`Sync is stuck in running state for ${Math.round(hoursSinceSync)} hours`);
        } else if (sync.status === 'failed') {
          issues.push(`Last sync failed (ID: ${sync.id})`);
        }
      } else if (sync.status === 'partial') {
        warnings.push(`Last sync completed with partial status (some stores may have failed)`);
      }
    }
    
    // Check 2: No stuck syncs
    const stuckSyncs = await query<{ id: number; started_at: Date }>(
      `SELECT id, started_at
       FROM sync_log
       WHERE run_type = 'nightly_sync'
         AND status = 'running'
         AND started_at < NOW() - INTERVAL '2 hours'`
    );
    
    if (stuckSyncs.length > 0) {
      issues.push(`${stuckSyncs.length} stuck sync(s) found (running for >2 hours)`);
    }
    
    // Check 3: All stores synced in last 24 hours
    const staleStores = await query<Checkpoint>(
      `SELECT 
        s.platform,
        s.code,
        s.name,
        sc.last_synced_at,
        EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at))/3600 as hours_ago
       FROM sync_checkpoint sc
       JOIN stores s ON s.id = sc.store_id
       WHERE s.is_active = true
         AND EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at))/3600 > 24
       ORDER BY sc.last_synced_at ASC`
    );
    
    if (staleStores.length > 0) {
      const staleList = staleStores.map(s => 
        `${s.platform} ${s.code} (${Math.round(s.hours_ago)}h ago)`
      ).join(', ');
      issues.push(`${staleStores.length} store(s) not synced in last 24h: ${staleList}`);
    }
    
    // Check 4: Verify EventBridge rule is enabled (if AWS SDK available)
    try {
      const { execSync } = await import('child_process');
      try {
        const ruleState = execSync(
          'aws events describe-rule --name green-industry-sales-nightly-sync --region us-west-2 --query State --output text 2>/dev/null || echo "UNKNOWN"',
          { encoding: 'utf-8', timeout: 5000 }
        ).trim();
        
        if (ruleState === 'DISABLED') {
          issues.push('EventBridge rule is DISABLED - syncs will not run automatically');
        } else if (ruleState === 'UNKNOWN') {
          warnings.push('Could not verify EventBridge rule state (AWS CLI may not be available)');
        }
      } catch {
        // AWS CLI not available or command failed - non-critical
        warnings.push('Could not verify EventBridge rule state');
      }
    } catch {
      // execSync not available - skip this check
    }
    
    // Send alerts based on findings
    if (issues.length > 0) {
      log.error('Health check found critical issues', new Error(`Found ${issues.length} issues`), { issues });
      
      await sendCriticalAlert(
        'Sync Health Check Failed',
        `Daily health check found ${issues.length} critical issue(s) that require immediate attention.`,
        issues.map((issue, idx) => ({
          label: `Issue ${idx + 1}`,
          value: issue,
        })),
        'https://app.revnitic.com/dashboard/sync-logs'
      );
    } else if (warnings.length > 0) {
      log.warn('Health check found warnings', { warnings });
      
      await sendWarningAlert(
        'Sync Health Check Warnings',
        `Daily health check found ${warnings.length} warning(s).`,
        warnings.map((warning, idx) => ({
          label: `Warning ${idx + 1}`,
          value: warning,
        })),
        'https://app.revnitic.com/dashboard/sync-logs'
      );
    } else {
      log.info('Health check passed - all systems operational');
    }
    
    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        issues: issues.length,
        warnings: warnings.length,
        details: {
          issues,
          warnings,
        },
      }),
    };
  } catch (error) {
    log.error('Health check failed', error as Error);
    
    // Send alert about health check failure itself
    try {
      await sendCriticalAlert(
        'Sync Health Check System Failure',
        'The daily health check system itself encountered an error and could not complete.',
        [
          { label: 'Error', value: error instanceof Error ? error.message : 'Unknown error' },
          { label: 'Time', value: new Date().toISOString() },
        ]
      );
    } catch (alertError) {
      log.error('Failed to send health check failure alert', alertError as Error);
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

