/**
 * Logs API Route
 * GET /api/logs - Get sync_log entries with filters
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../middleware';
import { logger } from '@/lib/logger';
import { z } from 'zod';

// Ensure this route uses Node.js runtime (not Edge) for Neon compatibility
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const querySchema = z.object({
  type: z.enum(['nightly_sync', 'summary_email', 'cogs_import']).optional(),
  status: z.enum(['success', 'partial', 'failed']).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.string().transform(Number).default('100'),
  offset: z.string().transform(Number).default('0'),
});

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    if (params.limit > 1000) {
      return NextResponse.json(
        { success: false, error: 'Limit cannot exceed 1000' },
        { status: 400 }
      );
    }

    let sql = `
      SELECT 
        id,
        run_type as "runType",
        started_at as "startedAt",
        finished_at as "finishedAt",
        status,
        details
      FROM sync_log
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.type) {
      sql += ` AND run_type = $${paramIndex}`;
      queryParams.push(params.type);
      paramIndex++;
    }

    if (params.status) {
      sql += ` AND status = $${paramIndex}`;
      queryParams.push(params.status);
      paramIndex++;
    }

    if (params.from) {
      sql += ` AND started_at >= $${paramIndex}`;
      queryParams.push(new Date(params.from));
      paramIndex++;
    }

    if (params.to) {
      sql += ` AND started_at <= $${paramIndex}`;
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      queryParams.push(toDate);
      paramIndex++;
    }

    // Get total count for pagination
    const countSql = sql.replace(
      /SELECT[\s\S]*?FROM/,
      'SELECT COUNT(*) as total FROM'
    );
    const countResult = await query<{ total: string }>(countSql, queryParams);
    const total = parseInt(countResult[0]?.total || '0', 10);

    // Add ordering and pagination
    sql += ` ORDER BY started_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(params.limit, params.offset);

    const logs = await query<{
      id: number;
      runType: 'nightly_sync' | 'summary_email' | 'cogs_import';
      startedAt: Date;
      finishedAt: Date | null;
      status: 'success' | 'partial' | 'failed';
      details: Record<string, unknown> | null;
    }>(sql, queryParams);

    // Format the response
    const formattedLogs = logs.map((log) => ({
      id: log.id,
      runType: log.runType,
      startedAt: log.startedAt.toISOString(),
      finishedAt: log.finishedAt ? log.finishedAt.toISOString() : null,
      status: log.status,
      details: log.details,
      duration: log.finishedAt
        ? Math.round((log.finishedAt.getTime() - log.startedAt.getTime()) / 1000)
        : null, // Duration in seconds
    }));

    return NextResponse.json({
      success: true,
      data: {
        items: formattedLogs,
        total,
        limit: params.limit,
        offset: params.offset,
      },
    });
  } catch (error) {
    logger.error('Error fetching logs', error instanceof Error ? error : undefined, {
      context: 'api.logs',
    });

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch logs',
      },
      { status: 500 }
    );
  }
}


