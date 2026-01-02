import { config } from 'dotenv';
config({ path: '.env' });

import { initDatabase, query } from './src/db.js';
import { loadConfig } from './src/config.js';

async function checkStatus() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  console.log('\n📊 BACKFILL STATUS CHECK\n');
  console.log('='.repeat(60));

  // Get most recent sync logs
  const recentSyncs = await query<{
    id: number;
    run_type: string;
    started_at: Date;
    finished_at: Date | null;
    status: string;
    details: any;
  }>(`
    SELECT id, run_type, started_at, finished_at, status, details
    FROM sync_log
    WHERE run_type IN ('historical_sync_all', 'historical', 'manual_sync', 'nightly_sync')
    ORDER BY started_at DESC
    LIMIT 10
  `);

  console.log('\n📋 Recent Sync Activity:\n');
  for (const sync of recentSyncs) {
    const started = new Date(sync.started_at);
    const finished = sync.finished_at ? new Date(sync.finished_at) : null;
    const isRunning = !finished;
    const duration = finished
      ? Math.round((finished.getTime() - started.getTime()) / 1000)
      : Math.round((Date.now() - started.getTime()) / 1000);
    
    const statusIcon = sync.status === 'success' ? '✅' 
      : sync.status === 'failed' ? '❌' 
      : isRunning ? '⏳' 
      : '🟡';
    
    console.log(`${statusIcon} ${sync.run_type.toUpperCase()}`);
    console.log(`   Started: ${started.toLocaleString()}`);
    if (finished) {
      console.log(`   Finished: ${finished.toLocaleString()}`);
      console.log(`   Duration: ${Math.round(duration / 60)}m ${duration % 60}s`);
    } else {
      console.log(`   Status: ${isRunning ? 'RUNNING' : sync.status}`);
      console.log(`   Running for: ${Math.round(duration / 60)}m ${duration % 60}s`);
    }
    
    if (sync.details) {
      const details = typeof sync.details === 'string' ? JSON.parse(sync.details) : sync.details;
      if (details.totalOrders !== undefined) {
        console.log(`   Orders: ${details.totalOrders}`);
        console.log(`   Items: ${details.totalItems || 0}`);
        console.log(`   Errors: ${details.totalErrors || 0}`);
      }
      if (details.chunksProcessed !== undefined) {
        console.log(`   Chunks: ${details.chunksProcessed}/${details.chunksProcessed + (details.chunksFailed || 0)}`);
        if (details.chunksFailed > 0) {
          console.log(`   Failed Chunks: ${details.chunksFailed}`);
        }
      }
    }
    console.log('');
  }

  // Check checkpoints updated in last hour
  const recentCheckpoints = await query<{
    code: string;
    platform: string;
    last_synced_at: Date;
    hours_ago: number;
  }>(`
    SELECT 
      s.code,
      s.platform,
      sc.last_synced_at,
      EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at))/3600 as hours_ago
    FROM sync_checkpoint sc
    JOIN stores s ON s.id = sc.store_id
    WHERE s.is_active = true
      AND sc.last_synced_at > NOW() - INTERVAL '1 hour'
    ORDER BY sc.last_synced_at DESC
  `);

  if (recentCheckpoints.length > 0) {
    console.log('✅ Stores Updated in Last Hour:\n');
    recentCheckpoints.forEach(cp => {
      const date = new Date(cp.last_synced_at).toLocaleString();
      const mins = Math.round(cp.hours_ago * 60);
      console.log(`   ${cp.platform.padEnd(12)} ${cp.code.padEnd(25)} ${date} (${mins}m ago)`);
    });
    console.log('');
  }

  // Estimate ETA based on stores remaining
  const allCheckpoints = await query<{
    code: string;
    platform: string;
    last_synced_at: Date;
    hours_ago: number;
  }>(`
    SELECT 
      s.code,
      s.platform,
      sc.last_synced_at,
      EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at))/3600 as hours_ago
    FROM sync_checkpoint sc
    JOIN stores s ON s.id = sc.store_id
    WHERE s.is_active = true
    ORDER BY sc.last_synced_at ASC
  `);

  const oldCheckpoints = allCheckpoints.filter(cp => cp.hours_ago > 24);
  
  if (oldCheckpoints.length > 0) {
    console.log('⏳ Stores Still Needing Backfill:\n');
    oldCheckpoints.forEach(cp => {
      const date = new Date(cp.last_synced_at).toLocaleString();
      const hours = Math.round(cp.hours_ago * 10) / 10;
      console.log(`   ${cp.platform.padEnd(12)} ${cp.code.padEnd(25)} Last: ${date} (${hours}h ago)`);
    });
    console.log('');
    
    // Rough ETA: ~5-10 minutes per store, depending on order volume
    const estimatedMinutes = oldCheckpoints.length * 8;
    console.log(`📅 Estimated Time Remaining: ~${estimatedMinutes} minutes (${Math.round(estimatedMinutes / 60)} hours)`);
    console.log(`   Based on ${oldCheckpoints.length} stores remaining\n`);
  } else {
    console.log('✅ All stores have recent checkpoints!\n');
  }

  process.exit(0);
}

checkStatus().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});






