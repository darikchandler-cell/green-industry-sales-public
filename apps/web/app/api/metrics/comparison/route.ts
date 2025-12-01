/**
 * Comparison Metrics API Route
 * GET /api/metrics/comparison - Get period comparisons (WoW, MoM, YoY)
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
  compareFrom: z.string(),
  compareTo: z.string(),
});

async function getMetrics(from: Date, to: Date) {
  const metrics = await query<{
    revenue: string;
    orders: string;
    units_sold: string;
    gross_profit: string;
    custom_revenue: string;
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
      COALESCE((
        SELECT SUM(total_customer_paid)
        FROM custom_orders
        WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'
      ), 0) as custom_revenue
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.placed_at >= $1 AND o.placed_at <= $2
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')`,
    [from, to]
  );

  const row = metrics[0] || {};
  const revenue = parseFloat(row.revenue || '0');
  const customRevenue = parseFloat(row.custom_revenue || '0');
  const totalRevenue = revenue + customRevenue;

  return {
    revenue: totalRevenue,
    orders: parseInt(row.orders || '0'),
    unitsSold: parseInt(row.units_sold || '0'),
    grossProfit: parseFloat(row.gross_profit || '0') + customRevenue,
  };
}

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    const fromDate = new Date(params.from);
    const toDate = new Date(params.to);
    toDate.setHours(23, 59, 59, 999);

    const compareFromDate = new Date(params.compareFrom);
    const compareToDate = new Date(params.compareTo);
    compareToDate.setHours(23, 59, 59, 999);

    const [current, prior] = await Promise.all([
      getMetrics(fromDate, toDate),
      getMetrics(compareFromDate, compareToDate),
    ]);

    const calculateChange = (current: number, prior: number) => {
      const change = current - prior;
      const percent = prior > 0 ? (change / prior) * 100 : (current > 0 ? 100 : 0);
      return { change, percent };
    };

    return NextResponse.json({
      success: true,
      data: {
        current,
        prior,
        changes: {
          revenue: calculateChange(current.revenue, prior.revenue),
          orders: calculateChange(current.orders, prior.orders),
          unitsSold: calculateChange(current.unitsSold, prior.unitsSold),
          grossProfit: calculateChange(current.grossProfit, prior.grossProfit),
        },
      },
    });
  } catch (error) {
    console.error('Error fetching comparison metrics:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch comparison metrics',
      },
      { status: 500 }
    );
  }
}

