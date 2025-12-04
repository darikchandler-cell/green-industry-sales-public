/**
 * Refresh Materialized View Lambda Handler
 * 
 * Refreshes the sku_sales_daily materialized view for better query performance.
 * Should be run daily after the order sync completes.
 * 
 * Lambda handler for scheduled refresh via EventBridge.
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
import { initDatabase, query } from '../db.js';
import { logger } from '../utils/logger.js';

/**
 * Lambda handler for refreshing materialized view
 */
export async function handler(): Promise<{ statusCode: number; body: string }> {
  const log = logger.child({ operation: 'refresh_materialized_view' });
  
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    log.info('Starting materialized view refresh', {
      view: 'sku_sales_daily',
    });
    
    const startTime = Date.now();
    
    // Refresh the materialized view concurrently (allows reads during refresh)
    await query('REFRESH MATERIALIZED VIEW CONCURRENTLY sku_sales_daily');
    
    const duration = Date.now() - startTime;
    
    log.info('Materialized view refreshed successfully', {
      view: 'sku_sales_daily',
      durationMs: duration,
    });
    
    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        view: 'sku_sales_daily',
        durationMs: duration,
      }),
    };
  } catch (error) {
    log.error('Failed to refresh materialized view', error as Error, {
      view: 'sku_sales_daily',
    });
    
    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        view: 'sku_sales_daily',
      }),
    };
  }
}

// For local testing
if (import.meta.url === `file://${process.argv[1]}`) {
  handler()
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.statusCode === 200 ? 0 : 1);
    })
    .catch((error) => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}


