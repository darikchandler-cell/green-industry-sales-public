/**
 * Platform Comparison API Route
 * GET /api/metrics/platform-comparison - Get platform/store performance comparison
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../../middleware';
import { safeParseFloat, safeParseInt } from '@/lib/utils/safeNumberParsing';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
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
    toDate.setHours(23, 59, 59, 999);

    // Platform-level comparison with profitability
    const platformMetrics = await query<{
      platform: string;
      stores: string;
      revenue: string;
      orders: string;
      units_sold: string;
      gross_profit: string;
      platform_fees: string;
      payment_processing_fees: string;
      shipping_profit: string;
      return_cost: string;
      avg_order_value: string;
    }>(
      `SELECT
        s.platform,
        COUNT(DISTINCT s.id) as stores,
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(oi.quantity), 0) as units_sold,
        COALESCE(SUM(oi.line_total) - SUM(
          get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
        ), 0) as gross_profit,
        -- Platform fees: 15% for Amazon/Walmart
        COALESCE(SUM(
          CASE WHEN s.platform IN ('amazon', 'walmart') THEN oi.line_total * 0.15 ELSE 0 END
        ), 0) as platform_fees,
        -- Payment processing fees from orders
        COALESCE(SUM(COALESCE(o.payment_processing_fee, 0)), 0) as payment_processing_fees,
        -- Shipping profit
        COALESCE(SUM(COALESCE(o.shipping_profit, 0)), 0) as shipping_profit,
        -- Return costs
        COALESCE(SUM(COALESCE(o.return_cost, 0)), 0) as return_cost,
        CASE 
          WHEN COUNT(DISTINCT o.id) > 0 
          THEN COALESCE(SUM(oi.line_total), 0) / COUNT(DISTINCT o.id)
          ELSE 0
        END as avg_order_value
      FROM stores s
      LEFT JOIN orders o ON o.store_id = s.id AND o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE s.is_active = TRUE AND s.organization_id = $3
      GROUP BY s.platform
      ORDER BY revenue DESC`,
      [fromDate, toDate, organizationId]
    );

    // Store-level comparison with profitability (including platform fees and expenses)
    const storeMetrics = await query<{
      store_id: number;
      store_code: string;
      store_name: string;
      platform: string;
      revenue: string;
      orders: string;
      units_sold: string;
      gross_profit: string;
      platform_fees: string;
      payment_processing_fees: string;
      shipping_profit: string;
      return_cost: string;
      avg_order_value: string;
    }>(
      `SELECT
        s.id as store_id,
        s.code as store_code,
        s.name as store_name,
        s.platform,
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(oi.quantity), 0) as units_sold,
        COALESCE(SUM(oi.line_total) - SUM(
          get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
        ), 0) as gross_profit,
        -- Platform fees: 15% for Amazon/Walmart
        COALESCE(SUM(
          CASE WHEN s.platform IN ('amazon', 'walmart') THEN oi.line_total * 0.15 ELSE 0 END
        ), 0) as platform_fees,
        -- Payment processing fees from orders
        COALESCE(SUM(COALESCE(o.payment_processing_fee, 0)), 0) as payment_processing_fees,
        -- Shipping profit
        COALESCE(SUM(COALESCE(o.shipping_profit, 0)), 0) as shipping_profit,
        -- Return costs
        COALESCE(SUM(COALESCE(o.return_cost, 0)), 0) as return_cost,
        CASE 
          WHEN COUNT(DISTINCT o.id) > 0 
          THEN COALESCE(SUM(oi.line_total), 0) / COUNT(DISTINCT o.id)
          ELSE 0
        END as avg_order_value
      FROM stores s
      LEFT JOIN orders o ON o.store_id = s.id AND o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE s.is_active = TRUE AND s.organization_id = $3
      GROUP BY s.id, s.code, s.name, s.platform
      ORDER BY revenue DESC`,
      [fromDate, toDate, organizationId]
    );

    return NextResponse.json({
      success: true,
      data: {
        byPlatform: platformMetrics.map(p => {
          const revenue = parseFloat(p.revenue);
          const grossProfit = parseFloat(p.gross_profit);
          const platformFees = parseFloat(p.platform_fees);
          const paymentProcessingFees = parseFloat(p.payment_processing_fees);
          const shippingProfit = parseFloat(p.shipping_profit);
          const returnCost = parseFloat(p.return_cost);
          
          // Calculate margin: grossProfit + shippingProfit - returnCost - platformFees - paymentProcessingFees
          const marginDollars = grossProfit + shippingProfit - returnCost - platformFees - paymentProcessingFees;
          const marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
          
          return {
          platform: p.platform,
          stores: parseInt(p.stores),
            revenue,
          orders: parseInt(p.orders),
          unitsSold: parseInt(p.units_sold),
            grossProfit,
            marginPercent,
          avgOrderValue: safeParseFloat(p.avg_order_value, 0),
          };
        }),
        byStore: storeMetrics.map(s => {
          const revenue = safeParseFloat(s.revenue, 0);
          const grossProfit = safeParseFloat(s.gross_profit, 0);
          const platformFees = safeParseFloat(s.platform_fees, 0);
          const paymentProcessingFees = safeParseFloat(s.payment_processing_fees, 0);
          const shippingProfit = safeParseFloat(s.shipping_profit, 0);
          const returnCost = safeParseFloat(s.return_cost, 0);
          
          // Calculate margin: grossProfit + shippingProfit - returnCost - platformFees - paymentProcessingFees
          const marginDollars = grossProfit + shippingProfit - returnCost - platformFees - paymentProcessingFees;
          const marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
          
          return {
          storeId: s.store_id,
          storeCode: s.store_code,
          storeName: s.store_name,
          platform: s.platform,
            revenue,
          orders: safeParseInt(s.orders, 0),
          unitsSold: safeParseInt(s.units_sold, 0),
            grossProfit,
            marginPercent,
          avgOrderValue: safeParseFloat(s.avg_order_value, 0),
          };
        }),
      },
    });
  } catch (error) {
    console.error('Error fetching platform comparison:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch platform comparison',
      },
      { status: 500 }
    );
  }
}

