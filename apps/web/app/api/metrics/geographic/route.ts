/**
 * Geographic Metrics API Route
 * GET /api/metrics/geographic - Get sales breakdown by country and state
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../../middleware';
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
        COALESCE(o.shipping_country, 'Unknown') as country,
        COALESCE(o.shipping_state, 'Unknown') as state,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(o.total_gross), 0) as revenue
      FROM orders o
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

    sql += ` GROUP BY o.shipping_country, o.shipping_state ORDER BY revenue DESC LIMIT 100`;

    const geographic = await query<{
      country: string;
      state: string;
      orders: string;
      revenue: string;
    }>(sql, queryParams);

    // Group by country
    const byCountry = geographic.reduce((acc, row) => {
      const country = row.country || 'Unknown';
      if (!acc[country]) {
        acc[country] = { orders: 0, revenue: 0 };
      }
      acc[country].orders += parseInt(row.orders);
      acc[country].revenue += parseFloat(row.revenue);
      return acc;
    }, {} as Record<string, { orders: number; revenue: number }>);

    return NextResponse.json({
      success: true,
      data: {
        byCountry: Object.entries(byCountry).map(([country, data]) => ({
          country,
          orders: data.orders,
          revenue: data.revenue,
        })),
        byState: geographic.map(row => ({
          country: row.country || 'Unknown',
          state: row.state || 'Unknown',
          orders: parseInt(row.orders),
          revenue: parseFloat(row.revenue),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching geographic metrics:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch geographic metrics',
      },
      { status: 500 }
    );
  }
}

