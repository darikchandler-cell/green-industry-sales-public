/**
 * Sales Summary Queries
 * 
 * Functions to query sales data and calculate comparisons (WoW, MoM, YoY, QoQ)
 */

import { query } from '../db.js';
import type { DateRange } from '../utils/dates.js';

export interface SalesMetrics {
  revenue: number;
  grossProfit: number;
  unitsSold: number;
  orderCount: number;
}

export interface ComparisonMetrics {
  current: SalesMetrics;
  prior: SalesMetrics;
  change: {
    revenue: number;
    revenuePercent: number;
    grossProfit: number;
    grossProfitPercent: number;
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
}

export interface TopStore {
  storeCode: string;
  storeName: string;
  revenue: number;
  unitsSold: number;
}

export interface PeriodReport {
  period: string;
  from: string;
  to: string;
  metrics: SalesMetrics;
  topSkus: TopSKU[];
  topStores: TopStore[];
  comparison?: ComparisonMetrics;
}

/**
 * Get sales metrics for a date range
 */
export async function getSalesMetrics(dateRange: DateRange): Promise<SalesMetrics> {
  const from = dateRange.from.toISOString().split('T')[0];
  const to = dateRange.to.toISOString().split('T')[0];
  
  const result = await query<{
    revenue: string;
    gross_profit: string;
    units_sold: string;
    order_count: string;
  }>(
    `SELECT
      COALESCE(SUM(oi.line_total), 0) as revenue,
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
      COALESCE(SUM(oi.quantity), 0) as units_sold,
      COUNT(DISTINCT o.id) as order_count
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.placed_at >= $1::date
      AND o.placed_at <= $2::date`,
    [from, to]
  );
  
  const row = result[0];
  return {
    revenue: parseFloat(row?.revenue || '0'),
    grossProfit: parseFloat(row?.gross_profit || '0'),
    unitsSold: parseInt(row?.units_sold || '0'),
    orderCount: parseInt(row?.order_count || '0'),
  };
}

/**
 * Get top SKUs for a date range
 */
export async function getTopSKUs(dateRange: DateRange, limit: number = 10): Promise<TopSKU[]> {
  const from = dateRange.from.toISOString().split('T')[0];
  const to = dateRange.to.toISOString().split('T')[0];
  
  const result = await query<{
    normalized_sku: string;
    title: string | null;
    revenue: string;
    units_sold: string;
    gross_profit: string;
  }>(
    `SELECT
      oi.normalized_sku,
      MAX(sc.title) as title,
      SUM(oi.line_total) as revenue,
      SUM(oi.quantity) as units_sold,
      SUM(oi.line_total) - SUM(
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
      ) as gross_profit
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
    WHERE o.placed_at >= $1::date
      AND o.placed_at <= $2::date
    GROUP BY oi.normalized_sku
    ORDER BY revenue DESC
    LIMIT $3`,
    [from, to, limit]
  );
  
  return result.map(row => ({
    normalizedSku: row.normalized_sku,
    title: row.title,
    revenue: parseFloat(row.revenue || '0'),
    unitsSold: parseInt(row.units_sold || '0'),
    grossProfit: parseFloat(row.gross_profit || '0'),
  }));
}

/**
 * Get top stores for a date range
 */
export async function getTopStores(dateRange: DateRange, limit: number = 10): Promise<TopStore[]> {
  const from = dateRange.from.toISOString().split('T')[0];
  const to = dateRange.to.toISOString().split('T')[0];
  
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
    WHERE o.placed_at >= $1::date
      AND o.placed_at <= $2::date
    GROUP BY s.id, s.code, s.name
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
 */
export function calculateComparison(
  current: SalesMetrics,
  prior: SalesMetrics
): ComparisonMetrics['change'] {
  const revenueChange = current.revenue - prior.revenue;
  const revenuePercent = prior.revenue > 0 
    ? (revenueChange / prior.revenue) * 100 
    : (current.revenue > 0 ? 100 : 0);
  
  const grossProfitChange = current.grossProfit - prior.grossProfit;
  const grossProfitPercent = prior.grossProfit > 0
    ? (grossProfitChange / prior.grossProfit) * 100
    : (current.grossProfit > 0 ? 100 : 0);
  
  const unitsSoldChange = current.unitsSold - prior.unitsSold;
  const unitsSoldPercent = prior.unitsSold > 0
    ? (unitsSoldChange / prior.unitsSold) * 100
    : (current.unitsSold > 0 ? 100 : 0);
  
  const orderCountChange = current.orderCount - prior.orderCount;
  const orderCountPercent = prior.orderCount > 0
    ? (orderCountChange / prior.orderCount) * 100
    : (current.orderCount > 0 ? 100 : 0);
  
  return {
    revenue: revenueChange,
    revenuePercent,
    grossProfit: grossProfitChange,
    grossProfitPercent,
    unitsSold: unitsSoldChange,
    unitsSoldPercent,
    orderCount: orderCountChange,
    orderCountPercent,
  };
}

/**
 * Get period report with comparison
 */
export async function getPeriodReport(
  period: string,
  dateRange: DateRange,
  comparisonRange?: DateRange
): Promise<PeriodReport> {
  const metrics = await getSalesMetrics(dateRange);
  const topSkus = await getTopSKUs(dateRange, 10);
  const topStores = await getTopStores(dateRange, 10);
  
  let comparison: ComparisonMetrics | undefined;
  if (comparisonRange) {
    const priorMetrics = await getSalesMetrics(comparisonRange);
    const change = calculateComparison(metrics, priorMetrics);
    comparison = {
      current: metrics,
      prior: priorMetrics,
      change,
    };
  }
  
  return {
    period,
    from: dateRange.from.toISOString().split('T')[0],
    to: dateRange.to.toISOString().split('T')[0],
    metrics,
    topSkus,
    topStores,
    comparison,
  };
}

