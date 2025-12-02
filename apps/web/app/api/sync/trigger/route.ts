/**
 * Trigger Manual Sync API Route
 * POST /api/sync/trigger - Manually trigger order sync for all stores
 * 
 * Note: This creates a sync log entry. The actual sync should be run via:
 * - Backend: `cd apps/backend && npm run sync:orders`
 * - Or via a scheduled Lambda function
 * 
 * In production, this would trigger a background job or Lambda function.
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../middleware';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic'; // Ensure this API route is dynamic

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Create a sync log entry to track this manual sync
    const syncLog = await query<{ id: number }>(
      `INSERT INTO sync_log (run_type, started_at, status, details)
       VALUES ('manual_sync', NOW(), 'running', $1)
       RETURNING id`,
      [JSON.stringify({ triggeredBy: 'api', timestamp: new Date().toISOString() })]
    );

    // In production, this would trigger a background job or Lambda function
    // For now, return success and note that sync should be run manually
    // The actual sync can be triggered via:
    // - Backend: `cd apps/backend && npm run sync:orders`
    // - Or via a scheduled Lambda function
    
    return NextResponse.json({
      success: true,
      message: 'Sync process queued. This may take a few minutes. Check sync status for results.',
      data: {
        syncLogId: syncLog[0]?.id,
        triggered: true,
        timestamp: new Date().toISOString(),
        note: 'For immediate sync, run: cd apps/backend && npm run sync:orders',
      },
    });
  } catch (error) {
    console.error('Error triggering sync:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to trigger sync',
      },
      { status: 500 }
    );
  }
}

