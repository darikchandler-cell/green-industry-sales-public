/**
 * Resilient Historical Sync Lambda Handler
 * 
 * AWS Lambda handler for scheduled resilient backfill.
 * Runs automatically via EventBridge schedule.
 * 
 * Features:
 * - Skips already-completed stores
 * - Retries failed stores automatically
 * - Can resume from where it left off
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
import { initDatabase, createSyncLog, updateSyncLog } from '../db.js';
import { logger } from '../utils/logger.js';
import { syncHistoricalAllStores } from './historicalSyncAllResilient.js';

/**
 * Lambda handler for resilient historical sync
 * 
 * This runs on a schedule (e.g., weekly) to backfill any missing orders.
 * It automatically skips stores that were recently synced.
 */
export async function handler(): Promise<{ statusCode: number; body: string }> {
  const log = logger.child({ runType: 'historical_sync_resilient' });
  let syncLogId: number | null = null;
  
  try {
    log.info('Starting scheduled resilient historical sync');
    
    // Load configuration
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Create sync log entry
    syncLogId = await createSyncLog('historical_sync_resilient');
    
    // Run resilient backfill (default: last month, skips completed stores)
    const years = parseFloat(process.env.HISTORICAL_SYNC_YEARS || '0.08'); // Default: ~1 month
    const result = await syncHistoricalAllStores(years, undefined, true, 2);
    
    // Calculate totals
    const totalOrders = result.totalOrders;
    const totalItems = result.totalItems;
    const totalErrors = result.totalErrors;
    const storesProcessed = result.storesProcessed;
    const storesSucceeded = result.storesSucceeded;
    const storesFailed = result.storesFailed;
    const storesSkipped = result.storesSkipped;
    
    const status = storesFailed === 0 ? 'success' : (totalErrors > 0 ? 'partial' : 'success');
    
    // Update sync log
    await updateSyncLog(syncLogId, status, {
      totalOrders,
      totalItems,
      totalErrors,
      storesProcessed,
      storesSucceeded,
      storesFailed,
      storesSkipped,
      durationMinutes: Math.round(result.totalDurationMinutes * 10) / 10,
      results: result.results.map(r => ({
        platform: r.platform,
        storeCode: r.storeCode,
        storeName: r.storeName,
        orders: r.totalOrders,
        items: r.totalItems,
        errors: r.totalErrors,
        success: r.success,
        skipped: r.skipped,
      })),
    });
    
    log.info('Resilient historical sync completed', {
      totalOrders,
      totalItems,
      totalErrors,
      storesProcessed,
      storesSucceeded,
      storesFailed,
      storesSkipped,
      durationMinutes: Math.round(result.totalDurationMinutes * 10) / 10,
    });
    
    return {
      statusCode: storesFailed === 0 ? 200 : 207, // 207 = Multi-Status (some succeeded, some failed)
      body: JSON.stringify({
        success: storesFailed === 0,
        message: `Resilient historical sync completed. Processed ${storesProcessed} stores (${storesSucceeded} succeeded, ${storesFailed} failed, ${storesSkipped} skipped). Synced ${totalOrders} orders, ${totalItems} items.`,
        data: {
          syncLogId,
          totalOrders,
          totalItems,
          totalErrors,
          storesProcessed,
          storesSucceeded,
          storesFailed,
          storesSkipped,
          durationMinutes: Math.round(result.totalDurationMinutes * 10) / 10,
          results: result.results.map(r => ({
            platform: r.platform,
            storeCode: r.storeCode,
            storeName: r.storeName,
            orders: r.totalOrders,
            items: r.totalItems,
            errors: r.totalErrors,
            success: r.success,
            skipped: r.skipped,
          })),
        },
      }),
    };
  } catch (error) {
    log.error('Resilient historical sync failed', error as Error);
    
    if (syncLogId) {
      await updateSyncLog(syncLogId, 'failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
    }
    
    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        syncLogId,
      }),
    };
  }
}

// Export for Lambda
export { handler };

