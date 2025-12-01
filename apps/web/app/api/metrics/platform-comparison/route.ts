/**
 * Platform Comparison API Route
 * GET /api/metrics/platform-comparison - Get platform/store performance comparison
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    const fromDate = new Date(params.from);
    const toDate = new Date(params.to);
    toDate.setHours(23, 59, 59, 999);

    // Platform-level comparison
    const platformMetrics = await query<{
      platform: string;
      stores: string;
      revenue: string;
      orders: string;
      units_sold: string;
      avg_order_value: string;
    }>(
      `SELECT
        s.platform,
        COUNT(DISTINCT s.id) as stores,
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(oi.quantity), 0) as units_sold,
        CASE 
          WHEN COUNT(DISTINCT o.id) > 0 
          THEN COALESCE(SUM(oi.line_total), 0) / COUNT(DISTINCT o.id)
          ELSE 0
        END as avg_order_value
      FROM stores s
      LEFT JOIN orders o ON o.store_id = s.id AND o.placed_at >= $1 AND o.placed_at <= $2
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE s.is_active = TRUE
      GROUP BY s.platform
      ORDER BY revenue DESC`,
      [fromDate, toDate]
    );

    // Store-level comparison with profitability
    const storeMetrics = await query<{
      store_id: number;
      store_code: string;
      store_name: string;
      platform: string;
      revenue: string;
      orders: string;
      units_sold: string;
      gross_profit: string;
      avg_order_value: string;
    }>(
      `SELECT
        s.id as store_id,
        s.code as store_code,
        s.name as store_name,
        s.platform,
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(oi.quantity), 0) as units_sold,
        COALESCE(SUM(oi.line_total) - SUM(
          COALESCE(
            (
              SELECT sph.cost_of_goods
              FROM sku_price_history sph
              WHERE sph.normalized_sku = oi.normalized_sku
                AND sph.effective_from <= o.placed_at
                AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
              ORDER BY sph.effective_from DESC
              LIMIT 1
            ),
            0
          ) * oi.quantity
        ), 0) as gross_profit,
        CASE 
          WHEN COUNT(DISTINCT o.id) > 0 
          THEN COALESCE(SUM(oi.line_total), 0) / COUNT(DISTINCT o.id)
          ELSE 0
        END as avg_order_value
      FROM stores s
      LEFT JOIN orders o ON o.store_id = s.id AND o.placed_at >= $1 AND o.placed_at <= $2
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE s.is_active = TRUE
      GROUP BY s.id, s.code, s.name, s.platform
      ORDER BY revenue DESC`,
      [fromDate, toDate]
    );

    return NextResponse.json({
      success: true,
      data: {
        byPlatform: platformMetrics.map(p => ({
          platform: p.platform,
          stores: parseInt(p.stores),
          revenue: parseFloat(p.revenue),
          orders: parseInt(p.orders),
          unitsSold: parseInt(p.units_sold),
          avgOrderValue: parseFloat(p.avg_order_value),
        })),
        byStore: storeMetrics.map(s => ({
          storeId: s.store_id,
          storeCode: s.store_code,
          storeName: s.store_name,
          platform: s.platform,
          revenue: parseFloat(s.revenue),
          orders: parseInt(s.orders),
          unitsSold: parseInt(s.units_sold),
          grossProfit: parseFloat(s.gross_profit),
          marginPercent: parseFloat(s.revenue) > 0 
            ? (parseFloat(s.gross_profit) / parseFloat(s.revenue)) * 100 
            : 0,
          avgOrderValue: parseFloat(s.avg_order_value),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching platform comparison:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch platform comparison',
      },
      { status: 500 }
    );
  }
}

