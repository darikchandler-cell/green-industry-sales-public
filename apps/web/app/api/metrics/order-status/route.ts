/**
 * Order Status Metrics API Route
 * GET /api/metrics/order-status - Get sales breakdown by order status
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    let sql = `
      SELECT
        COALESCE(o.status, 'unknown') as status,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(oi.line_total), 0) as revenue
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.from) {
      sql += ` AND o.placed_at >= $${paramIndex}`;
      queryParams.push(new Date(params.from));
      paramIndex++;
    }

    if (params.to) {
      // Set to end of day (23:59:59.999) to include the full day
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      sql += ` AND o.placed_at <= $${paramIndex}`;
      queryParams.push(toDate);
      paramIndex++;
    }

    sql += ` GROUP BY o.status ORDER BY revenue DESC`;

    const statusBreakdown = await query<{
      status: string;
      orders: string;
      revenue: string;
    }>(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: statusBreakdown.map(row => ({
        status: row.status,
        orders: parseInt(row.orders),
        revenue: parseFloat(row.revenue),
      })),
    });
  } catch (error) {
    console.error('Error fetching order status metrics:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch order status metrics',
      },
      { status: 500 }
    );
  }
}

