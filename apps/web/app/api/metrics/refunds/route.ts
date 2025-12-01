/**
 * Refund Analysis API Route
 * GET /api/metrics/refunds - Get refund and order fulfillment analysis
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

    // Get order status breakdown with refunds
    const statusBreakdown = await query<{
      status: string;
      orders: string;
      revenue: string;
    }>(
      `SELECT
        o.status,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(oi.line_total), 0) as revenue
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
      GROUP BY o.status
      ORDER BY orders DESC`,
      [fromDate, toDate]
    );

    // Get successful vs refunded orders
    const fulfillment = await query<{
      successful_orders: string;
      successful_revenue: string;
      refunded_orders: string;
      refunded_revenue: string;
      pending_orders: string;
      pending_revenue: string;
    }>(
      `SELECT
        COUNT(DISTINCT CASE 
          WHEN o.status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid') 
          THEN o.id 
        END) as successful_orders,
        COALESCE(SUM(CASE 
          WHEN o.status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid') 
          THEN oi.line_total 
          ELSE 0 
        END), 0) as successful_revenue,
        COUNT(DISTINCT CASE 
          WHEN o.status IN ('refunded', 'refund', 'cancelled', 'canceled', 'returned') 
          THEN o.id 
        END) as refunded_orders,
        COALESCE(SUM(CASE 
          WHEN o.status IN ('refunded', 'refund', 'cancelled', 'canceled', 'returned') 
          THEN oi.line_total 
          ELSE 0 
        END), 0) as refunded_revenue,
        COUNT(DISTINCT CASE 
          WHEN o.status NOT IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid', 'refunded', 'refund', 'cancelled', 'canceled', 'returned', 'failed', 'draft')
          THEN o.id 
        END) as pending_orders,
        COALESCE(SUM(CASE 
          WHEN o.status NOT IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid', 'refunded', 'refund', 'cancelled', 'canceled', 'returned', 'failed', 'draft')
          THEN oi.line_total 
          ELSE 0 
        END), 0) as pending_revenue
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2`,
      [fromDate, toDate]
    );

    const row = fulfillment[0] || {};
    const successfulOrders = parseInt(row.successful_orders || '0');
    const successfulRevenue = parseFloat(row.successful_revenue || '0');
    const refundedOrders = parseInt(row.refunded_orders || '0');
    const refundedRevenue = parseFloat(row.refunded_revenue || '0');
    const pendingOrders = parseInt(row.pending_orders || '0');
    const pendingRevenue = parseFloat(row.pending_revenue || '0');
    const totalOrders = successfulOrders + refundedOrders + pendingOrders;
    const refundRate = totalOrders > 0 ? (refundedOrders / totalOrders) * 100 : 0;
    const fulfillmentRate = totalOrders > 0 ? (successfulOrders / totalOrders) * 100 : 0;

    return NextResponse.json({
      success: true,
      data: {
        summary: {
          totalOrders,
          successfulOrders,
          successfulRevenue,
          refundedOrders,
          refundedRevenue,
          pendingOrders,
          pendingRevenue,
          refundRate,
          fulfillmentRate,
        },
        byStatus: statusBreakdown.map(s => ({
          status: s.status,
          orders: parseInt(s.orders),
          revenue: parseFloat(s.revenue),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching refund analysis:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch refund analysis',
      },
      { status: 500 }
    );
  }
}

