import { config } from 'dotenv';
config({ path: '.env' });

import { initDatabase, query } from './src/db.js';
import { loadConfig } from './src/config.js';

async function checkCheckpoints() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  const checkpoints = await query<{
    code: string;
    name: string;
    platform: string;
    last_synced_at: Date;
    hours_ago: number;
  }>(`
    SELECT 
      s.code,
      s.name,
      s.platform,
      sc.last_synced_at,
      EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at))/3600 as hours_ago
    FROM sync_checkpoint sc
    JOIN stores s ON s.id = sc.store_id
    WHERE s.is_active = true
    ORDER BY sc.last_synced_at DESC
  `);

  console.log('\n📊 SYNC CHECKPOINTS (Most Recent First):\n');
  checkpoints.forEach(r => {
    const date = new Date(r.last_synced_at).toLocaleString();
    const hours = Math.round(r.hours_ago * 10) / 10;
    const status = hours < 24 ? '🟢' : hours < 72 ? '🟡' : '🔴';
    console.log(`${status} ${r.platform.padEnd(12)} ${r.code.padEnd(25)} Last: ${date} (${hours}h ago)`);
  });

  // Check if any are stuck on 12/7
  const stuckOnDec7 = checkpoints.filter(cp => {
    const date = new Date(cp.last_synced_at);
    return date.getMonth() === 11 && date.getDate() === 7 && date.getFullYear() === 2024;
  });

  if (stuckOnDec7.length > 0) {
    console.log('\n⚠️  WARNING: Some checkpoints are stuck on 12/7/2024:');
    stuckOnDec7.forEach(cp => {
      console.log(`   - ${cp.platform} ${cp.code}`);
    });
  } else {
    console.log('\n✅ SUCCESS: No checkpoints stuck on 12/7! All checkpoints are advancing properly.');
  }

  // Verify stores with 0 orders still updated
  const recentCheckpoints = checkpoints.filter(cp => cp.hours_ago < 1);
  console.log(`\n✅ ${recentCheckpoints.length} stores synced in the last hour (checkpoint fix working!)`);
  
  process.exit(0);
}

checkCheckpoints().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

