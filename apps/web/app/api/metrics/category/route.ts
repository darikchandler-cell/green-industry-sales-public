/**
 * Category Sales API Route
 * GET /api/metrics/category - Get sales metrics aggregated by category
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
  limit: z.string().transform(Number).optional(),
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

    let sql = `
      SELECT
        COALESCE(sc.category, 'Uncategorized') as category,
        SUM(oi.line_total) as revenue,
        SUM(oi.quantity) as units_sold,
        SUM(oi.line_total) - SUM(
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
        ) as gross_profit,
        SUM(COALESCE(o.shipping_profit, 0)) / NULLIF(COUNT(DISTINCT o.id), 0) as shipping_profit,
        COUNT(DISTINCT o.id) as order_count
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
      WHERE o.placed_at >= $1
        AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
      GROUP BY COALESCE(sc.category, 'Uncategorized')
      ORDER BY revenue DESC
    `;

    const queryParams: unknown[] = [fromDate, toDate];

    if (params.limit) {
      sql += ` LIMIT $3`;
      queryParams.push(params.limit);
    }

    const categorySales = await query<{
      category: string;
      revenue: string;
      units_sold: string;
      gross_profit: string;
      shipping_profit: string | null;
      order_count: string;
    }>(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: categorySales.map(row => {
        const revenue = parseFloat(row.revenue || '0');
        const grossProfit = parseFloat(row.gross_profit || '0');
        const shippingProfit = parseFloat(row.shipping_profit || '0');
        const marginDollars = grossProfit + shippingProfit;
        const marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;

        return {
          category: row.category,
          revenue,
          unitsSold: parseInt(row.units_sold || '0'),
          grossProfit,
          marginDollars,
          marginPercent,
          orderCount: parseInt(row.order_count || '0'),
        };
      }),
    });
  } catch (error) {
    console.error('Error fetching category sales:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch category sales',
      },
      { status: 500 }
    );
  }
}

