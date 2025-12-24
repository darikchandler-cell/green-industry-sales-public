/**
 * Category Sales API Route
 * GET /api/metrics/category - Get sales metrics aggregated by category
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { safeParseFloat, safeParseInt } from '@/lib/utils/safeNumberParsing';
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
        get_normalized_category(sc.category) as category,
        SUM(oi.line_total) as revenue,
        SUM(oi.quantity) as units_sold,
        SUM(oi.line_total) - SUM(
          get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
        ) as gross_profit,
        SUM(COALESCE(o.shipping_profit, 0)) as shipping_profit,
        -- Platform fees: 15% for Amazon/Walmart
        SUM(CASE WHEN s.platform IN ('amazon', 'walmart') THEN oi.line_total * 0.15 ELSE 0 END) as platform_fees,
        -- Payment processing fees
        SUM(COALESCE(o.payment_processing_fee, 0)) as payment_processing_fees,
        -- Return costs
        SUM(COALESCE(o.return_cost, 0)) as return_cost,
        COUNT(DISTINCT o.id) as order_count
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN stores s ON s.id = o.store_id
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
      WHERE o.placed_at >= $1
        AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      GROUP BY get_normalized_category(sc.category)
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
      platform_fees: string;
      payment_processing_fees: string;
      return_cost: string;
      order_count: string;
    }>(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: categorySales.map(row => {
        const revenue = safeParseFloat(row.revenue, 0);
        const grossProfit = safeParseFloat(row.gross_profit, 0);
        const shippingProfit = safeParseFloat(row.shipping_profit, 0);
        const platformFees = safeParseFloat(row.platform_fees, 0);
        const paymentProcessingFees = safeParseFloat(row.payment_processing_fees, 0);
        const returnCost = safeParseFloat(row.return_cost, 0);
        
        // Margin = grossProfit + shippingProfit - returnCost - platformFees - paymentProcessingFees
        const marginDollars = grossProfit + shippingProfit - returnCost - platformFees - paymentProcessingFees;
        const marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;

        return {
          category: row.category,
          revenue,
          unitsSold: safeParseInt(row.units_sold, 0),
          grossProfit,
          marginDollars,
          marginPercent,
          orderCount: safeParseInt(row.order_count, 0),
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

