/**
 * Custom Orders Metrics API Route
 * GET /api/metrics/custom-orders - Get custom orders metrics (by type, status)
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
        order_type as "orderType",
        status,
        COUNT(*) as count,
        COALESCE(SUM(total_customer_paid), 0) as revenue
      FROM custom_orders
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.from) {
      sql += ` AND placed_at >= $${paramIndex}`;
      queryParams.push(new Date(params.from));
      paramIndex++;
    }

    if (params.to) {
      // Set to end of day (23:59:59.999) to include the full day
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      sql += ` AND placed_at <= $${paramIndex}`;
      queryParams.push(toDate);
      paramIndex++;
    }

    sql += ` GROUP BY order_type, status ORDER BY order_type, status`;

    const metrics = await query<{
      orderType: string;
      status: string;
      count: string;
      revenue: string;
    }>(sql, queryParams);

    // Group by type
    const byType = metrics.reduce((acc, m) => {
      if (!acc[m.orderType]) {
        acc[m.orderType] = { count: 0, revenue: 0 };
      }
      acc[m.orderType].count += parseInt(m.count);
      acc[m.orderType].revenue += parseFloat(m.revenue);
      return acc;
    }, {} as Record<string, { count: number; revenue: number }>);

    // Group by status
    const byStatus = metrics.reduce((acc, m) => {
      if (!acc[m.status]) {
        acc[m.status] = { count: 0, revenue: 0 };
      }
      acc[m.status].count += parseInt(m.count);
      acc[m.status].revenue += parseFloat(m.revenue);
      return acc;
    }, {} as Record<string, { count: number; revenue: number }>);

    return NextResponse.json({
      success: true,
      data: {
        byType,
        byStatus,
        details: metrics.map(m => ({
          orderType: m.orderType,
          status: m.status,
          count: parseInt(m.count),
          revenue: parseFloat(m.revenue),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching custom orders metrics:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch custom orders metrics',
      },
      { status: 500 }
    );
  }
}

