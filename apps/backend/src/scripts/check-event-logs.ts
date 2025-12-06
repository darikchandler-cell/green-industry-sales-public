
/**
 * Check Event Logs Script
 * 
 * Queries the sync_log table for recent entries and failures.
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

const log = logger.child({ operation: 'check_event_logs' });

async function checkEventLogs() {
  log.info('Checking event logs...');

  // 1. Get recent logs (last 20)
  const recentLogs = await query<{
    id: number;
    run_type: string;
    started_at: Date;
    finished_at: Date | null;
    status: string;
    details: any;
  }>(
    `SELECT * FROM sync_log
    ORDER BY started_at DESC
    LIMIT 20`
  );

  // 2. Get failed logs (last 20)
  const failedLogs = await query<{
    id: number;
    run_type: string;
    started_at: Date;
    finished_at: Date | null;
    status: string;
    details: any;
  }>(
    `SELECT * FROM sync_log
    WHERE status = 'failed'
    ORDER BY started_at DESC
    LIMIT 20`
  );

  console.log('\n' + '='.repeat(80));
  console.log('EVENT LOG REPORT');
  console.log('='.repeat(80) + '\n');

  console.log('📋 RECENT LOGS (Last 20)');
  if (recentLogs.length === 0) {
    console.log('   No logs found.');
  } else {
    recentLogs.forEach(l => {
      const duration = l.finished_at ? `Duration: ${(new Date(l.finished_at).getTime() - new Date(l.started_at).getTime()) / 1000}s` : 'Running...';
      console.log(`   [${l.started_at.toISOString()}] ${l.run_type.padEnd(20)} Status: ${l.status.padEnd(10)} ${duration}`);
      if (l.status !== 'success' && l.details) {
         console.log(`     Details: ${JSON.stringify(l.details)}`);
      }
    });
  }
  console.log('');

  console.log('❌ RECENT FAILURES (Last 20)');
  if (failedLogs.length === 0) {
    console.log('   No recent failures found.');
  } else {
    failedLogs.forEach(l => {
       console.log(`   [${l.started_at.toISOString()}] ${l.run_type} - ${JSON.stringify(l.details)}`);
    });
  }
  console.log('');
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);

    await checkEventLogs();

  } catch (error) {
    log.error('Check event logs failed', error as Error);
    console.error('Error:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

