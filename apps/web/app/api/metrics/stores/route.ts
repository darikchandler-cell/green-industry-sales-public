/**
 * Store Metrics API Route
 * GET /api/metrics/stores - Get per-store breakdown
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
        s.id,
        s.code as "storeCode",
        s.name as "storeName",
        s.platform,
        SUM(oi.line_total) as revenue,
        COUNT(DISTINCT o.id) as orders,
        SUM(oi.quantity) as units
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      JOIN order_items oi ON oi.order_id = o.id
      WHERE s.is_active = TRUE
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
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

    sql += ` GROUP BY s.id, s.code, s.name, s.platform HAVING SUM(oi.line_total) > 0 ORDER BY revenue DESC`;

    const stores = await query<{
      id: number;
      storeCode: string;
      storeName: string;
      platform: string;
      revenue: string;
      orders: string;
      units: string;
    }>(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: stores.map(store => ({
        id: store.id,
        storeCode: store.storeCode,
        storeName: store.storeName,
        platform: store.platform,
        revenue: parseFloat(store.revenue || '0'),
        orders: parseInt(store.orders || '0'),
        unitsSold: parseInt(store.units || '0'),
      })),
    });
  } catch (error) {
    console.error('Error fetching store metrics:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch store metrics',
      },
      { status: 500 }
    );
  }
}

