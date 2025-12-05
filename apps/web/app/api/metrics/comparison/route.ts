/**
 * Comparison Metrics API Route
 * GET /api/metrics/comparison - Get period comparisons (WoW, MoM, YoY)
 * 
 * Performance: Cached for 30 seconds to reduce database load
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

// Helper to safely query optional tables
async function safeQuery<T>(sql: string, params: unknown[]): Promise<T[]> {
  try {
    return await query<T>(sql, params);
  } catch (error) {
    console.warn('Optional query failed (table may not exist):', error);
    return [];
  }
}

async function getMetrics(from: Date, to: Date) {
  // Main metrics query using sku_price_history for COGS
  const metrics = await query<{
    revenue: string;
    orders: string;
    units_sold: string;
    cogs: string;
    platform_fees: string;
    payment_processing_fees: string;
    monthly_operational_costs: string;
  }>(
    `WITH item_cogs AS (
      SELECT 
        oi.id as item_id,
        oi.order_id,
        oi.line_total,
        oi.quantity,
        COALESCE(MIN(sph.cost_of_goods), 0) as unit_cogs
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      LEFT JOIN sku_price_history sph ON sph.normalized_sku = oi.normalized_sku
        AND sph.effective_from <= o.placed_at
        AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
        AND sph.cost_of_goods IS NOT NULL
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      GROUP BY oi.id, oi.order_id, oi.line_total, oi.quantity
    )
    SELECT
      COALESCE(SUM(ic.line_total), 0) as revenue,
      COUNT(DISTINCT ic.order_id) as orders,
      COALESCE(SUM(ic.quantity), 0) as units_sold,
      COALESCE(SUM(ic.unit_cogs * ic.quantity), 0) as cogs,
      COALESCE((
        SELECT SUM(
          CASE 
            WHEN s.platform IN ('walmart', 'amazon') THEN oi.line_total * 0.15
            ELSE 0
          END
        )
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        JOIN stores s ON s.id = o.store_id
        WHERE o.placed_at >= $1 AND o.placed_at <= $2
          AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ), 0) as platform_fees,
      COALESCE((
        SELECT SUM(COALESCE(o.payment_processing_fee, 0))
        FROM orders o
        WHERE o.placed_at >= $1 AND o.placed_at <= $2
          AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ), 0) as payment_processing_fees,
      COALESCE((
        SELECT SUM(amount)
        FROM monthly_operational_costs
        WHERE month >= DATE_TRUNC('month', $1::date) AND month <= DATE_TRUNC('month', $2::date) + INTERVAL '1 month' - INTERVAL '1 day'
      ), 0) as monthly_operational_costs
    FROM item_cogs ic`,
    [from, to]
  );

  // Try to get custom orders revenue (optional table)
  const customResult = await safeQuery<{ total: string }>(
    `SELECT COALESCE(SUM(total_customer_paid), 0) as total
     FROM custom_orders
     WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'`,
    [from, to]
  );

  const row = metrics[0] || {};
  const revenue = parseFloat(row.revenue || '0');
  const cogs = parseFloat(row.cogs || '0');
  const customRevenue = parseFloat(customResult[0]?.total || '0');
  const totalRevenue = revenue + customRevenue; // Total revenue includes custom orders
  const grossProfit = revenue - cogs; // Gross profit from regular orders only
  const platformFees = parseFloat(row.platform_fees || '0');
  const paymentProcessingFees = parseFloat(row.payment_processing_fees || '0');
  const monthlyOperationalCosts = parseFloat(row.monthly_operational_costs || '0');
  // Net profit after platform fees, payment processing fees, monthly costs + custom orders (no COGS)
  const netProfit = grossProfit - platformFees - paymentProcessingFees - monthlyOperationalCosts + customRevenue;

  return {
    revenue: totalRevenue,
    orders: parseInt(row.orders || '0'),
    unitsSold: parseInt(row.units_sold || '0'),
    grossProfit: grossProfit + customRevenue, // Gross profit includes custom orders (100% margin)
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
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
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

