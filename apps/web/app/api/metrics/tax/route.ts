/**
 * Tax Report API Route
 * GET /api/metrics/tax - Get sales tax breakdown by country and state
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';
import { normalizeCountry, normalizeState } from '@/lib/utils/geographic';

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
      WHERE o.placed_at >= $1 AND o.placed_at <= $2`,
      [fromDate, toDate]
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
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.shipping_country IS NOT NULL
      GROUP BY o.shipping_country
      ORDER BY tax_collected DESC`,
      [fromDate, toDate]
    );

    // Get tax by state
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
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.shipping_country IS NOT NULL
        AND o.shipping_state IS NOT NULL
      GROUP BY o.shipping_country, o.shipping_state
      ORDER BY tax_collected DESC`,
      [fromDate, toDate]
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

    return NextResponse.json({
      success: true,
      data: {
        totalTax,
        totalRevenue,
        averageTaxRate,
        byCountry: Object.entries(normalizedByCountryMap)
          .map(([country, data]) => ({
            country,
            orderCount: data.orderCount,
            revenue: data.revenue,
            taxCollected: data.taxCollected,
            taxPercent: data.revenue > 0 ? (data.taxCollected / data.revenue) * 100 : 0,
          }))
          .sort((a, b) => b.taxCollected - a.taxCollected),
        byState: Object.values(normalizedByStateMap)
          .map(data => ({
            country: data.country,
            state: data.state,
            orderCount: data.orderCount,
            revenue: data.revenue,
            taxCollected: data.taxCollected,
            taxPercent: data.revenue > 0 ? (data.taxCollected / data.revenue) * 100 : 0,
          }))
          .sort((a, b) => b.taxCollected - a.taxCollected),
      },
    });
  } catch (error) {
    console.error('Error fetching tax report:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch tax report',
      },
      { status: 500 }
    );
  }
}

