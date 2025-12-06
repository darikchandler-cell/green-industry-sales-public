/**
 * Comparison Metrics API Route
 * GET /api/metrics/comparison - Get period comparisons (WoW, MoM, YoY)
 * 
 * Performance: Cached for 30 seconds to reduce database load
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';
import {
  calculateRevenue,
  calculateCOGSAndGrossProfit,
  getOrderCount,
  getUnitsSold,
} from '@/lib/metrics-calculations';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
  compareFrom: z.string(),
  compareTo: z.string(),
});

async function getMetrics(from: Date, to: Date) {
  // Use standardized calculation functions for consistency
  const [revenueMetrics, cogsMetrics, orderCount, unitsSold] = await Promise.all([
    calculateRevenue(from, to),
    calculateCOGSAndGrossProfit(from, to),
    getOrderCount(from, to),
    getUnitsSold(from, to),
  ]);

  // Calculate gross profit: regular gross profit + custom revenue (custom orders have no COGS, so 100% margin)
  const grossProfit = cogsMetrics.grossProfit + revenueMetrics.customRevenue;

  return {
    revenue: revenueMetrics.totalRevenue,
    orders: orderCount.totalOrders,
    unitsSold,
    grossProfit, // Gross profit includes custom orders (100% margin)
  };
}

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    const fromDate = new Date(params.from);
    const toDate = new Date(params.to);
    toDate.setUTCHours(23, 59, 59, 999);

    const compareFromDate = new Date(params.compareFrom);
    const compareToDate = new Date(params.compareTo);
    compareToDate.setUTCHours(23, 59, 59, 999);

    const [current, prior] = await Promise.all([
      getMetrics(fromDate, toDate),
      getMetrics(compareFromDate, compareToDate),
    ]);

    const calculateChange = (current: number, prior: number) => {
      const change = current - prior;
      const percent = prior > 0 ? (change / prior) * 100 : (current > 0 ? 100 : 0);
      return { change, percent };
    };

    return NextResponse.json({
      success: true,
      data: {
        current,
        prior,
        changes: {
          revenue: calculateChange(current.revenue, prior.revenue),
          orders: calculateChange(current.orders, prior.orders),
          unitsSold: calculateChange(current.unitsSold, prior.unitsSold),
          grossProfit: calculateChange(current.grossProfit, prior.grossProfit),
        },
      },
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch (error) {
    console.error('Error fetching comparison metrics:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch comparison metrics',
      },
      { status: 500 }
    );
  }
}

