/**
 * Sync Utility for Web API
 * 
 * Runs order sync from web API routes.
 * Uses dynamic imports to load backend sync functions.
 */

import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Try to import backend modules - use multiple strategies for compatibility
async function getBackendModules() {
  const projectRoot = process.cwd();
  
  // Try different path strategies
  const pathStrategies = [
    // Strategy 1: From project root (when running from apps/web)
    path.join(projectRoot, '..', 'backend', 'src'),
    // Strategy 2: From apps directory
    path.join(projectRoot, 'apps', 'backend', 'src'),
    // Strategy 3: Absolute from current file location
    path.resolve(__dirname, '../../../backend/src'),
  ];
  
  for (const backendSrc of pathStrategies) {
    try {
      // Use file:// protocol for ES modules with absolute paths
      const dbPath = `file://${path.join(backendSrc, 'db.js')}`;
      const syncPath = `file://${path.join(backendSrc, 'sync', 'syncOrders.js')}`;
      const configPath = `file://${path.join(backendSrc, 'config.js')}`;
      
      // @ts-ignore - dynamic import with file:// protocol
      const dbModule = await import(dbPath);
      // @ts-ignore - dynamic import with file:// protocol
      const syncModule = await import(syncPath);
      // @ts-ignore - dynamic import with file:// protocol
      const configModule = await import(configPath);
      
      return {
        initDatabase: dbModule.initDatabase,
        createSyncLog: dbModule.createSyncLog,
        updateSyncLog: dbModule.updateSyncLog,
        syncAllStores: syncModule.syncAllStores,
        loadConfig: configModule.loadConfig,
      };
    } catch (error) {
      // Try next strategy
      continue;
    }
  }
  
  throw new Error(
    `Failed to load backend modules. Tried paths: ${pathStrategies.join(', ')}. ` +
    `Make sure the backend source files exist.`
  );
}

export interface SyncResult {
  success: boolean;
  totalOrders: number;
  totalItems: number;
  totalErrors: number;
  summaries: Array<{
    storeCode: string;
    storeName: string;
    platform: string;
    ordersProcessed: number;
    itemsProcessed: number;
    errors: string[];
    success: boolean;
  }>;
  syncLogId: number | null;
  error?: string;
}

export async function runSync(): Promise<SyncResult> {
  let syncLogId: number | null = null;
  
  try {
    console.log('[Sync] Starting manual order sync from API');
    
    // Dynamically import backend modules
    const { initDatabase, createSyncLog, updateSyncLog, syncAllStores, loadConfig } = await getBackendModules();
    
    // Load configuration
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Create sync log entry
    syncLogId = await createSyncLog('manual_sync');
    
    // Sync all stores (use credentials from database by default)
    const summaries = await syncAllStores(config, true);
    
    // Calculate totals
    const totalOrders = summaries.reduce((sum: number, s: typeof summaries[0]) => sum + s.ordersProcessed, 0);
    const totalItems = summaries.reduce((sum: number, s: typeof summaries[0]) => sum + s.itemsProcessed, 0);
    const totalErrors = summaries.reduce((sum: number, s: typeof summaries[0]) => sum + s.errors.length, 0);
    const allSuccess = summaries.every((s: typeof summaries[0]) => s.success);
    
    const status = allSuccess ? 'success' : (totalErrors > 0 ? 'partial' : 'success');
    
    // Update sync log
    await updateSyncLog(syncLogId, status, {
      summaries,
      totalOrders,
      totalItems,
      totalErrors,
    });
    
    console.log('[Sync] Completed', { totalOrders, totalItems, totalErrors, status });
    
    return {
      success: true,
      totalOrders,
      totalItems,
      totalErrors,
      summaries: summaries.map((s: typeof summaries[0]) => ({
        storeCode: s.storeCode,
        storeName: s.storeName,
        platform: s.platform,
        ordersProcessed: s.ordersProcessed,
        itemsProcessed: s.itemsProcessed,
        errors: s.errors,
        success: s.success,
      })),
      syncLogId,
    };
  } catch (error) {
    console.error('[Sync] Failed', error);
    
    // Try to update sync log if we have the modules
    try {
      const { updateSyncLog } = await getBackendModules();
      if (syncLogId) {
        await updateSyncLog(syncLogId, 'failed', {
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    } catch (logError) {
      console.error('[Sync] Failed to update sync log', logError);
    }
    
    return {
      success: false,
      totalOrders: 0,
      totalItems: 0,
      totalErrors: 0,
      summaries: [],
      syncLogId,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

