/**
 * Sync Log Details API Route
 * GET /api/sync-log/[id]/details - Get parsed details for a sync log entry
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../../middleware';
import { parseMetadata, extractMetadataFields } from '@/lib/utils/metadata-parser';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const logId = parseInt(params.id);
    if (isNaN(logId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid log ID' },
        { status: 400 }
      );
    }

    const log = await query<{
      id: number;
      run_type: string;
      started_at: Date;
      finished_at: Date | null;
      status: string;
      details: string | null;
    }>(
      `SELECT
        id, run_type, started_at, finished_at, status, details
      FROM sync_log
      WHERE id = $1`,
      [logId]
    );

    if (log.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Sync log not found' },
        { status: 404 }
      );
    }

    const logData = log[0];
    const parsedDetails = parseMetadata(logData.details);
    const fields = extractMetadataFields(parsedDetails);

    return NextResponse.json({
      success: true,
      data: {
        logId: logData.id,
        runType: logData.run_type,
        startedAt: logData.started_at,
        finishedAt: logData.finished_at,
        status: logData.status,
        details: parsedDetails,
        fields,
        rawDetails: logData.details,
      },
    });
  } catch (error) {
    console.error('Error fetching sync log details:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch sync log details',
      },
      { status: 500 }
    );
  }
}

