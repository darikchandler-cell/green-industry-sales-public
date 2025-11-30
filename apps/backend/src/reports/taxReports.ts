/**
 * Sales Tax Reports
 * 
 * Generates sales tax reports by country and state for specified periods.
 */

import { query } from '../db.js';
import type { DateRange } from '../utils/dates.js';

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
  
  return {
    totalTax,
    totalRevenue,
    averageTaxRate,
    byCountry: byCountry.map(row => {
      const revenue = parseFloat(row.revenue || '0');
      const taxCollected = parseFloat(row.tax_collected || '0');
      const taxPercent = revenue > 0 ? (taxCollected / revenue) * 100 : 0;
      
      return {
        country: row.country,
        state: null,
        orderCount: parseInt(row.order_count || '0'),
        revenue,
        taxCollected,
        taxPercent,
      };
    }),
    byState: byState.map(row => {
      const revenue = parseFloat(row.revenue || '0');
      const taxCollected = parseFloat(row.tax_collected || '0');
      const taxPercent = revenue > 0 ? (taxCollected / revenue) * 100 : 0;
      
      return {
        country: row.country,
        state: row.state,
        orderCount: parseInt(row.order_count || '0'),
        revenue,
        taxCollected,
        taxPercent,
      };
    }),
  };
}

