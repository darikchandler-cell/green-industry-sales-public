/**
 * Continuous Sync Error Monitoring
 * 
 * Runs continuously, checking for sync errors every 5 minutes
 */

import { monitorSyncErrors } from './monitor-sync-errors.js';
import { logger } from '../utils/logger.js';

const CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const log = logger.child({ operation: 'continuous_monitor' });

async function runContinuousMonitoring() {
  log.info('Starting continuous sync error monitoring', { intervalMinutes: CHECK_INTERVAL_MS / 60000 });
  
  let checkCount = 0;
  
  // Run immediately
  try {
    await monitorSyncErrors();
    checkCount++;
    log.info('Initial check completed', { checkCount });
  } catch (error) {
    log.error('Error in initial check', error as Error);
  }
  
  // Then run every interval
  const interval = setInterval(async () => {
    try {
      checkCount++;
      log.info('Running periodic sync error check', { checkCount });
      await monitorSyncErrors();
      log.info('Periodic check completed', { checkCount });
    } catch (error) {
      log.error('Error in periodic check', error as Error);
    }
  }, CHECK_INTERVAL_MS);
  
  // Handle graceful shutdown
  process.on('SIGINT', () => {
    log.info('Shutting down continuous monitoring', { totalChecks: checkCount });
    clearInterval(interval);
    process.exit(0);
  });
  
  process.on('SIGTERM', () => {
    log.info('Shutting down continuous monitoring', { totalChecks: checkCount });
    clearInterval(interval);
    process.exit(0);
  });
  
  log.info('Continuous monitoring active', { 
    intervalMinutes: CHECK_INTERVAL_MS / 60000,
    pid: process.pid,
  });
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('monitor-sync-errors-continuous.ts')) {
  runContinuousMonitoring().catch(error => {
    log.error('Fatal error in continuous monitoring', error as Error);
    process.exit(1);
  });
}

export { runContinuousMonitoring };

