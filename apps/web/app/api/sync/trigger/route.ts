/**
 * Trigger Manual Sync API Route
 * POST /api/sync/trigger - Manually trigger order sync for all stores
 * 
 * This actually runs the sync process synchronously and returns results.
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../middleware';
import { loadConfig } from '@/apps/backend/src/config';
import { initDatabase } from '@/apps/backend/src/db';
import { syncAllStores } from '@/apps/backend/src/sync/syncOrders';
import { logger } from '@/apps/backend/src/utils/logger';

export const dynamic = 'force-dynamic'; // Ensure this API route is dynamic

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  const log = logger.child({ operation: 'manual_sync_trigger' });

  try {
    log.info('Manual sync triggered via API');

    const config = loadConfig();
    initDatabase(config.databaseUrl);

    // Actually run the sync (use credentials from database)
    const summaries = await syncAllStores(config, true);

    const totalOrders = summaries.reduce((sum, s) => sum + s.ordersProcessed, 0);
    const totalItems = summaries.reduce((sum, s) => sum + s.itemsProcessed, 0);
    const totalErrors = summaries.reduce((sum, s) => sum + s.errors.length, 0);
    const allSuccess = summaries.every(s => s.success);

    log.info('Manual sync completed', { totalOrders, totalItems, totalErrors, allSuccess });

    return NextResponse.json({
      success: true,
      message: `Sync completed. Processed ${totalOrders} orders (${totalItems} items). ${totalErrors > 0 ? `${totalErrors} errors occurred.` : 'No errors.'}`,
      data: {
        totalOrders,
        totalItems,
        totalErrors,
        allSuccess,
        summaries,
      },
    });
  } catch (error) {
    log.error('Manual sync failed', error as Error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to trigger sync',
      },
      { status: 500 }
    );
  }
}

