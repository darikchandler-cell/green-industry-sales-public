/**
 * Store Metrics API Route
 * GET /api/stores/[id]/metrics - Get detailed metrics for a specific store
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const storeId = parseInt(params.id);
    if (isNaN(storeId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid store ID' },
        { status: 400 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const queryParams = querySchema.parse(Object.fromEntries(searchParams));

    // Get store info
    const store = await query<{
      id: number;
      code: string;
      name: string;
      platform: string;
      is_active: boolean;
    }>(
      `SELECT id, code, name, platform, is_active
      FROM stores
      WHERE id = $1`,
      [storeId]
    );

    if (store.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Store not found' },
        { status: 404 }
      );
    }

    let dateFilter = '';
    const metricsParams: unknown[] = [storeId];
    if (queryParams.from && queryParams.to) {
      const fromDate = new Date(queryParams.from);
      const toDate = new Date(queryParams.to);
      toDate.setHours(23, 59, 59, 999);
      dateFilter = 'AND o.placed_at >= $2 AND o.placed_at <= $3';
      metricsParams.push(fromDate, toDate);
    }

    // Get store metrics
    const metrics = await query<{
      revenue: string;
      orders: string;
      units_sold: string;
      gross_profit: string;
      avg_order_value: string;
    }>(
      `SELECT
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
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.store_id = $1
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
        ${dateFilter}`,
      metricsParams
    );

    // Get top SKUs for this store
    const topSkus = await query<{
      normalized_sku: string;
      title: string | null;
      revenue: string;
      units_sold: string;
    }>(
      `SELECT
        oi.normalized_sku,
        MAX(sc.title) as title,
        SUM(oi.line_total) as revenue,
        SUM(oi.quantity) as units_sold
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
      WHERE o.store_id = $1
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
        ${dateFilter}
      GROUP BY oi.normalized_sku
      ORDER BY revenue DESC
      LIMIT 10`,
      metricsParams
    );

    const row = metrics[0] || {};
    const revenue = parseFloat(row.revenue || '0');
    const grossProfit = parseFloat(row.gross_profit || '0');
    const marginPercent = revenue > 0 ? (grossProfit / revenue) * 100 : 0;

    return NextResponse.json({
      success: true,
      data: {
        store: {
          id: store[0].id,
          code: store[0].code,
          name: store[0].name,
          platform: store[0].platform,
          isActive: store[0].is_active,
        },
        metrics: {
          revenue,
          orders: parseInt(row.orders || '0'),
          unitsSold: parseInt(row.units_sold || '0'),
          grossProfit,
          marginPercent,
          avgOrderValue: parseFloat(row.avg_order_value || '0'),
        },
        topSkus: topSkus.map(s => ({
          sku: s.normalized_sku,
          title: s.title,
          revenue: parseFloat(s.revenue),
          unitsSold: parseInt(s.units_sold),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching store metrics:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch store metrics',
      },
      { status: 500 }
    );
  }
}

