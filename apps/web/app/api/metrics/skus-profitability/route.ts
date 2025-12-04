/**
 * SKU Profitability API Route
 * GET /api/metrics/skus-profitability - Get top SKUs with profitability metrics
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
  limit: z.string().transform(Number).default('20'),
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

    const skus = await query<{
      normalized_sku: string;
      title: string | null;
      revenue: string;
      units_sold: string;
      cogs: string;
      gross_profit: string;
      orders: string;
    }>(
      `SELECT
        oi.normalized_sku,
        MAX(sc.title) as title,
        SUM(oi.line_total) as revenue,
        SUM(oi.quantity) as units_sold,
        SUM(
          get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
        ) as cogs,
        SUM(oi.line_total) - SUM(
          get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
        ) as gross_profit,
        COUNT(DISTINCT o.id) as orders
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN stores s ON s.id = o.store_id
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      GROUP BY oi.normalized_sku
      ORDER BY revenue DESC
      LIMIT $3`,
      [fromDate, toDate, params.limit]
    );

    // Get platform fees for each SKU
    const platformFeesBySku = await query<{
      normalized_sku: string;
      platform_fees: string;
    }>(
      `SELECT
        oi.normalized_sku,
        COALESCE(SUM(
          CASE 
            WHEN s.platform IN ('walmart', 'amazon') THEN oi.line_total * 0.15
            ELSE 0
          END
        ), 0) as platform_fees
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN stores s ON s.id = o.store_id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      GROUP BY oi.normalized_sku`,
      [fromDate, toDate]
    );

    const feesMap = new Map(platformFeesBySku.map(f => [f.normalized_sku, parseFloat(f.platform_fees || '0')]));

    return NextResponse.json({
      success: true,
      data: skus.map(row => {
        const revenue = parseFloat(row.revenue || '0');
        const cogs = parseFloat(row.cogs || '0');
        const platformFees = feesMap.get(row.normalized_sku) || 0;
        const grossProfit = parseFloat(row.gross_profit || '0');
        // Net profit after platform fees
        const netProfit = grossProfit - platformFees;
        const marginPercent = revenue > 0 ? (netProfit / revenue) * 100 : 0;

        return {
          sku: row.normalized_sku,
          title: row.title,
          revenue,
          unitsSold: parseInt(row.units_sold || '0'),
          cogs,
          platformFees,
          grossProfit,
          netProfit,
          marginPercent,
          orders: parseInt(row.orders || '0'),
          avgPrice: parseInt(row.units_sold || '0') > 0 
            ? revenue / parseInt(row.units_sold || '1')
            : 0,
        };
      }),
    });
  } catch (error) {
    console.error('Error fetching SKU profitability:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch SKU profitability',
      },
      { status: 500 }
    );
  }
}

