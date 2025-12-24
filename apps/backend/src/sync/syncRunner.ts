/**
 * Order Sync Lambda Handler
 * 
 * Entry point for AWS Lambda function that runs nightly order sync.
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
import { syncAllStores } from './syncOrders.js';
import { sendEmail } from '../email/sendEmail.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';
import { logger } from '../utils/logger.js';

/**
 * Retry wrapper for sync operations
 */
async function retrySync<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 5000,
  operationName: string = 'sync'
): Promise<T> {
  const log = logger.child({ operation: 'retry_sync', operationName });
  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      log.info(`Attempt ${attempt}/${maxRetries}`, { operationName });
      return await operation();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      log.warn(`Attempt ${attempt} failed`, { 
        error: lastError.message,
        operationName,
        willRetry: attempt < maxRetries 
      });
      
      if (attempt < maxRetries) {
        // Exponential backoff: 5s, 10s, 20s
        const delay = baseDelay * Math.pow(2, attempt - 1);
        log.info(`Retrying in ${delay}ms...`, { operationName, attempt: attempt + 1 });
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  // All retries exhausted
  log.error('All retry attempts exhausted', lastError as Error, { operationName, maxRetries });
  throw lastError || new Error('Sync failed after all retries');
}

async function handler(): Promise<{ statusCode: number; body: string }> {
  const log = logger.child({ runType: 'nightly_sync' });
  let syncLogId: number | null = null;
  
  try {
    log.info('Starting nightly order sync');
    
    // Load configuration
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Create sync log entry
    syncLogId = await createSyncLog('nightly_sync');
    
    // Sync all stores with retry logic (use credentials from database by default)
    const summaries = await retrySync(
      () => syncAllStores(config, true),
      3, // 3 retries
      5000, // 5 second base delay
      'sync_all_stores'
    );
    
    // Calculate totals
    const totalOrders = summaries.reduce((sum, s) => sum + s.ordersProcessed, 0);
    const totalItems = summaries.reduce((sum, s) => sum + s.itemsProcessed, 0);
    const totalErrors = summaries.reduce((sum, s) => sum + s.errors.length, 0);
    const allSuccess = summaries.every(s => s.success);
    
    const status = allSuccess ? 'success' : (totalErrors > 0 ? 'partial' : 'success');
    
    // Sync Shippo costs for new orders (if configured)
    let shippoSyncResult = null;
    if (config.shippoApiKey && totalOrders > 0) {
      try {
        log.info('Syncing Shippo costs for new orders');
        const { syncShippoCostsForOrders } = await import('./syncShippoCosts.js');
        // Sync costs for orders from last 7 days (recent orders)
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        shippoSyncResult = await syncShippoCostsForOrders(undefined, {
          from: sevenDaysAgo,
          to: new Date(),
        });
        log.info('Shippo cost sync completed', shippoSyncResult);
      } catch (error) {
        log.warn('Shippo cost sync failed (non-critical)', { 
          error: error instanceof Error ? error.message : String(error) 
        });
      }
    }
    
    // Sync Stripe custom orders (from credentials table)
    let stripeSyncResults: Array<{
      storeCode: string;
      storeName: string;
      paymentLinksProcessed: number;
      invoicesProcessed: number;
      itemsProcessed: number;
      duplicatesSkipped: number;
      errors: string[];
    }> = [];
    
    // Sync Google Ads Spend
    let googleAdsSyncResults: any[] = [];
    try {
      log.info('Syncing Google Ads Spend');
      const { syncGoogleAds } = await import('./syncGoogleAds.js');
      googleAdsSyncResults = await syncGoogleAds(config);
      log.info('Google Ads sync completed', { results: googleAdsSyncResults });
    } catch (error) {
       log.warn('Google Ads sync failed (non-critical)', { 
          error: error instanceof Error ? error.message : String(error) 
        });
    }

    // Sync Shopify Platform Costs (subscription fees)
    let shopifyPlatformCostResult = null;
    try {
      log.info('Syncing Shopify platform costs');
      const { syncShopifyPlatformCosts } = await import('./syncShopifyPlatformCosts.js');
      shopifyPlatformCostResult = await syncShopifyPlatformCosts();
      log.info('Shopify platform costs sync completed', {
        storesUpdated: shopifyPlatformCostResult.storesUpdated,
        totalMonthlyCost: shopifyPlatformCostResult.totalMonthlyCost,
      });
    } catch (error) {
      log.warn('Shopify platform costs sync failed (non-critical)', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    try {
      const credentials = await loadCredentialsFromDB();
      if (credentials.stripeStores.length > 0) {
        log.info('Syncing Stripe custom orders', { storeCount: credentials.stripeStores.length });
        const { syncStripeStore } = await import('./syncStripeOrders.js');
        
        // Sync orders from last 7 days
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        
        for (const store of credentials.stripeStores) {
          try {
            const result = await syncStripeStore(store, sevenDaysAgo, new Date());
            stripeSyncResults.push({
              storeCode: store.code,
              storeName: store.name,
              paymentLinksProcessed: result.paymentLinksProcessed,
              invoicesProcessed: result.invoicesProcessed,
              itemsProcessed: result.itemsProcessed,
              duplicatesSkipped: result.duplicatesSkipped,
              errors: result.errors,
            });
          } catch (error) {
            log.error('Stripe store sync failed', error as Error, { store: store.code });
            stripeSyncResults.push({
              storeCode: store.code,
              storeName: store.name,
              paymentLinksProcessed: 0,
              invoicesProcessed: 0,
              itemsProcessed: 0,
              duplicatesSkipped: 0,
              errors: [error instanceof Error ? error.message : 'Unknown error'],
            });
          }
        }
        
        const totalPaymentLinks = stripeSyncResults.reduce((sum, r) => sum + r.paymentLinksProcessed, 0);
        const totalInvoices = stripeSyncResults.reduce((sum, r) => sum + r.invoicesProcessed, 0);
        const totalItems = stripeSyncResults.reduce((sum, r) => sum + r.itemsProcessed, 0);
        const totalDuplicates = stripeSyncResults.reduce((sum, r) => sum + r.duplicatesSkipped, 0);
        const totalErrors = stripeSyncResults.reduce((sum, r) => sum + r.errors.length, 0);
        
        log.info('Stripe sync completed', {
          stores: stripeSyncResults.length,
          totalPaymentLinks,
          totalInvoices,
          totalItems,
          totalDuplicates,
          totalErrors,
        });
      }
    } catch (error) {
      log.warn('Stripe sync failed (non-critical)', { 
        error: error instanceof Error ? error.message : String(error) 
      });
    }
    
    // Update sync log
    await updateSyncLog(syncLogId, status, {
      summaries,
      totalOrders,
      totalItems,
      totalErrors,
      shippoSync: shippoSyncResult ? {
        updated: shippoSyncResult.updated || 0,
        errors: shippoSyncResult.errors || 0,
      } : null,
      stripeSync: stripeSyncResults.length > 0 ? {
        stores: stripeSyncResults.length,
        totalPaymentLinks: stripeSyncResults.reduce((sum, r) => sum + r.paymentLinksProcessed, 0),
        totalInvoices: stripeSyncResults.reduce((sum, r) => sum + r.invoicesProcessed, 0),
        totalItems: stripeSyncResults.reduce((sum, r) => sum + r.itemsProcessed, 0),
        totalDuplicates: stripeSyncResults.reduce((sum, r) => sum + r.duplicatesSkipped, 0),
        totalErrors: stripeSyncResults.reduce((sum, r) => sum + r.errors.length, 0),
        results: stripeSyncResults,
      } as Record<string, unknown> : null,
      shopifyPlatformCosts: shopifyPlatformCostResult ? {
        storesUpdated: shopifyPlatformCostResult.storesUpdated,
        totalMonthlyCost: shopifyPlatformCostResult.totalMonthlyCost,
        errors: shopifyPlatformCostResult.errors.length,
      } : null,
    });
    
    log.info('Sync completed', { totalOrders, totalItems, totalErrors, status });
    
    // Send alert emails for failures (using new alert system)
    if (!allSuccess && totalErrors > 0) {
      const errorStores = summaries.filter(s => !s.success || s.errors.length > 0);
      const { sendSyncFailureAlert, sendWarningAlert } = await import('../monitoring/alerts.js');
      
      // Send individual alerts for each failed store
      for (const store of errorStores) {
        await sendSyncFailureAlert(
          store.storeName,
          store.platform,
          store.errors.length,
          store.ordersProcessed,
          store.errors
        );
      }
      
      // Send summary alert if multiple stores failed
      if (errorStores.length > 1) {
        await sendWarningAlert(
          'Multiple Store Sync Failures',
          `${errorStores.length} out of ${summaries.length} stores failed during nightly sync.`,
          [
            { label: 'Total Stores', value: summaries.length },
            { label: 'Failed Stores', value: errorStores.length },
            { label: 'Successful Stores', value: summaries.length - errorStores.length },
            { label: 'Total Errors', value: totalErrors },
            { label: 'Total Orders Processed', value: totalOrders },
          ]
        );
      }
      
      // If all stores failed, send critical alert
      if (errorStores.length === summaries.length && totalOrders === 0) {
        const { sendCriticalAlert } = await import('../monitoring/alerts.js');
        await sendCriticalAlert(
          'Complete Sync Failure',
          'All store syncs failed. No orders were processed. Immediate attention required.',
          [
            { label: 'Total Stores', value: summaries.length },
            { label: 'Failed Stores', value: errorStores.length },
            { label: 'Total Errors', value: totalErrors },
            { label: 'Sync Log ID', value: syncLogId || 'N/A' },
          ]
        );
      }
    }
    
    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        totalOrders,
        totalItems,
        totalErrors,
        summaries,
      }),
    };
  } catch (error) {
    log.error('Sync runner failed after retries', error as Error);
    
    if (syncLogId) {
      await updateSyncLog(syncLogId, 'failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        retriesExhausted: true,
        timestamp: new Date().toISOString(),
      });
    }
    
    // Send critical alert for complete failure (after all retries exhausted)
    try {
      const { sendCriticalAlert } = await import('../monitoring/alerts.js');
      await sendCriticalAlert(
        'Order Sync System Failure - All Retries Exhausted',
        'The order sync system encountered a fatal error and could not complete after multiple retry attempts. Immediate attention required.',
        [
          { label: 'Error', value: error instanceof Error ? error.message : 'Unknown error' },
          { label: 'Time', value: new Date().toISOString() },
          { label: 'Sync Log ID', value: syncLogId?.toString() || 'N/A' },
          { label: 'Retries Attempted', value: '3' },
        ],
        syncLogId ? `https://app.revnitic.com/dashboard/sync-logs/${syncLogId}` : undefined
      );
    } catch (alertError) {
      log.error('Failed to send alert', alertError as Error);
    }
    
    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        retriesExhausted: true,
        syncLogId,
      }),
    };
  }
}

// Export for Lambda
export { handler };

// For local testing
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('syncRunner.ts')) {
  handler()
    .then(result => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.statusCode === 200 ? 0 : 1);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

