/**
 * Monitor Sync Errors
 * 
 * Continuously monitors nightly sync logs for errors and alerts
 */

import { config } from 'dotenv';
config({ path: '.env' });

import { loadConfig } from '../config.js';
import { initDatabase, query } from '../db.js';
import { sendWarningAlert, sendCriticalAlert } from '../monitoring/alerts.js';
import { logger } from '../utils/logger.js';

interface SyncLog {
  id: number;
  run_type: string;
  started_at: Date;
  finished_at: Date | null;
  status: string;
  details: any;
}

interface StoreStatus {
  platform: string;
  code: string;
  name: string;
  last_synced_at: Date | null;
  hours_ago: number | null;
}

async function monitorSyncErrors() {
  const log = logger.child({ operation: 'monitor_sync_errors' });
  
  try {
    const appConfig = loadConfig();
    initDatabase(appConfig.databaseUrl);
    
    log.info('Checking for sync errors...');
    
    // Check recent sync logs for errors
    const recentLogs = await query<SyncLog>(
      `SELECT 
        id,
        run_type,
        started_at,
        finished_at,
        status,
        details
       FROM sync_log
       WHERE run_type = 'nightly_sync'
       ORDER BY started_at DESC
       LIMIT 5`
    );
    
    if (recentLogs.length === 0) {
      log.warn('No nightly sync logs found');
      return;
    }
    
    const latestLog = recentLogs[0];
    const hoursSinceLastSync = (Date.now() - new Date(latestLog.started_at).getTime()) / (1000 * 60 * 60);
    
    // Check for stuck syncs
    const stuckSyncs = await query<{ id: number; started_at: Date }>(
      `SELECT id, started_at
       FROM sync_log
       WHERE run_type = 'nightly_sync'
         AND status = 'running'
         AND started_at < NOW() - INTERVAL '2 hours'`
    );
    
    if (stuckSyncs.length > 0) {
      log.error('Found stuck syncs', { count: stuckSyncs.length, ids: stuckSyncs.map(s => s.id) });
      await sendCriticalAlert(
        'Stuck Syncs Detected',
        `${stuckSyncs.length} sync(s) have been stuck in running state for more than 2 hours.`,
        [
          { label: 'Stuck Syncs', value: stuckSyncs.length },
          { label: 'Sync IDs', value: stuckSyncs.map(s => s.id).join(', ') },
        ]
      );
    }
    
    // Check for recent failures
    const failedLogs = recentLogs.filter(l => l.status === 'failed' || l.status === 'partial');
    const recentFailures = failedLogs.filter(l => {
      const hoursAgo = (Date.now() - new Date(l.started_at).getTime()) / (1000 * 60 * 60);
      return hoursAgo < 24;
    });
    
    if (recentFailures.length > 0) {
      log.warn('Found recent sync failures', { count: recentFailures.length });
      
      const failureDetails: string[] = [];
      for (const failure of recentFailures) {
        let errorCount = 0;
        let failedStores: string[] = [];
        
        if (failure.details) {
          try {
            const details = typeof failure.details === 'string' 
              ? JSON.parse(failure.details) 
              : failure.details;
            
            if (details.summaries) {
              const failed = details.summaries.filter((s: any) => !s.success || s.errors?.length > 0);
              failedStores = failed.map((s: any) => `${s.platform} ${s.storeCode}`);
              errorCount = failed.reduce((sum: number, s: any) => sum + (s.errors?.length || 0), 0);
            }
            
            if (details.totalErrors) {
              errorCount = details.totalErrors;
            }
          } catch {
            // Details not parseable
          }
        }
        
        const started = new Date(failure.started_at).toLocaleString();
        failureDetails.push(
          `Sync #${failure.id} (${started}): ${failure.status}, ${errorCount} errors, ` +
          `Failed stores: ${failedStores.length > 0 ? failedStores.join(', ') : 'N/A'}`
        );
      }
      
      if (recentFailures.length > 0) {
        await sendWarningAlert(
          'Recent Sync Failures Detected',
          `${recentFailures.length} sync failure(s) in the last 24 hours.`,
          [
            { label: 'Failed Syncs', value: recentFailures.length },
            { label: 'Details', value: failureDetails.join('; ') },
          ]
        );
      }
    }
    
    // Check for stores not synced in 24h
    const staleStores = await query<StoreStatus>(
      `SELECT 
        s.platform,
        s.code,
        s.name,
        sc.last_synced_at,
        ROUND(EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at))/3600, 1) as hours_ago
       FROM stores s
       LEFT JOIN sync_checkpoint sc ON sc.store_id = s.id
       WHERE s.is_active = true
         AND (sc.last_synced_at IS NULL OR EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at))/3600 > 24)
       ORDER BY 
         CASE WHEN sc.last_synced_at IS NULL THEN 1 ELSE 2 END,
         sc.last_synced_at ASC NULLS FIRST`
    );
    
    // Check for concurrent syncs
    const concurrentSyncs = await query<{ id: number; started_at: Date }>(
      `SELECT id, started_at
       FROM sync_log
       WHERE run_type = 'nightly_sync'
         AND status = 'running'
       ORDER BY started_at DESC`
    );
    
    if (concurrentSyncs.length > 1) {
      log.error('Multiple concurrent syncs detected', { count: concurrentSyncs.length, ids: concurrentSyncs.map(s => s.id) });
      await sendCriticalAlert(
        'Concurrent Syncs Detected',
        `${concurrentSyncs.length} sync(s) are running simultaneously. This may cause data inconsistencies.`,
        [
          { label: 'Concurrent Syncs', value: concurrentSyncs.length },
          { label: 'Sync IDs', value: concurrentSyncs.map(s => s.id).join(', ') },
        ]
      );
    }
    
    // Check for checkpoints ahead of latest order (potential missed orders)
    const checkpointsAhead = await query<{
      store_id: number;
      platform: string;
      code: string;
      checkpoint_date: Date;
      latest_order_date: Date | null;
      days_ahead: number;
    }>(
      `SELECT 
        sc.store_id,
        s.platform,
        s.code,
        sc.last_synced_at as checkpoint_date,
        MAX(o.placed_at) as latest_order_date,
        EXTRACT(EPOCH FROM (sc.last_synced_at - COALESCE(MAX(o.placed_at), sc.last_synced_at))) / 86400 as days_ahead
       FROM sync_checkpoint sc
       JOIN stores s ON s.id = sc.store_id
       LEFT JOIN orders o ON o.store_id = sc.store_id
       WHERE s.is_active = true
       GROUP BY sc.store_id, s.platform, s.code, sc.last_synced_at
       HAVING MAX(o.placed_at) IS NOT NULL
         AND sc.last_synced_at > MAX(o.placed_at) + INTERVAL '1 day'
       ORDER BY days_ahead DESC
       LIMIT 5`
    );
    
    if (checkpointsAhead.length > 0) {
      log.warn('Checkpoints ahead of latest orders detected', { count: checkpointsAhead.length });
      const details = checkpointsAhead.map(c => 
        `${c.platform}/${c.code}: ${Math.round(c.days_ahead)} days ahead`
      ).join('; ');
      
      await sendWarningAlert(
        'Checkpoints Ahead of Orders',
        `${checkpointsAhead.length} store(s) have checkpoints ahead of their latest orders. This may indicate missed orders.`,
        [
          { label: 'Affected Stores', value: checkpointsAhead.length },
          { label: 'Details', value: details },
        ]
      );
    }
    
    // Check for store-credential mismatches
    const storeCredentialMismatches = await query<{
      store_id: number;
      platform: string;
      code: string;
      store_name: string;
      credential_name: string | null;
    }>(
      `SELECT 
        s.id as store_id,
        s.platform,
        s.code,
        s.name as store_name,
        c.name as credential_name
       FROM stores s
       LEFT JOIN credentials c ON c.provider_type = s.platform 
         AND c.code = s.code 
         AND c.is_active = true
       WHERE s.is_active = true
         AND c.id IS NOT NULL
         AND s.name != c.name
       ORDER BY s.platform, s.code`
    );
    
    if (storeCredentialMismatches.length > 0) {
      log.warn('Store-credential name mismatches detected', { count: storeCredentialMismatches.length });
      const details = storeCredentialMismatches.map(m => 
        `${m.platform}/${m.code}: store="${m.store_name}" vs credential="${m.credential_name}"`
      ).join('; ');
      
      await sendWarningAlert(
        'Store-Credential Name Mismatches',
        `${storeCredentialMismatches.length} store(s) have names that don't match their credentials.`,
        [
          { label: 'Mismatches', value: storeCredentialMismatches.length },
          { label: 'Details', value: details },
        ]
      );
    }
    
    if (staleStores.length > 0) {
      log.warn('Found stale stores', { count: staleStores.length });
      
      const staleList = staleStores.map(s => {
        const lastSync = s.last_synced_at 
          ? new Date(s.last_synced_at).toLocaleString() 
          : 'Never';
        const hours = s.hours_ago ? Math.round(s.hours_ago) : 'N/A';
        return `${s.platform} ${s.code} (${lastSync}, ${hours}h ago)`;
      }).join('; ');
      
      await sendWarningAlert(
        'Stale Stores Detected',
        `${staleStores.length} store(s) have not synced in the last 24 hours.`,
        [
          { label: 'Stale Stores', value: staleStores.length },
          { label: 'Stores', value: staleList },
        ]
      );
    }
    
    // Check if last sync was too long ago
    if (hoursSinceLastSync > 26) {
      log.error('Last sync was too long ago', { hoursSinceLastSync });
      await sendCriticalAlert(
        'Nightly Sync Not Running',
        `Last nightly sync was ${Math.round(hoursSinceLastSync)} hours ago. Expected within 26 hours.`,
        [
          { label: 'Hours Since Last Sync', value: Math.round(hoursSinceLastSync) },
          { label: 'Last Sync ID', value: latestLog.id.toString() },
          { label: 'Last Sync Status', value: latestLog.status },
        ]
      );
    }
    
    log.info('Sync error check completed', {
      stuckSyncs: stuckSyncs.length,
      recentFailures: recentFailures.length,
      staleStores: staleStores.length,
      hoursSinceLastSync: Math.round(hoursSinceLastSync),
    });
    
  } catch (error) {
    log.error('Error monitoring sync errors', error as Error);
    throw error;
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('monitor-sync-errors.ts')) {
  monitorSyncErrors()
    .then(() => {
      console.log('✅ Sync error check completed');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Error:', error);
      process.exit(1);
    });
}

export { monitorSyncErrors };

