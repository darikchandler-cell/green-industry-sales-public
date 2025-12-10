/**
 * Metrics Summary API Route
 * GET /api/metrics/summary - Get combined sales summary (regular + custom orders)
 * 
 * Performance: Cached for 30 seconds to reduce database load
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../../middleware';
import { z } from 'zod';
import {
  calculateRevenue,
  calculateCOGSAndGrossProfit,
  getOrderCount,
  getUnitsSold,
} from '@/lib/metrics-calculations';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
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


export async function GET(request: NextRequest) {
  // Protect API route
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

    if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
      return NextResponse.json(
        { success: false, error: 'Invalid date format. Use YYYY-MM-DD' },
        { status: 400 }
      );
    }

    // Use standardized calculation functions for consistency (with org filtering)
    const [revenueMetrics, cogsMetrics, orderCount, unitsSold] = await Promise.all([
      calculateRevenue(fromDate, toDate, organizationId),
      calculateCOGSAndGrossProfit(fromDate, toDate, organizationId),
      getOrderCount(fromDate, toDate, organizationId),
      getUnitsSold(fromDate, toDate, organizationId),
    ]);

    // Get additional order-level metrics (tax, shipping, discount) - with org filter
    const orderMetrics = await query<{
      tax: string;
      shipping: string;
      discount: string;
      shipping_profit: string;
    }>(
      `SELECT
        COALESCE(SUM(o.total_tax), 0) as tax,
        COALESCE(SUM(o.total_shipping), 0) as shipping,
        COALESCE(SUM(o.total_discount), 0) as discount,
        COALESCE(SUM(o.shipping_profit), 0) as shipping_profit
      FROM orders o
      INNER JOIN stores s ON s.id = o.store_id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
        AND s.organization_id = $3`,
      [fromDate, toDate, organizationId]
    );

    const orderMeta = orderMetrics[0] || { tax: '0', shipping: '0', discount: '0', shipping_profit: '0' };

    // Calculate total gross profit: regular gross profit + custom revenue (custom orders have no COGS)
    const grossProfit = cogsMetrics.grossProfit + revenueMetrics.customRevenue;

    return NextResponse.json({
      success: true,
      data: {
        from: params.from,
        to: params.to,
        revenue: revenueMetrics.totalRevenue,
        grossProfit,
        unitsSold,
        orders: orderCount.totalOrders,
        regularOrders: orderCount.regularOrders,
        customOrders: orderCount.customOrders,
        regularRevenue: revenueMetrics.regularRevenue,
        customRevenue: revenueMetrics.customRevenue,
      },
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch (error) {
    console.error('Error fetching summary:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'from and to query parameters are required (YYYY-MM-DD format)' },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch summary',
      },
      { status: 500 }
    );
  }
}

