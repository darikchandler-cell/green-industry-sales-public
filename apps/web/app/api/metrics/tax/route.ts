/**
 * Tax Report API Route
 * GET /api/metrics/tax - Get sales tax breakdown by country and state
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

    return NextResponse.json({
      success: true,
      data: {
        totalTax,
        totalRevenue,
        averageTaxRate,
        byCountry: byCountry.map(row => {
          const revenue = parseFloat(row.revenue || '0');
          const taxCollected = parseFloat(row.tax_collected || '0');
          return {
            country: row.country,
            orderCount: parseInt(row.order_count || '0'),
            revenue,
            taxCollected,
            taxPercent: revenue > 0 ? (taxCollected / revenue) * 100 : 0,
          };
        }),
        byState: byState.map(row => {
          const revenue = parseFloat(row.revenue || '0');
          const taxCollected = parseFloat(row.tax_collected || '0');
          return {
            country: row.country,
            state: row.state,
            orderCount: parseInt(row.order_count || '0'),
            revenue,
            taxCollected,
            taxPercent: revenue > 0 ? (taxCollected / revenue) * 100 : 0,
          };
        }),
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

