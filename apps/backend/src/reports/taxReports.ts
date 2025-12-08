/**
 * Sales Tax Reports
 * 
 * Generates sales tax reports by country and state for specified periods.
 */

import { query } from '../db.js';
import type { DateRange } from '../utils/dates.js';
import { normalizeCountry, normalizeState } from '../utils/geographic.js';

export interface TaxReportByLocation {
  country: string | null;
  state: string | null;
  orderCount: number;
  revenue: number;
  taxCollected: number;
  taxPercent: number;
}

export interface TaxReportSummary {
  totalTax: number;
  totalRevenue: number;
  averageTaxRate: number;
  byCountry: TaxReportByLocation[];
  byState: TaxReportByLocation[];
}

/**
 * Get sales tax report by country and state
 */
export async function getTaxReport(dateRange: DateRange): Promise<TaxReportSummary> {
  const from = dateRange.from.toISOString().split('T')[0];
  const to = dateRange.to.toISOString().split('T')[0];
  
  // Get totals
  const totals = await query<{
    total_tax: string;
    total_revenue: string;
  }>(
    `SELECT
      COALESCE(SUM(o.total_tax), 0) as total_tax,
      COALESCE(SUM(oi.line_total), 0) as total_revenue
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.placed_at >= $1::date
      AND o.placed_at <= $2::date`,
    [from, to]
  );
  
  const totalTax = parseFloat(totals[0]?.total_tax || '0');
  const totalRevenue = parseFloat(totals[0]?.total_revenue || '0');
  const averageTaxRate = totalRevenue > 0 ? (totalTax / totalRevenue) * 100 : 0;
  
  // Get tax by country
  const byCountry = await query<{
    country: string | null;
    order_count: string;
    revenue: string;
    tax_collected: string;
  }>(
    `SELECT
      o.shipping_country as country,
      COUNT(DISTINCT o.id) as order_count,
      COALESCE(SUM(oi.line_total), 0) as revenue,
      COALESCE(SUM(o.total_tax), 0) as tax_collected
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.placed_at >= $1::date
      AND o.placed_at <= $2::date
      AND o.shipping_country IS NOT NULL
    GROUP BY o.shipping_country
    ORDER BY tax_collected DESC`,
    [from, to]
  );
  
  // Get tax by state (within countries)
  const byState = await query<{
    country: string | null;
    state: string | null;
    order_count: string;
    revenue: string;
    tax_collected: string;
  }>(
    `SELECT
      o.shipping_country as country,
      o.shipping_state as state,
      COUNT(DISTINCT o.id) as order_count,
      COALESCE(SUM(oi.line_total), 0) as revenue,
      COALESCE(SUM(o.total_tax), 0) as tax_collected
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.placed_at >= $1::date
      AND o.placed_at <= $2::date
      AND o.shipping_country IS NOT NULL
      AND o.shipping_state IS NOT NULL
    GROUP BY o.shipping_country, o.shipping_state
    ORDER BY tax_collected DESC`,
    [from, to]
  );
  
  // Normalize and re-aggregate byCountry data
  const normalizedByCountryMap = byCountry.reduce((acc, row) => {
    const country = normalizeCountry(row.country);
    if (!acc[country]) {
      acc[country] = { orderCount: 0, revenue: 0, taxCollected: 0 };
    }
    acc[country].orderCount += parseInt(row.order_count || '0');
    acc[country].revenue += parseFloat(row.revenue || '0');
    acc[country].taxCollected += parseFloat(row.tax_collected || '0');
    return acc;
  }, {} as Record<string, { orderCount: number; revenue: number; taxCollected: number }>);

  // Normalize and re-aggregate byState data
  const normalizedByStateMap = byState.reduce((acc, row) => {
    const country = normalizeCountry(row.country);
    const state = normalizeState(row.state, country);
    const key = `${country}|${state}`;
    if (!acc[key]) {
      acc[key] = { country, state, orderCount: 0, revenue: 0, taxCollected: 0 };
    }
    acc[key].orderCount += parseInt(row.order_count || '0');
    acc[key].revenue += parseFloat(row.revenue || '0');
    acc[key].taxCollected += parseFloat(row.tax_collected || '0');
    return acc;
  }, {} as Record<string, { country: string; state: string; orderCount: number; revenue: number; taxCollected: number }>);

  return {
    totalTax,
    totalRevenue,
    averageTaxRate,
    byCountry: Object.entries(normalizedByCountryMap)
      .map(([country, data]) => {
        const taxPercent = data.revenue > 0 ? (data.taxCollected / data.revenue) * 100 : 0;
        return {
          country,
          state: null,
          orderCount: data.orderCount,
          revenue: data.revenue,
          taxCollected: data.taxCollected,
          taxPercent,
        };
      })
      .sort((a, b) => b.taxCollected - a.taxCollected),
    byState: Object.values(normalizedByStateMap)
      .map(data => {
        const taxPercent = data.revenue > 0 ? (data.taxCollected / data.revenue) * 100 : 0;
        return {
          country: data.country,
          state: data.state,
          orderCount: data.orderCount,
          revenue: data.revenue,
          taxCollected: data.taxCollected,
          taxPercent,
        };
      })
      .sort((a, b) => b.taxCollected - a.taxCollected),
  };
}

