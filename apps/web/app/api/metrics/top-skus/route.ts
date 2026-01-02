/**
 * Top SKUs API Route
 * GET /api/metrics/top-skus - Get top selling SKUs by revenue and units
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.string().transform(Number).default('20'),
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
        oi.normalized_sku as sku,
        SUM(oi.quantity) as units_sold,
        SUM(oi.line_total) as revenue,
        COUNT(DISTINCT o.id) as orders
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
        AND oi.normalized_sku IS NOT NULL
        AND oi.normalized_sku != ''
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

    sql += ` GROUP BY oi.normalized_sku ORDER BY units_sold DESC LIMIT $${paramIndex}`;
    queryParams.push(params.limit);

    const topSkus = await query<{
      sku: string;
      units_sold: string;
      revenue: string;
      orders: string;
    }>(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: topSkus.map(row => ({
        sku: row.sku,
        unitsSold: parseInt(row.units_sold),
        revenue: parseFloat(row.revenue),
        orders: parseInt(row.orders),
      })),
    });
  } catch (error) {
    console.error('Error fetching top SKUs:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch top SKUs',
      },
      { status: 500 }
    );
  }
}

