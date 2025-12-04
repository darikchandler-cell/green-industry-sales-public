/**
 * Profitability Metrics API Route
 * GET /api/metrics/profitability - Get comprehensive profit and margin analysis
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
});

// Helper to safely query optional tables
async function safeQuery<T>(sql: string, params: unknown[]): Promise<T[]> {
  try {
    return await query<T>(sql, params);
  } catch (error) {
    // Log but don't fail - table might not exist
    console.warn('Optional query failed (table may not exist):', error);
    return [];
  }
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

    // Main metrics query - uses only core tables that always exist
    // COGS uses sku_catalog.cost_of_goods as fallback if function doesn't exist
    const metrics = await query<{
      revenue: string;
      cogs: string;
      gross_profit: string;
      shipping_cost: string;
      shipping_revenue: string;
      shipping_profit: string;
      tax: string;
      discount: string;
      platform_fees: string;
    }>(
      `SELECT
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COALESCE(SUM(
          COALESCE(sc.cost_of_goods, 0) * oi.quantity
        ), 0) as cogs,
        COALESCE(SUM(oi.line_total) - SUM(
          COALESCE(sc.cost_of_goods, 0) * oi.quantity
        ), 0) as gross_profit,
        COALESCE(SUM(COALESCE(o.shipping_cost_actual, 0)), 0) as shipping_cost,
        COALESCE(SUM(COALESCE(o.total_shipping, 0)), 0) as shipping_revenue,
        COALESCE(SUM(COALESCE(o.shipping_profit, 0)), 0) as shipping_profit,
        COALESCE(SUM(COALESCE(o.total_tax, 0)), 0) as tax,
        COALESCE(SUM(COALESCE(o.total_discount, 0)), 0) as discount,
        COALESCE(SUM(
          CASE 
            WHEN s.platform IN ('walmart', 'amazon') THEN oi.line_total * 0.15
            ELSE 0
          END
        ), 0) as platform_fees
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN stores s ON s.id = o.store_id
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      [fromDate, toDate]
    );

    // Try to get custom orders revenue (optional table)
    const customOrdersResult = await safeQuery<{ total: string }>(
      `SELECT COALESCE(SUM(total_customer_paid), 0) as total
       FROM custom_orders
       WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'`,
      [fromDate, toDate]
    );
    const customOrdersRevenue = parseFloat(customOrdersResult[0]?.total || '0');

    // Try to get ad spend (optional table)
    const adSpendResult = await safeQuery<{ total: string }>(
      `SELECT COALESCE(SUM(spend), 0) as total
       FROM google_ads_spend
       WHERE date >= $1::date AND date <= $2::date`,
      [fromDate, toDate]
    );
    const adSpend = parseFloat(adSpendResult[0]?.total || '0');

    // Try to get return costs (optional column from migration)
    const returnCostResult = await safeQuery<{ total: string }>(
      `SELECT COALESCE(SUM(COALESCE(return_cost, 0)), 0) as total
       FROM orders
       WHERE placed_at >= $1 AND placed_at <= $2
         AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      [fromDate, toDate]
    );
    const returnCost = parseFloat(returnCostResult[0]?.total || '0');

    const row = metrics[0] || {};
    const revenue = parseFloat(row.revenue || '0');
    const totalRevenue = revenue + customOrdersRevenue;
    const cogs = parseFloat(row.cogs || '0');
    const grossProfit = parseFloat(row.gross_profit || '0');
    const shippingCost = parseFloat(row.shipping_cost || '0');
    const shippingRevenue = parseFloat(row.shipping_revenue || '0');
    const shippingProfit = parseFloat(row.shipping_profit || '0');
    const tax = parseFloat(row.tax || '0');
    const discount = parseFloat(row.discount || '0');
    const platformFees = parseFloat(row.platform_fees || '0');
    // returnCost is fetched separately above as an optional column
    
    // Margin = Gross Profit + Shipping Profit - Return Costs - Platform Fees + Custom Orders (no COGS)
    // Platform fees (15% for Walmart/Amazon) and return costs are expenses that reduce margin
    const marginDollars = grossProfit + shippingProfit - returnCost - platformFees + customOrdersRevenue;
    const marginPercent = totalRevenue > 0 ? (marginDollars / totalRevenue) * 100 : 0;
    const grossProfitPercent = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
    
    // Net Profit = Margin - Ad Spend
    const netProfit = marginDollars - adSpend;
    const netProfitPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
    
    // ROI calculations
    const roi = adSpend > 0 ? ((totalRevenue - adSpend) / adSpend) * 100 : 0;
    const roas = adSpend > 0 ? totalRevenue / adSpend : 0; // Return on Ad Spend (Revenue/Ad Spend)

    return NextResponse.json({
      success: true,
      data: {
        revenue,
        customOrdersRevenue,
        totalRevenue,
        cogs,
        grossProfit,
        grossProfitPercent,
        platformFees,
        marginDollars,
        marginPercent,
        shippingCost,
        returnCost,
        totalShippingCosts: shippingCost + returnCost,
        shippingRevenue,
        shippingProfit,
        shippingProfitPercent: shippingRevenue > 0 ? (shippingProfit / shippingRevenue) * 100 : 0,
        tax,
        discount,
        netRevenue: totalRevenue - tax - discount,
        adSpend,
        netProfit,
        netProfitPercent,
        roi,
        roas,
      },
    });
  } catch (error) {
    console.error('Error fetching profitability metrics:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch profitability metrics',
      },
      { status: 500 }
    );
  }
}

