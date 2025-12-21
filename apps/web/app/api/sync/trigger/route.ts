/**
 * Trigger Manual Sync API Route
 * POST /api/sync/trigger - Manually trigger order sync for all stores
 * 
 * Actually runs the sync process (not just logs it).
 * May take several minutes depending on number of stores and orders.
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../middleware';
import { runSync } from '@/lib/sync/runSync';

export const dynamic = 'force-dynamic'; // Ensure this API route is dynamic
export const maxDuration = 300; // 5 minutes max (Vercel Pro plan limit)

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    console.log('[Sync API] Starting sync triggered from API');
    
    // Run the sync (this may take several minutes)
    const result = await runSync();
    
    if (result.success) {
    return NextResponse.json({
      success: true,
        message: `Sync completed successfully. Processed ${result.totalOrders} orders, ${result.totalItems} items.`,
      data: {
          syncLogId: result.syncLogId,
          totalOrders: result.totalOrders,
          totalItems: result.totalItems,
          totalErrors: result.totalErrors,
          summaries: result.summaries,
        timestamp: new Date().toISOString(),
      },
    });
    } else {
      return NextResponse.json(
        {
          success: false,
          error: result.error || 'Sync failed',
          data: {
            syncLogId: result.syncLogId,
            totalOrders: result.totalOrders,
            totalItems: result.totalItems,
            totalErrors: result.totalErrors,
            summaries: result.summaries,
          },
        },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('[Sync API] Error triggering sync:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to trigger sync',
        details: error instanceof Error ? error.stack : undefined,
      },
      { status: 500 }
    );
  }
}

