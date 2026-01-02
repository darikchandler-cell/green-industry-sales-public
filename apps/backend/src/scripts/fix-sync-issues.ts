/**
 * Fix Sync Issues
 * 
 * Automatically fixes common sync issues:
 * - Resets checkpoints that are ahead of latest orders
 * - Marks stuck syncs as failed
 * - Validates store-credential consistency
 */

import { config } from 'dotenv';
config({ path: '.env' });

import { loadConfig } from '../config.js';
import { initDatabase, query, updateSyncCheckpoint } from '../db.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'fix_sync_issues' });

async function fixCheckpointsAheadOfOrders(): Promise<number> {
  log.info('Fixing checkpoints that are ahead of latest orders...');
  
  // Find checkpoints that are ahead of latest order date
  const checkpointsAhead = await query<{
    store_id: number;
    platform: string;
    code: string;
    checkpoint_date: Date;
    latest_order_date: Date;
    days_ahead: number;
  }>(
    `SELECT 
      sc.store_id,
      s.platform,
      s.code,
      sc.last_synced_at as checkpoint_date,
      MAX(o.placed_at) as latest_order_date,
      EXTRACT(EPOCH FROM (sc.last_synced_at - MAX(o.placed_at))) / 86400 as days_ahead
     FROM sync_checkpoint sc
     JOIN stores s ON s.id = sc.store_id
     JOIN orders o ON o.store_id = sc.store_id
     WHERE s.is_active = true
     GROUP BY sc.store_id, s.platform, s.code, sc.last_synced_at
     HAVING sc.last_synced_at > MAX(o.placed_at) + INTERVAL '1 day'
     ORDER BY days_ahead DESC`
  );
  
  if (checkpointsAhead.length === 0) {
    log.info('No checkpoints ahead of orders found');
    return 0;
  }
  
  log.warn(`Found ${checkpointsAhead.length} checkpoint(s) ahead of orders, fixing...`);
  
  let fixed = 0;
  for (const checkpoint of checkpointsAhead) {
    try {
      // Reset checkpoint to latest order date (subtract 1 minute to ensure we re-sync that order)
      const newCheckpoint = new Date(checkpoint.latest_order_date);
      newCheckpoint.setMinutes(newCheckpoint.getMinutes() - 1);
      
      await updateSyncCheckpoint(checkpoint.store_id, newCheckpoint);
      
      log.info('Fixed checkpoint', {
        store: `${checkpoint.platform}/${checkpoint.code}`,
        oldCheckpoint: checkpoint.checkpoint_date.toISOString(),
        newCheckpoint: newCheckpoint.toISOString(),
        daysAhead: Math.round(checkpoint.days_ahead),
      });
      
      fixed++;
    } catch (error) {
      log.error('Failed to fix checkpoint', error as Error, {
        storeId: checkpoint.store_id,
        store: `${checkpoint.platform}/${checkpoint.code}`,
      });
    }
  }
  
  return fixed;
}

async function fixStuckSyncs(): Promise<number> {
  log.info('Fixing stuck syncs...');
  
  const { updateSyncLog } = await import('../db.js');
  
  // Find syncs stuck in running state for more than 2 hours
  const stuckSyncs = await query<{ id: number; started_at: Date }>(
    `SELECT id, started_at
     FROM sync_log
     WHERE status = 'running'
       AND started_at < NOW() - INTERVAL '2 hours'
     ORDER BY started_at ASC`
  );
  
  if (stuckSyncs.length === 0) {
    log.info('No stuck syncs found');
    return 0;
  }
  
  log.warn(`Found ${stuckSyncs.length} stuck sync(s), marking as failed...`);
  
  let fixed = 0;
  for (const sync of stuckSyncs) {
    try {
      await updateSyncLog(sync.id, 'failed', {
        error: 'Sync was stuck in running state for more than 2 hours',
        stuckSince: sync.started_at.toISOString(),
        autoMarkedFailed: true,
        timestamp: new Date().toISOString(),
      });
      
      log.info('Marked stuck sync as failed', {
        syncId: sync.id,
        startedAt: sync.started_at.toISOString(),
      });
      
      fixed++;
    } catch (error) {
      log.error('Failed to mark stuck sync as failed', error as Error, {
        syncId: sync.id,
      });
    }
  }
  
  return fixed;
}

async function validateStoreCredentials(): Promise<number> {
  log.info('Validating store-credential consistency...');
  
  // Find stores without active credentials
  const storesWithoutCreds = await query<{
    store_id: number;
    platform: string;
    code: string;
    name: string;
  }>(
    `SELECT 
      s.id as store_id,
      s.platform,
      s.code,
      s.name
     FROM stores s
     LEFT JOIN credentials c ON c.provider_type = s.platform 
       AND c.code = s.code 
       AND c.is_active = true
     WHERE s.is_active = true
       AND c.id IS NULL
     ORDER BY s.platform, s.code`
  );
  
  if (storesWithoutCreds.length === 0) {
    log.info('All active stores have active credentials');
    return 0;
  }
  
  log.warn(`Found ${storesWithoutCreds.length} store(s) without active credentials`);
  
  for (const store of storesWithoutCreds) {
    log.warn('Store without active credential', {
      store: `${store.platform}/${store.code}`,
      name: store.name,
    });
  }
  
  return storesWithoutCreds.length;
}

async function main() {
  try {
    log.info('Starting sync issue fixes...');
    
    const appConfig = loadConfig();
    initDatabase(appConfig.databaseUrl);
    
    const results = {
      checkpointsFixed: 0,
      stuckSyncsFixed: 0,
      storesWithoutCreds: 0,
    };
    
    // Fix checkpoints ahead of orders
    results.checkpointsFixed = await fixCheckpointsAheadOfOrders();
    
    // Fix stuck syncs
    results.stuckSyncsFixed = await fixStuckSyncs();
    
    // Validate store-credential consistency
    results.storesWithoutCreds = await validateStoreCredentials();
    
    // Print summary
    console.log('\n' + '='.repeat(80));
    console.log('SYNC ISSUE FIXES SUMMARY');
    console.log('='.repeat(80) + '\n');
    console.log(`✅ Checkpoints fixed: ${results.checkpointsFixed}`);
    console.log(`✅ Stuck syncs fixed: ${results.stuckSyncsFixed}`);
    console.log(`⚠️  Stores without credentials: ${results.storesWithoutCreds}\n`);
    
    if (results.checkpointsFixed > 0 || results.stuckSyncsFixed > 0) {
      console.log('✅ Sync issues have been fixed. Stores should sync properly on next run.\n');
    } else if (results.storesWithoutCreds > 0) {
      console.log('⚠️  Some stores are missing active credentials. They will not sync until credentials are added.\n');
    } else {
      console.log('✅ No sync issues found. System is healthy.\n');
    }
    
    process.exit(0);
  } catch (error) {
    log.error('Failed to fix sync issues', error as Error);
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('fix-sync-issues.ts')) {
  main();
}

export { main as fixSyncIssues };

