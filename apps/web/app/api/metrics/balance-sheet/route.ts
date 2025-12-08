/**
 * Balance Sheet / ROI API Route
 * GET /api/metrics/balance-sheet - Get comprehensive balance sheet with ROI metrics
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
  storeId: z.string().optional(),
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

    // Build query with optional store filter
    const queryParams: unknown[] = [fromDate, toDate];
    let paramIndex = 3;
    let storeFilter = '';
    let adSpendStoreFilter = '';
    
    if (params.storeId) {
      const storeId = parseInt(params.storeId);
      queryParams.push(storeId);
      storeFilter = `AND o.store_id = $${paramIndex}`;
      adSpendStoreFilter = `AND gas.store_id = $${paramIndex}`;
      paramIndex++;
    }

    // Get revenue and costs
    // Exclude refunded and cancelled orders from all calculations
    const metrics = await query<{
      revenue: string;
      custom_orders_revenue: string;
      cogs: string;
      shipping_cost: string;
      return_cost: string;
      shipping_revenue: string;
      shipping_profit: string;
      tax: string;
      discount: string;
      platform_fees: string;
      payment_processing_fees: string;
      monthly_operational_costs: string;
      ad_spend: string;
      ad_spend_by_store: string;
    }>(
      `SELECT
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COALESCE((
          SELECT SUM(total_customer_paid)
          FROM custom_orders
          WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'
        ), 0) as custom_orders_revenue,
        COALESCE(SUM(
          get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
        ), 0) as cogs,
        COALESCE(SUM(COALESCE(o.shipping_cost_actual, 0)), 0) as shipping_cost,
        COALESCE(SUM(COALESCE(o.return_cost, 0)), 0) as return_cost,
        COALESCE(SUM(COALESCE(o.total_shipping, 0)), 0) as shipping_revenue,
        COALESCE(SUM(COALESCE(o.shipping_profit, 0)), 0) as shipping_profit,
        COALESCE(SUM(COALESCE(o.total_tax, 0)), 0) as tax,
        COALESCE(SUM(COALESCE(o.total_discount, 0)), 0) as discount,
        -- Platform fees: 15% for Walmart and Amazon orders
        COALESCE(SUM(
          CASE 
            WHEN s.platform IN ('walmart', 'amazon') THEN oi.line_total * 0.15
            ELSE 0
          END
        ), 0) as platform_fees,
        COALESCE(SUM(COALESCE(o.payment_processing_fee, 0)), 0) as payment_processing_fees,
        COALESCE((
          SELECT SUM(amount)
          FROM monthly_operational_costs
          WHERE month >= DATE_TRUNC('month', $1::date) AND month <= DATE_TRUNC('month', $2::date) + INTERVAL '1 month' - INTERVAL '1 day'
            ${storeFilter ? `AND store_id = $${paramIndex}` : ''}
        ), 0) as monthly_operational_costs,
        COALESCE((
          SELECT SUM(gas.spend)
          FROM google_ads_spend gas
          WHERE gas.date >= $1::date AND gas.date <= $2::date
            ${adSpendStoreFilter}
        ), 0) as ad_spend,
        COALESCE((
          SELECT json_agg(json_build_object(
            'storeId', gas.store_id,
            'storeName', s.name,
            'storeCode', s.code,
            'spend', SUM(gas.spend),
            'revenue', (
              SELECT COALESCE(SUM(oi2.line_total), 0)
              FROM orders o2
              JOIN order_items oi2 ON oi2.order_id = o2.id
              WHERE o2.store_id = gas.store_id
                AND o2.placed_at >= $1 AND o2.placed_at <= $2
                AND o2.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
            )
          ))
          FROM google_ads_spend gas
          JOIN stores s ON s.id = gas.store_id
          WHERE gas.date >= $1::date AND gas.date <= $2::date
            ${adSpendStoreFilter}
          GROUP BY gas.store_id, s.name, s.code
        ), '[]'::json)::text as ad_spend_by_store
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN stores s ON s.id = o.store_id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
        ${storeFilter}`,
      queryParams
    );

    const row = metrics[0] || {};
    const revenue = parseFloat(row.revenue || '0');
    const customOrdersRevenue = parseFloat(row.custom_orders_revenue || '0');
    const totalRevenue = revenue + customOrdersRevenue;
    const cogs = parseFloat(row.cogs || '0');
    const shippingCost = parseFloat(row.shipping_cost || '0');
    const returnCost = parseFloat(row.return_cost || '0');
    const shippingRevenue = parseFloat(row.shipping_revenue || '0');
    const shippingProfit = parseFloat(row.shipping_profit || '0');
    const tax = parseFloat(row.tax || '0');
    const discount = parseFloat(row.discount || '0');
    const platformFees = parseFloat(row.platform_fees || '0');
    const paymentProcessingFees = parseFloat(row.payment_processing_fees || '0');
    const monthlyOperationalCosts = parseFloat(row.monthly_operational_costs || '0');
    const adSpend = parseFloat(row.ad_spend || '0');

    // Get infrastructure costs (Hetzner servers, etc.)
    const infrastructureQuery = params.storeId
      ? `SELECT 
          COALESCE(SUM(
            COALESCE(hsa.allocation_percent, 100) / 100.0 * ic.amount_usd
          ), 0) as total_usd,
          json_agg(json_build_object(
            'provider', ic.provider,
            'costType', ic.cost_type,
            'resourceName', ic.resource_name,
            'amountUsd', ic.amount_usd,
            'allocatedAmountUsd', COALESCE(hsa.allocation_percent, 100) / 100.0 * ic.amount_usd
          )) as breakdown
        FROM infrastructure_costs ic
        LEFT JOIN hetzner_server_store_associations hsa 
          ON ic.resource_id = hsa.server_id 
          AND ic.provider = 'hetzner' 
          AND ic.cost_type = 'server'
        WHERE ic.month >= DATE_TRUNC('month', $1::date)
          AND ic.month <= DATE_TRUNC('month', $2::date) + INTERVAL '1 month' - INTERVAL '1 day'
          AND hsa.store_id = $3`
      : `SELECT 
          COALESCE(SUM(ic.amount_usd), 0) as total_usd,
          json_agg(json_build_object(
            'provider', ic.provider,
            'costType', ic.cost_type,
            'resourceName', ic.resource_name,
            'amountUsd', ic.amount_usd
          )) FILTER (WHERE ic.id IS NOT NULL) as breakdown
        FROM infrastructure_costs ic
        WHERE ic.month >= DATE_TRUNC('month', $1::date)
          AND ic.month <= DATE_TRUNC('month', $2::date) + INTERVAL '1 month' - INTERVAL '1 day'`;

    const infrastructureParams = params.storeId
      ? [fromDate, toDate, parseInt(params.storeId)]
      : [fromDate, toDate];

    const infrastructureResult = await query<{
      total_usd: string;
      breakdown: unknown[] | null;
    }>(infrastructureQuery, infrastructureParams);

    const infrastructureCosts = parseFloat(infrastructureResult[0]?.total_usd || '0');
    const infrastructureBreakdown = infrastructureResult[0]?.breakdown || [];
    
    // Calculate profits
    const grossProfit = totalRevenue - cogs;
    const grossProfitPercent = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
    
    // Margin = Gross Profit + Shipping Profit - Return Costs - Platform Fees - Payment Processing Fees - Monthly Operational Costs - Infrastructure Costs
    // Platform fees (15% for Walmart/Amazon), payment processing fees (2.9% + $0.30 for WooCommerce/Shopify), monthly costs, infrastructure costs, and return costs reduce margin
    const marginDollars = grossProfit + shippingProfit - returnCost - platformFees - paymentProcessingFees - monthlyOperationalCosts - infrastructureCosts;
    const marginPercent = totalRevenue > 0 ? (marginDollars / totalRevenue) * 100 : 0;
    
    // Net Profit = Margin - Ad Spend
    const netProfit = marginDollars - adSpend;
    const netProfitPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
    
    // Total Costs = COGS + Shipping Cost + Return Cost + Platform Fees + Payment Processing Fees + Monthly Operational Costs + Infrastructure Costs + Ad Spend
    const totalCosts = cogs + shippingCost + returnCost + platformFees + paymentProcessingFees + monthlyOperationalCosts + infrastructureCosts + adSpend;
    
    // ROI calculations
    // ROI = (Net Profit / Ad Spend) * 100 - Standard ROI formula measuring return on advertising investment
    const roi = adSpend > 0 ? (netProfit / adSpend) * 100 : 0;
    // ROAS = Revenue / Ad Spend - Return on Ad Spend (how much revenue per dollar spent)
    const roas = adSpend > 0 ? totalRevenue / adSpend : 0;
    // Profit Margin After Ads = (Net Profit / Ad Spend) * 100 - Same as ROI, kept for backward compatibility
    const profitMarginAfterAds = adSpend > 0 ? ((netProfit / adSpend) * 100) : 0;
    
    // Break-even analysis
    const breakEvenRevenue = adSpend > 0 ? adSpend / (marginPercent / 100) : 0;
    const revenueAboveBreakEven = totalRevenue - breakEvenRevenue;

    return NextResponse.json({
      success: true,
      data: {
        // Revenue
        revenue: {
          productRevenue: revenue,
          customOrdersRevenue,
          totalRevenue,
          tax,
          discount,
          netRevenue: totalRevenue - tax - discount,
        },
        // Costs
        costs: {
          cogs,
          shippingCost,
          returnCost,
          platformFees,
          paymentProcessingFees,
          monthlyOperationalCosts,
          infrastructureCosts,
          infrastructureBreakdown,
          totalShippingCosts: shippingCost + returnCost,
          adSpend,
          totalCosts,
        },
        // Profit
        profit: {
          grossProfit,
          grossProfitPercent,
          marginDollars,
          marginPercent,
          netProfit,
          netProfitPercent,
        },
        // ROI Metrics
        roi: {
          roi, // Return on Investment %
          roas, // Return on Ad Spend (revenue per $1 spent)
          profitMarginAfterAds, // Net profit as % of ad spend
          breakEvenRevenue,
          revenueAboveBreakEven,
        },
        // Store-level breakdown
        adSpendByStore: row.ad_spend_by_store && typeof row.ad_spend_by_store === 'string'
          ? JSON.parse(row.ad_spend_by_store)
          : [],
      },
    });
  } catch (error) {
    console.error('Error fetching balance sheet:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch balance sheet',
      },
      { status: 500 }
    );
  }
}

