/**
 * Trends API Route
 * GET /api/metrics/trends - Get time series trends (daily, weekly, monthly)
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
  granularity: z.enum(['day', 'week', 'month']).default('day'),
  storeId: z.string().optional(), // Add storeId filtering
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Get session with organization
    const session = await getSessionWithOrg();
    if (!session?.user?.organizationId) {
      return NextResponse.json(
        { success: false, error: 'No organization found for user' },
        { status: 403 }
      );
    }
    const organizationId = session.user.organizationId;

    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    const fromDate = new Date(params.from);
    const toDate = new Date(params.to);
    toDate.setUTCHours(23, 59, 59, 999);

    let dateTrunc = 'day';
    if (params.granularity === 'week') {
      dateTrunc = 'week';
    } else if (params.granularity === 'month') {
      dateTrunc = 'month';
    }

    // Build store filter if present
    let storeFilter = '';
    const queryParams: unknown[] = [fromDate, toDate, dateTrunc, organizationId];
    let paramIndex = 5;

    if (params.storeId) {
      storeFilter = ` AND o.store_id = $${paramIndex}`;
      queryParams.push(parseInt(params.storeId));
      paramIndex++;
    }

    const trends = await query<{
      period: string;
      revenue: string;
      orders: string;
      units_sold: string;
      gross_profit: string;
    }>(
      `SELECT
        date_trunc($3, o.placed_at)::date as period,
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(oi.quantity), 0) as units_sold,
        COALESCE(SUM(oi.line_total) - SUM(
          get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
        ), 0) as gross_profit
      FROM orders o
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN stores s ON s.id = o.store_id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
        AND s.organization_id = $4
        ${storeFilter}
      GROUP BY period
      ORDER BY period ASC`,
      queryParams
    );

    // Get custom orders by period (filtered by organization)
    let customTrends: { period: string; revenue: string; orders: string; }[] = [];
    
    // Only include custom orders if NO store filter is applied
    if (!params.storeId) {
      customTrends = await query<{
        period: string;
        revenue: string;
        orders: string;
      }>(
        `SELECT
          date_trunc($3, placed_at)::date as period,
          COALESCE(SUM(total_customer_paid), 0) as revenue,
          COUNT(*) as orders
        FROM custom_orders
        WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'
          AND organization_id = $4
        GROUP BY period
        ORDER BY period ASC`,
        [fromDate, toDate, dateTrunc, organizationId]
      );
    }

    // Merge regular and custom orders
    const customMap = new Map(customTrends.map(t => [t.period, t]));
    const merged = trends.map(t => {
      const custom = customMap.get(t.period);
      return {
        period: t.period,
        revenue: parseFloat(t.revenue) + (custom ? parseFloat(custom.revenue) : 0),
        orders: parseInt(t.orders) + (custom ? parseInt(custom.orders) : 0),
        unitsSold: parseInt(t.units_sold),
        grossProfit: parseFloat(t.gross_profit) + (custom ? parseFloat(custom.revenue) : 0),
      };
    });

    return NextResponse.json({
      success: true,
      data: merged,
    });
  } catch (error) {
    console.error('Error fetching trends:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch trends',
      },
      { status: 500 }
    );
  }
}
