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

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    const fromDate = new Date(params.from);
    const toDate = new Date(params.to);
    toDate.setHours(23, 59, 59, 999);

    // Get comprehensive profitability metrics with COGS and ad spend
    const metrics = await query<{
      revenue: string;
      custom_orders_revenue: string;
      cogs: string;
      gross_profit: string;
      shipping_cost: string;
      shipping_revenue: string;
      shipping_profit: string;
      tax: string;
      discount: string;
      total_revenue: string;
      margin_dollars: string;
      ad_spend: string;
    }>(
      `SELECT
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COALESCE((
          SELECT SUM(total_customer_paid)
          FROM custom_orders
          WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'
        ), 0) as custom_orders_revenue,
        COALESCE(SUM(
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
        ), 0) as cogs,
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
        COALESCE(SUM(COALESCE(o.shipping_cost_actual, 0)), 0) as shipping_cost,
        COALESCE(SUM(COALESCE(o.total_shipping, 0)), 0) as shipping_revenue,
        COALESCE(SUM(COALESCE(o.shipping_profit, 0)), 0) as shipping_profit,
        COALESCE(SUM(COALESCE(o.total_tax, 0)), 0) as tax,
        COALESCE(SUM(COALESCE(o.total_discount, 0)), 0) as discount,
        COALESCE(SUM(oi.line_total), 0) + COALESCE((
          SELECT SUM(total_customer_paid)
          FROM custom_orders
          WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'
        ), 0) as total_revenue,
        COALESCE((
          SELECT SUM(spend)
          FROM google_ads_spend
          WHERE date >= $1::date AND date <= $2::date
        ), 0) as ad_spend
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')`,
      [fromDate, toDate]
    );

    const row = metrics[0] || {};
    const revenue = parseFloat(row.revenue || '0');
    const customOrdersRevenue = parseFloat(row.custom_orders_revenue || '0');
    const totalRevenue = revenue + customOrdersRevenue;
    const cogs = parseFloat(row.cogs || '0');
    const grossProfit = parseFloat(row.gross_profit || '0');
    const shippingCost = parseFloat(row.shipping_cost || '0');
    const shippingRevenue = parseFloat(row.shipping_revenue || '0');
    const shippingProfit = parseFloat(row.shipping_profit || '0');
    const tax = parseFloat(row.tax || '0');
    const discount = parseFloat(row.discount || '0');
    const adSpend = parseFloat(row.ad_spend || '0');
    
    // Margin = Gross Profit + Shipping Profit + Custom Orders (no COGS)
    const marginDollars = grossProfit + shippingProfit + customOrdersRevenue;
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
        marginDollars,
        marginPercent,
        shippingCost,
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

