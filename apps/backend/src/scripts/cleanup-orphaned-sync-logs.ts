/**
 * Cleanup Orphaned Sync Logs
 * 
 * Marks sync logs that are stuck in 'running' status as 'cancelled'.
 */

import { config } from 'dotenv';
config({ path: '.env' });

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';

async function cleanupOrphanedSyncLogs() {
  const appConfig = loadConfig();
  initDatabase(appConfig.databaseUrl);
  
  // Find orphaned running logs (older than 1 hour)
  const orphaned = await query<{ id: number; run_type: string; started_at: Date }>(
    `SELECT id, run_type, started_at 
     FROM sync_log 
     WHERE status = 'running' 
       AND started_at < NOW() - INTERVAL '1 hour'`
  );
  
  console.log(`Found ${orphaned.length} orphaned sync logs:`);
  
  for (const log of orphaned) {
    console.log(`  - ID ${log.id}: ${log.run_type} started at ${new Date(log.started_at).toLocaleString()}`);
  }
  
  if (orphaned.length > 0) {
    // Clean them up
    const result = await query<{ id: number }>(
      `UPDATE sync_log 
       SET status = 'cancelled', 
           finished_at = NOW(), 
           details = $1
       WHERE status = 'running' 
         AND started_at < NOW() - INTERVAL '1 hour'
       RETURNING id`,
      [JSON.stringify({ note: 'Cleaned up orphaned running entry by audit script' })]
    );
    console.log(`\n✅ Cleaned up ${result.length} sync logs`);
  } else {
    console.log('\n✅ No orphaned sync logs to clean up');
  }
}

cleanupOrphanedSyncLogs()
  .then(() => process.exit(0))
  .catch(e => { 
    console.error('Error:', e); 
    process.exit(1); 
  });

