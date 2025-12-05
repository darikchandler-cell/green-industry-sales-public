/**
 * Profitability Metrics API Route
 * GET /api/metrics/profitability - Get comprehensive profit and margin analysis
 * 
 * Performance: Cached for 30 seconds, optimized query with reduced subqueries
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

    // Optimized query: Consolidate multiple subqueries into a single CTE
    // This reduces database round trips from 6+ to 1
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
      `WITH item_cogs AS (
        SELECT 
          oi.id as item_id,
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
        GROUP BY oi.id, oi.line_total, oi.quantity
      ),
      order_aggregates AS (
        SELECT
          SUM(COALESCE(shipping_cost_actual, 0)) as shipping_cost,
          SUM(COALESCE(total_shipping, 0)) as shipping_revenue,
          SUM(COALESCE(shipping_profit, 0)) as shipping_profit,
          SUM(COALESCE(total_tax, 0)) as tax,
          SUM(COALESCE(total_discount, 0)) as discount,
          SUM(COALESCE(payment_processing_fee, 0)) as payment_processing_fees,
          SUM(COALESCE(return_cost, 0)) as return_cost
        FROM orders
        WHERE placed_at >= $1 AND placed_at <= $2
          AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ),
      platform_fees_calc AS (
        SELECT SUM(
          CASE 
            WHEN s.platform IN ('walmart', 'amazon') THEN oi.line_total * 0.15
            ELSE 0
          END
        ) as platform_fees
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        JOIN stores s ON s.id = o.store_id
        WHERE o.placed_at >= $1 AND o.placed_at <= $2
          AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      )
      SELECT
        COALESCE(SUM(ic.line_total), 0) as revenue,
        COALESCE(SUM(ic.unit_cogs * ic.quantity), 0) as cogs,
        COALESCE(SUM(ic.line_total) - SUM(ic.unit_cogs * ic.quantity), 0) as gross_profit,
        COALESCE(oa.shipping_cost, 0) as shipping_cost,
        COALESCE(oa.shipping_revenue, 0) as shipping_revenue,
        COALESCE(oa.shipping_profit, 0) as shipping_profit,
        COALESCE(oa.tax, 0) as tax,
        COALESCE(oa.discount, 0) as discount,
        COALESCE(pf.platform_fees, 0) as platform_fees,
        COALESCE(oa.payment_processing_fees, 0) as payment_processing_fees,
        COALESCE(oa.return_cost, 0) as return_cost,
        COALESCE((
          SELECT SUM(amount)
          FROM monthly_operational_costs
          WHERE month >= DATE_TRUNC('month', $1::date) AND month <= DATE_TRUNC('month', $2::date) + INTERVAL '1 month' - INTERVAL '1 day'
        ), 0) as monthly_operational_costs
      FROM item_cogs ic
      CROSS JOIN order_aggregates oa
      CROSS JOIN platform_fees_calc pf`,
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


    const row = metrics[0] || {};
    const revenue = parseFloat(row.revenue || '0');
    const totalRevenue = revenue + customOrdersRevenue;
    const cogs = parseFloat(row.cogs || '0');
    // Gross profit from regular orders only (revenue - COGS)
    const grossProfit = parseFloat(row.gross_profit || '0');
    // Add custom orders revenue to gross profit (they have no COGS, so 100% margin)
    const totalGrossProfit = grossProfit + customOrdersRevenue;
    const shippingCost = parseFloat(row.shipping_cost || '0');
    const shippingRevenue = parseFloat(row.shipping_revenue || '0');
    const shippingProfit = parseFloat(row.shipping_profit || '0');
    const tax = parseFloat(row.tax || '0');
    const discount = parseFloat(row.discount || '0');
    const platformFees = parseFloat(row.platform_fees || '0');
    const paymentProcessingFees = parseFloat(row.payment_processing_fees || '0');
    const monthlyOperationalCosts = parseFloat(row.monthly_operational_costs || '0');
    const returnCost = parseFloat(row.return_cost || '0');
    
    // Margin = Total Gross Profit + Shipping Profit - Return Costs - Platform Fees - Payment Processing Fees - Monthly Operational Costs
    // Platform fees (15% for Walmart/Amazon), payment processing fees (2.9% + $0.30 for WooCommerce/Shopify), monthly costs, and return costs are expenses that reduce margin
    const marginDollars = totalGrossProfit + shippingProfit - returnCost - platformFees - paymentProcessingFees - monthlyOperationalCosts;
    const marginPercent = totalRevenue > 0 ? (marginDollars / totalRevenue) * 100 : 0;
    const grossProfitPercent = totalRevenue > 0 ? (totalGrossProfit / totalRevenue) * 100 : 0;
    
    // Net Profit = Margin - Ad Spend
    const netProfit = marginDollars - adSpend;
    const netProfitPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
    
    // ROI calculations
    // ROI = (Net Profit / Ad Spend) * 100 - Standard ROI formula measuring return on advertising investment
    const roi = adSpend > 0 ? (netProfit / adSpend) * 100 : 0;
    // ROAS = Revenue / Ad Spend - Return on Ad Spend (how much revenue per dollar spent)
    const roas = adSpend > 0 ? totalRevenue / adSpend : 0;

    return NextResponse.json({
      success: true,
      data: {
        revenue,
        customOrdersRevenue,
        totalRevenue,
        cogs,
        grossProfit: totalGrossProfit,
        grossProfitPercent,
        platformFees,
        paymentProcessingFees,
        monthlyOperationalCosts,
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
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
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

