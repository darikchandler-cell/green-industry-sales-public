/**
 * Metrics Summary API Route
 * GET /api/metrics/summary - Get combined sales summary (regular + custom orders)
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
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    const fromDate = new Date(params.from);
    // Set toDate to end of day (23:59:59.999) to include the full day
    const toDate = new Date(params.to);
    toDate.setHours(23, 59, 59, 999);

    if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
      return NextResponse.json(
        { success: false, error: 'Invalid date format. Use YYYY-MM-DD' },
        { status: 400 }
      );
    }

    // Get regular orders summary (exclude refunded/cancelled)
    const regularSummary = await query<{
      revenue: string;
      tax: string;
      shipping: string;
      discount: string;
      shipping_profit: string;
      orders: string;
    }>(
      `SELECT
        COALESCE(SUM(total_gross), 0) as revenue,
        COALESCE(SUM(total_tax), 0) as tax,
        COALESCE(SUM(total_shipping), 0) as shipping,
        COALESCE(SUM(total_discount), 0) as discount,
        COALESCE(SUM(shipping_profit), 0) as shipping_profit,
        COUNT(*) as orders
      FROM orders
      WHERE placed_at >= $1 AND placed_at <= $2
        AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      [fromDate, toDate]
    );

    // Get custom orders summary
    const customSummary = await query<{
      revenue: string;
      orders: string;
    }>(
      `SELECT
        COALESCE(SUM(total_customer_paid), 0) as revenue,
        COUNT(*) as orders
      FROM custom_orders
      WHERE placed_at >= $1 AND placed_at <= $2`,
      [fromDate, toDate]
    );

    // Get units sold from regular orders (exclude refunded/cancelled)
    const unitsSummary = await query<{
      units: string;
    }>(
      `SELECT
        COALESCE(SUM(oi.quantity), 0) as units
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      [fromDate, toDate]
    );

    const regular = regularSummary[0] || { revenue: '0', tax: '0', shipping: '0', discount: '0', shipping_profit: '0', orders: '0' };
    const custom = customSummary[0] || { revenue: '0', orders: '0' };
    const units = unitsSummary[0] || { units: '0' };

    const totalRevenue = parseFloat(regular.revenue) + parseFloat(custom.revenue);
    const totalOrders = parseInt(regular.orders) + parseInt(custom.orders);
    const totalUnits = parseInt(units.units);

    // Calculate gross profit (revenue - COGS from regular orders)
    // Note: This is simplified - actual COGS calculation would use sku_price_history
    const grossProfit = parseFloat(regular.revenue) - parseFloat(regular.tax || '0') - parseFloat(regular.discount || '0');

    return NextResponse.json({
      success: true,
      data: {
        from: params.from,
        to: params.to,
        revenue: totalRevenue,
        grossProfit,
        unitsSold: totalUnits,
        orders: totalOrders,
        regularOrders: parseInt(regular.orders),
        customOrders: parseInt(custom.orders),
        regularRevenue: parseFloat(regular.revenue),
        customRevenue: parseFloat(custom.revenue),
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

