import { config } from 'dotenv';
config({ path: '.env' });

import { initDatabase, query } from './src/db.js';
import { loadConfig } from './src/config.js';

async function checkStatus() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  console.log('\n⏱️  BACKFILL STATUS & ETA\n');
  console.log('='.repeat(60));

  // Process has been running for ~8 hours
  const processElapsed = 8 * 60 + 15; // 8 hours 15 minutes in minutes
  console.log(`⏱️  Process Runtime: ${Math.floor(processElapsed / 60)}h ${processElapsed % 60}m\n`);

  // Get all checkpoints
  const allCheckpoints = await query<{
    code: string;
    platform: string;
    name: string;
    last_synced_at: Date;
    hours_ago: number;
  }>(`
    SELECT 
      s.code,
      s.platform,
      s.name,
      sc.last_synced_at,
      EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at))/3600 as hours_ago
    FROM sync_checkpoint sc
    JOIN stores s ON s.id = sc.store_id
    WHERE s.is_active = true
    ORDER BY sc.last_synced_at DESC
  `);

  const recent = allCheckpoints.filter(cp => cp.hours_ago < 24);
  const old = allCheckpoints.filter(cp => cp.hours_ago >= 24);

  console.log(`📊 Progress: ${recent.length}/${allCheckpoints.length} stores updated in last 24h`);
  console.log(`   Remaining: ${old.length} stores need backfill\n`);

  if (recent.length > 0) {
    console.log('✅ Recently Updated Stores:\n');
    recent.forEach(cp => {
      const date = new Date(cp.last_synced_at).toLocaleString();
      const hours = Math.round(cp.hours_ago * 10) / 10;
      console.log(`   ${cp.platform.padEnd(12)} ${cp.code.padEnd(25)} ${date} (${hours}h ago)`);
    });
    console.log('');
  }

  if (old.length > 0) {
    console.log('⏳ Stores Still Needing Backfill:\n');
    old.forEach(cp => {
      const date = new Date(cp.last_synced_at).toLocaleString();
      const hours = Math.round(cp.hours_ago * 10) / 10;
      console.log(`   ${cp.platform.padEnd(12)} ${cp.code.padEnd(25)} ${date} (${hours}h ago)`);
    });
    console.log('');
  }

  // Estimate ETA
  if (recent.length > 0 && processElapsed > 60) {
    // If we've been running for a while and have some updates, estimate based on rate
    const avgTimePerStore = processElapsed / recent.length;
    const estimatedRemaining = Math.round(avgTimePerStore * old.length);
    console.log(`📅 Estimated Time Remaining: ~${estimatedRemaining} minutes (~${Math.round(estimatedRemaining / 60)} hours)`);
    console.log(`   Based on ${recent.length} stores completed in ${Math.floor(processElapsed / 60)}h ${processElapsed % 60}m`);
    console.log(`   Average: ~${Math.round(avgTimePerStore)} minutes per store\n`);
  } else {
    // Conservative estimate: 8-10 minutes per store
    const estimatedRemaining = old.length * 9;
    console.log(`📅 Estimated Time Remaining: ~${estimatedRemaining} minutes (~${Math.round(estimatedRemaining / 60)} hours)`);
    console.log(`   Based on ~9 minutes per store average\n`);
  }

  console.log('💡 Note: Process is running with retry logic.');
  console.log('   It will automatically retry failed chunks up to 3 times.');
  console.log('   Large stores with many orders may take longer.\n');

  process.exit(0);
}

checkStatus().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});






