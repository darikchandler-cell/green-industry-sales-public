/**
 * Sync Status API Route
 * GET /api/metrics/sync-status - Get sync status and health monitoring
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Get recent sync logs
    const recentSyncs = await query<{
      id: number;
      run_type: string;
      started_at: Date;
      finished_at: Date | null;
      status: string;
      details: any;
    }>(
      `SELECT
        id, run_type, started_at, finished_at, status, details
      FROM sync_log
      ORDER BY started_at DESC
      LIMIT 20`,
      []
    );

    // Get sync checkpoints (last sync per store)
    const checkpoints = await query<{
      store_id: number;
      store_code: string;
      store_name: string;
      platform: string;
      last_synced_at: Date;
    }>(
      `SELECT
        sc.store_id,
        s.code as store_code,
        s.name as store_name,
        s.platform,
        sc.last_synced_at
      FROM sync_checkpoint sc
      JOIN stores s ON s.id = sc.store_id
      WHERE s.is_active = TRUE
      ORDER BY sc.last_synced_at DESC`,
      []
    );

    // Get sync health stats
    const healthStats = await query<{
      total_syncs: string;
      successful_syncs: string;
      failed_syncs: string;
      avg_duration_seconds: string;
    }>(
      `SELECT
        COUNT(*) as total_syncs,
        COUNT(*) FILTER (WHERE status = 'success') as successful_syncs,
        COUNT(*) FILTER (WHERE status = 'failed') as failed_syncs,
        COALESCE(AVG(EXTRACT(EPOCH FROM (finished_at - started_at))), 0) as avg_duration_seconds
      FROM sync_log
      WHERE started_at >= NOW() - INTERVAL '30 days'`,
      []
    );

    const stats = healthStats[0] || {};
    const totalSyncs = parseInt(stats.total_syncs || '0');
    const successfulSyncs = parseInt(stats.successful_syncs || '0');
    const failedSyncs = parseInt(stats.failed_syncs || '0');
    const successRate = totalSyncs > 0 ? (successfulSyncs / totalSyncs) * 100 : 0;

    return NextResponse.json({
      success: true,
      data: {
        health: {
          totalSyncs,
          successfulSyncs,
          failedSyncs,
          successRate,
          avgDurationSeconds: parseFloat(stats.avg_duration_seconds || '0'),
        },
        recentSyncs: recentSyncs.map(s => ({
          id: s.id,
          runType: s.run_type,
          startedAt: s.started_at,
          finishedAt: s.finished_at,
          status: s.status,
          duration: s.finished_at 
            ? Math.round((new Date(s.finished_at).getTime() - new Date(s.started_at).getTime()) / 1000)
            : null,
          details: s.details,
        })),
        checkpoints: checkpoints.map(c => ({
          storeId: c.store_id,
          storeCode: c.store_code,
          storeName: c.store_name,
          platform: c.platform,
          lastSyncedAt: c.last_synced_at,
          hoursSinceSync: Math.round(
            (Date.now() - new Date(c.last_synced_at).getTime()) / (1000 * 60 * 60)
          ),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching sync status:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch sync status',
      },
      { status: 500 }
    );
  }
}

