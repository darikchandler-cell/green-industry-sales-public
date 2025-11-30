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
import { logger } from '../utils/logger.js';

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
    
    // Sync all stores
    const summaries = await syncAllStores(config);
    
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
    
    // Sync Stripe custom orders (if configured)
    let stripeSyncResult = null;
    if (config.stripeApiKey) {
      try {
        log.info('Syncing Stripe custom orders');
        const { syncStripeOrders } = await import('./syncStripeOrders.js');
        // Sync orders from last 7 days
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        stripeSyncResult = await syncStripeOrders(sevenDaysAgo, new Date());
        log.info('Stripe sync completed', {
          paymentIntentsProcessed: stripeSyncResult.paymentIntentsProcessed,
          invoicesProcessed: stripeSyncResult.invoicesProcessed,
          errors: stripeSyncResult.errors.length,
        });
      } catch (error) {
        log.warn('Stripe sync failed (non-critical)', { 
          error: error instanceof Error ? error.message : String(error) 
        });
      }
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
      stripeSync: stripeSyncResult ? {
        paymentIntentsProcessed: stripeSyncResult.paymentIntentsProcessed,
        invoicesProcessed: stripeSyncResult.invoicesProcessed,
        errors: stripeSyncResult.errors.length,
      } as Record<string, unknown> : null,
    });
    
    log.info('Sync completed', { totalOrders, totalItems, totalErrors, status });
    
    // Send error email if there were failures
    if (!allSuccess && totalErrors > 0) {
      const errorStores = summaries.filter(s => !s.success || s.errors.length > 0);
      const errorHtml = `
        <html>
          <head><style>
            body { font-family: Arial, sans-serif; background: #1e293b; color: #f1f5f9; padding: 20px; }
            h1 { color: #ef4444; }
            .store { background: #334155; padding: 15px; margin: 10px 0; border-radius: 5px; }
            .error { color: #fca5a5; }
          </style></head>
          <body>
            <h1>Order Sync Errors</h1>
            <p>Total Orders Processed: ${totalOrders}</p>
            <p>Total Items Processed: ${totalItems}</p>
            <p>Total Errors: ${totalErrors}</p>
            ${errorStores.map(s => `
              <div class="store">
                <h3>${s.storeName} (${s.platform})</h3>
                <p>Orders: ${s.ordersProcessed}, Items: ${s.itemsProcessed}</p>
                ${s.errors.length > 0 ? `<div class="error"><strong>Errors:</strong><ul>${s.errors.map(e => `<li>${e}</li>`).join('')}</ul></div>` : ''}
              </div>
            `).join('')}
          </body>
        </html>
      `;
      
      await sendEmail(
        config.alertEmailTo,
        'Order Sync Errors - Green Industry Sales',
        errorHtml
      );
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
    log.error('Sync runner failed', error as Error);
    
    if (syncLogId) {
      await updateSyncLog(syncLogId, 'failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    
    // Send error email
    try {
      const config = loadConfig();
      const errorHtml = `
        <html>
          <head><style>
            body { font-family: Arial, sans-serif; background: #1e293b; color: #f1f5f9; padding: 20px; }
            h1 { color: #ef4444; }
            .error { color: #fca5a5; background: #7f1d1d; padding: 15px; border-radius: 5px; }
          </style></head>
          <body>
            <h1>Order Sync Failed</h1>
            <div class="error">
              <strong>Error:</strong> ${error instanceof Error ? error.message : 'Unknown error'}
            </div>
          </body>
        </html>
      `;
      
      await sendEmail(
        config.alertEmailTo,
        'Order Sync Failed - Green Industry Sales',
        errorHtml
      );
    } catch (emailError) {
      log.error('Failed to send error email', emailError as Error);
    }
    
    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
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

