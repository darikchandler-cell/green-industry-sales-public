/**
 * Backfill COGS for existing orders
 * 
 * Calculates and updates COGS for all existing order items using the pricing system.
 * Applies 5% reduction for orders from 2020-2024.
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
import { initDatabase, query, getLowestCogsForSku, createSyncLog, updateSyncLog } from '../db.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'backfill_cogs' });

interface OrderItemRow {
  id: number;
  order_id: number;
  normalized_sku: string;
  quantity: number;
  placed_at: Date;
  cogs_per_unit: number | null;
  line_cogs: number | null;
  line_profit: number | null;
}

/**
 * Backfill COGS for all order items
 */
async function backfillOrderCogs(): Promise<{
  itemsProcessed: number;
  itemsUpdated: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let itemsProcessed = 0;
  let itemsUpdated = 0;
  
  try {
    log.info('Fetching all order items...');
    
    // Get all order items with their order dates
    const orderItems = await query<OrderItemRow>(
      `SELECT 
        oi.id,
        oi.order_id,
        oi.normalized_sku,
        oi.quantity,
        o.placed_at,
        oi.cogs_per_unit,
        oi.line_cogs,
        oi.line_profit
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      ORDER BY o.placed_at DESC`
    );
    
    log.info(`Found ${orderItems.length} order items to process`);
    
    for (const item of orderItems) {
      try {
        // Get COGS for this SKU at the order date
        const cogsPerUnit = await getLowestCogsForSku(item.normalized_sku, item.placed_at);
        
        if (cogsPerUnit > 0) {
          const lineCogs = cogsPerUnit * item.quantity;
          
          // Get line_total from the item
          const itemDetails = await query<{ line_total: number | null }>(
            `SELECT line_total FROM order_items WHERE id = $1`,
            [item.id]
          );
          
          const lineTotal = itemDetails[0]?.line_total || 0;
          const lineProfit = lineTotal - lineCogs;
          
          // Update the order item with COGS
          await query(
            `UPDATE order_items
             SET cogs_per_unit = $1,
                 line_cogs = $2,
                 line_profit = $3
             WHERE id = $4`,
            [cogsPerUnit, lineCogs, lineProfit, item.id]
          );
          
          itemsUpdated++;
        } else {
          log.debug(`No COGS found for SKU: ${item.normalized_sku} (order ${item.order_id})`);
        }
        
        itemsProcessed++;
        
        // Log progress every 1000 items
        if (itemsProcessed % 1000 === 0) {
          log.info(`Processed ${itemsProcessed} items, updated ${itemsUpdated}...`);
        }
      } catch (error) {
        const errorMsg = `Failed to process item ${item.id} (SKU: ${item.normalized_sku}): ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
      }
    }
    
    log.info('Backfill completed', { itemsProcessed, itemsUpdated, errors: errors.length });
    
    return { itemsProcessed, itemsUpdated, errors };
  } catch (error) {
    log.error('Backfill failed', error as Error);
    throw error;
  }
}

/**
 * Main handler
 */
async function main(): Promise<void> {
  let syncLogId: number | null = null;
  
  try {
    log.info('Starting COGS backfill for existing orders');
    
    // Load configuration
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Create sync log entry
    syncLogId = await createSyncLog('cogs_import');
    
    // Run backfill
    const result = await backfillOrderCogs();
    
    // Update sync log
    const status = result.errors.length === 0 ? 'success' : (result.itemsUpdated > 0 ? 'partial' : 'failed');
    await updateSyncLog(syncLogId, status, {
      itemsProcessed: result.itemsProcessed,
      itemsUpdated: result.itemsUpdated,
      errors: result.errors.length,
      errorSamples: result.errors.slice(0, 10), // First 10 errors
    });
    
    log.info('COGS backfill completed', {
      status,
      itemsProcessed: result.itemsProcessed,
      itemsUpdated: result.itemsUpdated,
      errors: result.errors.length,
    });
    
    if (result.errors.length > 0) {
      log.warn('Backfill completed with errors', { errorCount: result.errors.length });
      console.error('Errors:', result.errors.slice(0, 20)); // Print first 20 errors
    }
  } catch (error) {
    log.error('COGS backfill failed', error as Error);
    
    if (syncLogId) {
      await updateSyncLog(syncLogId, 'failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    
    console.error('Fatal error:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('backfillOrderCogs.ts')) {
  main()
    .then(() => {
      process.exit(0);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

export { backfillOrderCogs };

