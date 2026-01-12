/**
 * Sales Summary Queries
 * 
 * Functions to query sales data and calculate comparisons (WoW, MoM, YoY, QoQ)
 */

import { query } from '../db.js';
import type { DateRange } from '../utils/dates.js';
import type { BrandSalesMetrics, CategorySalesMetrics } from '../models.js';

export interface SalesMetrics {
  revenue: number;
  customOrdersRevenue: number; // Stripe custom orders revenue
  totalRevenue: number; // revenue + customOrdersRevenue
  grossProfit: number;
  grossProfitPercent: number;
  marginDollars: number; // Gross profit including shipping profit
  marginPercent: number; // Margin % including shipping profit
  shippingCost: number; // Total actual outbound shipping costs
  returnCost: number; // Total return label costs
  totalShippingCosts: number; // shippingCost + returnCost
  shippingRevenue: number; // Total customer-paid shipping
  shippingProfit: number; // Overpaid shipping (profit)
  platformFees: number; // 15% platform fees for Amazon/Walmart
  paymentProcessingFees: number; // Payment processing fees (Stripe, etc.)
  monthlyOperationalCosts: number; // Monthly operational costs (Shopify, etc.)
  adSpend: number; // Google Ads spend
  infrastructureCosts: number; // Hetzner and other server costs
  netProfit: number; // Margin - Ad Spend
  netProfitPercent: number; // Net profit as % of revenue
  roi: number; // Return on Investment ((Revenue - Ad Spend) / Ad Spend * 100)
  roas: number; // Return on Ad Spend (Revenue / Ad Spend)
  unitsSold: number;
  orderCount: number;
  customOrderCount: number; // Stripe custom orders count
  successfulOrders: number; // Successful order count
  refundedOrders: number; // Refunded order count
  successfulRevenue: number; // Revenue from successful orders
  refundedRevenue: number; // Revenue from refunded orders
}

export interface MarginCalculationInput {
  grossProfit: number;
  shippingProfit: number;
  returnCost: number;
  platformFees: number;
  paymentProcessingFees: number;
  monthlyOperationalCosts: number;
  infrastructureCosts: number;
  customOrdersRevenue: number;
  totalRevenue: number;
  includePlatformFees: boolean;
}

export interface ComparisonMetrics {
  current: SalesMetrics;
  prior: SalesMetrics;
  change: {
    revenue: number;
    revenuePercent: number;
    margin: number;  // marginDollars change (includes all costs)
    marginPercent: number;
    unitsSold: number;
    unitsSoldPercent: number;
    orderCount: number;
    orderCountPercent: number;
  };
}

export interface TopSKU {
  normalizedSku: string;
  title: string | null;
  revenue: number;
  unitsSold: number;
  grossProfit: number;
  // Gross margin = grossProfit + shippingProfit (does NOT include platform fees, payment processing, etc.)
  grossMarginDollars: number;
  grossMarginPercent: number;
}

export interface TopStore {
  storeCode: string;
  storeName: string;
  revenue: number;
  unitsSold: number;
}

import type { TaxReportSummary } from './taxReports.js';

export interface PeriodReport {
  period: string;
  from: string;
  to: string;
  metrics: SalesMetrics;
  topSkus: TopSKU[];
  topStores: TopStore[];
  taxReport?: TaxReportSummary;
  comparison?: ComparisonMetrics;
}

/**
 * Get sales metrics for a date range
 * Includes margin calculations with shipping costs
 */
export function computeMarginDollars({
  grossProfit,
  shippingProfit,
  returnCost,
  platformFees,
  paymentProcessingFees,
  monthlyOperationalCosts,
  infrastructureCosts,
  customOrdersRevenue,
  totalRevenue,
  includePlatformFees,
}: MarginCalculationInput): number {
  const platformFeesForMargin = includePlatformFees ? platformFees : 0;
  let marginDollars =
    grossProfit +
    shippingProfit -
    returnCost -
    platformFeesForMargin -
    paymentProcessingFees -
    monthlyOperationalCosts -
    infrastructureCosts +
    customOrdersRevenue;

  // Ensure margin is 0 when there's no revenue (logically impossible to have expenses without revenue)
  if (totalRevenue === 0) {
    marginDollars = 0;
  }

  return marginDollars;
}

export async function getSalesMetrics(
  dateRange: DateRange,
  options?: { includePlatformFees?: boolean }
): Promise<SalesMetrics> {
  // Use full timestamps to avoid timezone issues when comparing with placed_at (timestamp)
  // Convert to ISO strings for PostgreSQL
  const from = dateRange.from.toISOString();
  const to = dateRange.to.toISOString();
  
  const includePlatformFees = options?.includePlatformFees ?? true;

  const result = await query<{
    revenue: string;
    custom_orders_revenue: string;
    gross_profit: string;
    shipping_cost: string;
    return_cost: string;
    shipping_revenue: string;
    shipping_profit: string;
    platform_fees: string;
    payment_processing_fees: string;
    monthly_operational_costs: string;
    units_sold: string;
    order_count: string;
    custom_order_count: string;
    successful_orders: string;
    refunded_orders: string;
    successful_revenue: string;
    refunded_revenue: string;
    ad_spend: string;
  }>(
    `SELECT
      COALESCE(SUM(oi.line_total), 0) as revenue,
      COALESCE((
        SELECT SUM(total_customer_paid)
        FROM custom_orders
        WHERE placed_at >= $1::timestamp AND placed_at <= $2::timestamp
          AND status = 'paid'
      ), 0) as custom_orders_revenue,
      COALESCE(SUM(oi.line_total) - SUM(
        get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity
      ), 0) as gross_profit,
      COALESCE(SUM(COALESCE(o.shipping_cost_actual, 0)), 0) as shipping_cost,
      COALESCE(SUM(COALESCE(o.return_cost, 0)), 0) as return_cost,
      COALESCE(SUM(COALESCE(o.total_shipping, 0)), 0) as shipping_revenue,
      COALESCE(SUM(COALESCE(o.shipping_profit, 0)), 0) as shipping_profit,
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
        WHERE month >= DATE_TRUNC('month', $1::timestamp::date) AND month <= DATE_TRUNC('month', $2::timestamp::date) + INTERVAL '1 month' - INTERVAL '1 day'
      ), 0) as monthly_operational_costs,
      COALESCE(SUM(oi.quantity), 0) as units_sold,
      COUNT(DISTINCT o.id) as order_count,
      COALESCE((
        SELECT COUNT(*)
        FROM custom_orders
        WHERE placed_at >= $1::timestamp AND placed_at <= $2::timestamp
          AND status = 'paid'
      ), 0) as custom_order_count,
      COUNT(DISTINCT CASE 
        WHEN o.status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid') 
        THEN o.id 
      END) as successful_orders,
      COUNT(DISTINCT CASE 
        WHEN o.status IN ('refunded', 'refund', 'cancelled', 'canceled', 'returned') 
        THEN o.id 
      END) as refunded_orders,
      COALESCE(SUM(CASE 
        WHEN o.status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid') 
        THEN oi.line_total 
        ELSE 0 
      END), 0) as successful_revenue,
      COALESCE(SUM(CASE 
        WHEN o.status IN ('refunded', 'refund', 'cancelled', 'canceled', 'returned') 
        THEN oi.line_total 
        ELSE 0 
      END), 0) as refunded_revenue,
      COALESCE((
        SELECT SUM(spend)
        FROM google_ads_spend
        WHERE date >= $1::timestamp::date AND date <= $2::timestamp::date
      ), 0) as ad_spend
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    JOIN stores s ON s.id = o.store_id
    WHERE o.placed_at >= $1::timestamp
      AND o.placed_at <= $2::timestamp
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
    [from, to]
  );
  
  const row = result[0];
  const revenue = parseFloat(row?.revenue || '0');
  const customOrdersRevenue = parseFloat(row?.custom_orders_revenue || '0');
  const totalRevenue = revenue + customOrdersRevenue;
  const grossProfit = parseFloat(row?.gross_profit || '0');
  const shippingCost = parseFloat(row?.shipping_cost || '0');
  const returnCost = parseFloat(row?.return_cost || '0');
  const shippingRevenue = parseFloat(row?.shipping_revenue || '0');
  const shippingProfit = parseFloat(row?.shipping_profit || '0');
  const platformFees = parseFloat(row?.platform_fees || '0');
  const paymentProcessingFees = parseFloat(row?.payment_processing_fees || '0');
  let monthlyOperationalCosts = parseFloat(row?.monthly_operational_costs || '0');
  const adSpend = parseFloat(row?.ad_spend || '0');
  const orderCount = parseInt(row?.order_count || '0');

    // Get infrastructure costs (Hetzner servers, etc.)
    const infraResult = await query<{ total_usd: string }>(
      `SELECT COALESCE(SUM(amount_usd), 0) as total_usd
       FROM infrastructure_costs
       WHERE month >= DATE_TRUNC('month', $1::timestamp::date)
         AND month <= DATE_TRUNC('month', $2::timestamp::date) + INTERVAL '1 month' - INTERVAL '1 day'`,
      [from, to]
    );
    let infrastructureCosts = parseFloat(infraResult[0]?.total_usd || '0');
    
    // Calculate date range duration in days
    const daysDiff = Math.ceil((dateRange.to.getTime() - dateRange.from.getTime()) / (1000 * 60 * 60 * 24));
    
    // Only allocate infrastructure and monthly operational costs if there are orders/revenue
    // This prevents showing negative margins on periods with no revenue
    if (totalRevenue === 0 && orderCount === 0) {
      // No orders or revenue: don't allocate infrastructure or monthly costs
      infrastructureCosts = 0;
      monthlyOperationalCosts = 0;
    } else if (daysDiff === 1) {
      // Daily report with orders: allocate daily portion of monthly costs
      const daysInMonth = new Date(dateRange.from.getFullYear(), dateRange.from.getMonth() + 1, 0).getDate();
      infrastructureCosts = infrastructureCosts / daysInMonth;
      monthlyOperationalCosts = monthlyOperationalCosts / daysInMonth;
    } else {
      // Weekly/monthly reports: allocate costs proportionally by days
      const daysInPeriod = daysDiff;
      const startMonth = new Date(dateRange.from.getFullYear(), dateRange.from.getMonth(), 1);
      const endMonth = new Date(dateRange.to.getFullYear(), dateRange.to.getMonth() + 1, 0);
      const totalDaysInMonths = Math.ceil((endMonth.getTime() - startMonth.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      infrastructureCosts = (infrastructureCosts / totalDaysInMonths) * daysInPeriod;
      monthlyOperationalCosts = (monthlyOperationalCosts / totalDaysInMonths) * daysInPeriod;
    }
    
    // Total shipping costs = outbound shipping + return costs
    const totalShippingCosts = shippingCost + returnCost;
    
  // Margin = Gross Profit + Shipping Profit - Return Costs - Platform Fees (optional) - Payment Processing Fees - Monthly Operational Costs - Infrastructure Costs
  // Note: Custom orders don't have COGS, so they're pure revenue
  const marginDollars = computeMarginDollars({
    grossProfit,
    shippingProfit,
    returnCost,
    platformFees,
    paymentProcessingFees,
    monthlyOperationalCosts,
    infrastructureCosts,
    customOrdersRevenue,
    totalRevenue,
    includePlatformFees,
  });

  const marginPercent = totalRevenue > 0 ? (marginDollars / totalRevenue) * 100 : 0;
  const grossProfitPercent = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
  
  // Net Profit = Margin - Ad Spend
  const netProfit = marginDollars - adSpend;
  const netProfitPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
  
  // ROI calculations
  // ROI = (Net Profit / Ad Spend) * 100 - measures actual return on advertising investment
  const roi = adSpend > 0 ? (netProfit / adSpend) * 100 : 0;
  const roas = adSpend > 0 ? totalRevenue / adSpend : 0; // Return on Ad Spend (Revenue / Ad Spend)
  
  return {
    revenue,
    customOrdersRevenue,
    totalRevenue,
    grossProfit,
    grossProfitPercent,
    platformFees,
    paymentProcessingFees,
    monthlyOperationalCosts,
    infrastructureCosts,
    marginDollars,
    marginPercent,
    shippingCost,
    returnCost,
    totalShippingCosts: shippingCost + returnCost,
    shippingRevenue,
    shippingProfit,
    adSpend,
    netProfit,
    netProfitPercent,
    roi,
    roas,
    unitsSold: parseInt(row?.units_sold || '0'),
    orderCount: parseInt(row?.order_count || '0'),
    customOrderCount: parseInt(row?.custom_order_count || '0'),
    successfulOrders: parseInt(row?.successful_orders || '0'),
    refundedOrders: parseInt(row?.refunded_orders || '0'),
    successfulRevenue: parseFloat(row?.successful_revenue || '0'),
    refundedRevenue: parseFloat(row?.refunded_revenue || '0'),
  };
}

/**
 * Get top SKUs for a date range
 */
export async function getTopSKUs(dateRange: DateRange, limit: number = 10): Promise<TopSKU[]> {
  // Use full timestamps to avoid timezone issues when comparing with placed_at (timestamp)
  // Convert to ISO strings for PostgreSQL
  const from = dateRange.from.toISOString();
  const to = dateRange.to.toISOString();
  
  const result = await query<{
    normalized_sku: string;
    title: string | null;
    revenue: string;
    units_sold: string;
    gross_profit: string;
    shipping_profit: string;
  }>(
    `SELECT
      oi.normalized_sku,
      MAX(sc.title) as title,
      SUM(oi.line_total) as revenue,
      SUM(oi.quantity) as units_sold,
      SUM(oi.line_total) - SUM(
        get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity
      ) as gross_profit,
      SUM(COALESCE(o.shipping_profit, 0)) / COUNT(DISTINCT o.id) as shipping_profit
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
    WHERE o.placed_at >= $1::timestamp
      AND o.placed_at <= $2::timestamp
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      AND oi.normalized_sku IS NOT NULL
      AND oi.normalized_sku != ''
    GROUP BY oi.normalized_sku
    ORDER BY units_sold DESC
    LIMIT $3`,
    [from, to, limit]
  );
  
  return result.map(row => {
    const revenue = parseFloat(row.revenue || '0');
    const grossProfit = parseFloat(row.gross_profit || '0');
    const shippingProfit = parseFloat(row.shipping_profit || '0');
    // Gross margin = grossProfit + shippingProfit (excludes platform fees, payment processing, etc.)
    const grossMarginDollars = grossProfit + shippingProfit;
    const grossMarginPercent = revenue > 0 ? (grossMarginDollars / revenue) * 100 : 0;
    
    return {
      normalizedSku: row.normalized_sku,
      title: row.title,
      revenue,
      unitsSold: parseInt(row.units_sold || '0'),
      grossProfit,
      grossMarginDollars,
      grossMarginPercent,
    };
  });
}

/**
 * Get top stores for a date range
 */
export async function getTopStores(dateRange: DateRange, limit: number = 10): Promise<TopStore[]> {
  // Use full timestamps to avoid timezone issues when comparing with placed_at (timestamp)
  // Convert to ISO strings for PostgreSQL
  const from = dateRange.from.toISOString();
  const to = dateRange.to.toISOString();
  
  const result = await query<{
    store_code: string;
    store_name: string;
    revenue: string;
    units_sold: string;
  }>(
    `SELECT
      s.code as store_code,
      s.name as store_name,
      SUM(oi.line_total) as revenue,
      SUM(oi.quantity) as units_sold
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.placed_at >= $1::timestamp
      AND o.placed_at <= $2::timestamp
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
    GROUP BY s.id, s.code, s.name
    HAVING SUM(oi.line_total) > 0
    ORDER BY revenue DESC
    LIMIT $3`,
    [from, to, limit]
  );
  
  return result.map(row => ({
    storeCode: row.store_code,
    storeName: row.store_name,
    revenue: parseFloat(row.revenue || '0'),
    unitsSold: parseInt(row.units_sold || '0'),
  }));
}

/**
 * Calculate comparison metrics between two periods
 * Handles edge cases: zero values, negative margins, etc.
 */
export function calculateComparison(
  current: SalesMetrics,
  prior: SalesMetrics
): ComparisonMetrics['change'] {
  // Revenue comparison (always >= 0)
  const revenueChange = current.revenue - prior.revenue;
  const revenuePercent = prior.revenue > 0 
    ? (revenueChange / prior.revenue) * 100 
    : (current.revenue > 0 ? 100 : 0);
  
  // Margin comparison (can be negative, needs special handling)
  const marginChange = current.marginDollars - prior.marginDollars;
  let marginPercent: number;
  if (prior.marginDollars === 0) {
    // Prior period had zero margin
    if (current.marginDollars > 0) {
      marginPercent = 100; // Improvement from zero
    } else if (current.marginDollars < 0) {
      marginPercent = -100; // Decline from zero
    } else {
      marginPercent = 0; // Both zero
    }
  } else if (prior.marginDollars < 0 && current.marginDollars > 0) {
    // Prior was negative, current is positive - can't calculate meaningful %
    // Show 0% and let the dollar change speak for itself
    marginPercent = 0;
  } else if (prior.marginDollars < 0 && current.marginDollars < 0) {
    // Both negative - calculate % change (will be positive if improving, negative if worsening)
    marginPercent = (marginChange / Math.abs(prior.marginDollars)) * 100;
  } else {
    // Normal case: prior > 0
    marginPercent = (marginChange / prior.marginDollars) * 100;
  }
  
  // Units sold comparison (always >= 0)
  const unitsSoldChange = current.unitsSold - prior.unitsSold;
  const unitsSoldPercent = prior.unitsSold > 0
    ? (unitsSoldChange / prior.unitsSold) * 100
    : (current.unitsSold > 0 ? 100 : 0);
  
  // Order count comparison (always >= 0)
  const orderCountChange = current.orderCount - prior.orderCount;
  const orderCountPercent = prior.orderCount > 0
    ? (orderCountChange / prior.orderCount) * 100
    : (current.orderCount > 0 ? 100 : 0);
  
  return {
    revenue: revenueChange,
    revenuePercent,
    margin: marginChange,
    marginPercent,
    unitsSold: unitsSoldChange,
    unitsSoldPercent,
    orderCount: orderCountChange,
    orderCountPercent,
  };
}

/**
 * Get period report with comparison and tax report
 */
export async function getPeriodReport(
  period: string,
  dateRange: DateRange,
  comparisonRange?: DateRange,
  includeTaxReport: boolean = true
): Promise<PeriodReport> {
  const includePlatformFees =
    ['monthly', 'quarterly', 'yearly'].includes(period.toLowerCase());

  const metrics = await getSalesMetrics(dateRange, { includePlatformFees });
  const topSkus = await getTopSKUs(dateRange, 10);
  const topStores = await getTopStores(dateRange, 10);
  
  let comparison: ComparisonMetrics | undefined;
  if (comparisonRange) {
    const priorMetrics = await getSalesMetrics(comparisonRange, { includePlatformFees });
    const change = calculateComparison(metrics, priorMetrics);
    comparison = {
      current: metrics,
      prior: priorMetrics,
      change,
    };
  }
  
  let taxReport: TaxReportSummary | undefined;
  if (includeTaxReport) {
    const { getTaxReport } = await import('./taxReports.js');
    taxReport = await getTaxReport(dateRange);
  }
  
  return {
    period,
    from: dateRange.from.toISOString().split('T')[0],
    to: dateRange.to.toISOString().split('T')[0],
    metrics,
    topSkus,
    topStores,
    taxReport,
    comparison,
  };
}

/**
 * Get sales metrics aggregated by brand
 */
export async function getSalesByBrand(dateRange: DateRange): Promise<BrandSalesMetrics[]> {
  const from = dateRange.from.toISOString().split('T')[0];
  const to = dateRange.to.toISOString().split('T')[0];
  
  const result = await query<{
    brand: string | null;
    revenue: string;
    units_sold: string;
    gross_profit: string;
    shipping_profit: string;
    order_count: string;
  }>(
    `SELECT
      COALESCE(sc.brand, 'Unbranded') as brand,
      SUM(oi.line_total) as revenue,
      SUM(oi.quantity) as units_sold,
      SUM(oi.line_total) - SUM(
        COALESCE(
          (
            SELECT MIN(sp.cogs_price)
            FROM sku_pricing sp
            WHERE sp.normalized_sku = oi.normalized_sku
              AND sp.effective_from <= o.placed_at
              AND (sp.effective_to IS NULL OR sp.effective_to > o.placed_at)
          ),
          0
        ) * oi.quantity
      ) as gross_profit,
      SUM(COALESCE(o.shipping_profit, 0)) as shipping_profit,
      COUNT(DISTINCT o.id) as order_count
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
    WHERE o.placed_at >= $1::timestamp
      AND o.placed_at <= $2::timestamp
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
    GROUP BY COALESCE(sc.brand, 'Unbranded')
    ORDER BY revenue DESC`,
    [from, to]
  );
  
  return result.map(row => {
    const revenue = parseFloat(row.revenue || '0');
    const grossProfit = parseFloat(row.gross_profit || '0');
    const shippingProfit = parseFloat(row.shipping_profit || '0');
    const marginDollars = grossProfit + shippingProfit;
    const marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
    
    return {
      brand: row.brand || 'Unbranded',
      revenue,
      unitsSold: parseInt(row.units_sold || '0'),
      grossProfit,
      marginDollars,
      marginPercent,
      orderCount: parseInt(row.order_count || '0'),
    };
  });
}

/**
 * Get sales metrics aggregated by category
 */
export async function getSalesByCategory(dateRange: DateRange): Promise<CategorySalesMetrics[]> {
  const from = dateRange.from.toISOString().split('T')[0];
  const to = dateRange.to.toISOString().split('T')[0];
  
  const result = await query<{
    category: string | null;
    revenue: string;
    units_sold: string;
    gross_profit: string;
    shipping_profit: string;
    order_count: string;
  }>(
    `SELECT
      get_normalized_category(sc.category) as category,
      SUM(oi.line_total) as revenue,
      SUM(oi.quantity) as units_sold,
      SUM(oi.line_total) - SUM(
        COALESCE(
          (
            SELECT MIN(sp.cogs_price)
            FROM sku_pricing sp
            WHERE sp.normalized_sku = oi.normalized_sku
              AND sp.effective_from <= o.placed_at
              AND (sp.effective_to IS NULL OR sp.effective_to > o.placed_at)
          ),
          0
        ) * oi.quantity
      ) as gross_profit,
      SUM(COALESCE(o.shipping_profit, 0)) as shipping_profit,
      COUNT(DISTINCT o.id) as order_count
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
    WHERE o.placed_at >= $1::timestamp
      AND o.placed_at <= $2::timestamp
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
    GROUP BY get_normalized_category(sc.category)
    ORDER BY revenue DESC`,
    [from, to]
  );
  
  return result.map(row => {
    const revenue = parseFloat(row.revenue || '0');
    const grossProfit = parseFloat(row.gross_profit || '0');
    const shippingProfit = parseFloat(row.shipping_profit || '0');
    const marginDollars = grossProfit + shippingProfit;
    const marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
    
    return {
      category: row.category || 'Uncategorized',
      revenue,
      unitsSold: parseInt(row.units_sold || '0'),
      grossProfit,
      marginDollars,
      marginPercent,
      orderCount: parseInt(row.order_count || '0'),
    };
  });
}

/**
 * Get top brands for a date range
 */
export async function getTopBrands(dateRange: DateRange, limit: number = 10): Promise<BrandSalesMetrics[]> {
  const from = dateRange.from.toISOString().split('T')[0];
  const to = dateRange.to.toISOString().split('T')[0];
  
  const result = await query<{
    brand: string | null;
    revenue: string;
    units_sold: string;
    gross_profit: string;
    shipping_profit: string;
    order_count: string;
  }>(
    `SELECT
      COALESCE(sc.brand, 'Unbranded') as brand,
      SUM(oi.line_total) as revenue,
      SUM(oi.quantity) as units_sold,
      SUM(oi.line_total) - SUM(
        COALESCE(
          (
            SELECT MIN(sp.cogs_price)
            FROM sku_pricing sp
            WHERE sp.normalized_sku = oi.normalized_sku
              AND sp.effective_from <= o.placed_at
              AND (sp.effective_to IS NULL OR sp.effective_to > o.placed_at)
          ),
          0
        ) * oi.quantity
      ) as gross_profit,
      SUM(COALESCE(o.shipping_profit, 0)) as shipping_profit,
      COUNT(DISTINCT o.id) as order_count
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
    WHERE o.placed_at >= $1::timestamp
      AND o.placed_at <= $2::timestamp
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
    GROUP BY COALESCE(sc.brand, 'Unbranded')
    ORDER BY revenue DESC
    LIMIT $3`,
    [from, to, limit]
  );
  
  return result.map(row => {
    const revenue = parseFloat(row.revenue || '0');
    const grossProfit = parseFloat(row.gross_profit || '0');
    const shippingProfit = parseFloat(row.shipping_profit || '0');
    const marginDollars = grossProfit + shippingProfit;
    const marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
    
    return {
      brand: row.brand || 'Unbranded',
      revenue,
      unitsSold: parseInt(row.units_sold || '0'),
      grossProfit,
      marginDollars,
      marginPercent,
      orderCount: parseInt(row.order_count || '0'),
    };
  });
}

/**
 * Get top categories for a date range
 */
export async function getTopCategories(dateRange: DateRange, limit: number = 10): Promise<CategorySalesMetrics[]> {
  const from = dateRange.from.toISOString().split('T')[0];
  const to = dateRange.to.toISOString().split('T')[0];
  
  const result = await query<{
    category: string | null;
    revenue: string;
    units_sold: string;
    gross_profit: string;
    shipping_profit: string;
    order_count: string;
  }>(
    `SELECT
      COALESCE(sc.category, 'Uncategorized') as category,
      SUM(oi.line_total) as revenue,
      SUM(oi.quantity) as units_sold,
      SUM(oi.line_total) - SUM(
        COALESCE(
          (
            SELECT MIN(sp.cogs_price)
            FROM sku_pricing sp
            WHERE sp.normalized_sku = oi.normalized_sku
              AND sp.effective_from <= o.placed_at
              AND (sp.effective_to IS NULL OR sp.effective_to > o.placed_at)
          ),
          0
        ) * oi.quantity
      ) as gross_profit,
      SUM(COALESCE(o.shipping_profit, 0)) as shipping_profit,
      COUNT(DISTINCT o.id) as order_count
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
    WHERE o.placed_at >= $1::timestamp
      AND o.placed_at <= $2::timestamp
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')
    GROUP BY COALESCE(sc.category, 'Uncategorized')
    ORDER BY revenue DESC
    LIMIT $3`,
    [from, to, limit]
  );
  
  return result.map(row => {
    const revenue = parseFloat(row.revenue || '0');
    const grossProfit = parseFloat(row.gross_profit || '0');
    const shippingProfit = parseFloat(row.shipping_profit || '0');
    const marginDollars = grossProfit + shippingProfit;
    const marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
    
    return {
      category: row.category || 'Uncategorized',
      revenue,
      unitsSold: parseInt(row.units_sold || '0'),
      grossProfit,
      marginDollars,
      marginPercent,
      orderCount: parseInt(row.order_count || '0'),
    };
  });
}

