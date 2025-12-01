/**
 * SKU Metrics API Route
 * GET /api/metrics/sku/[sku] - Get per-SKU metrics for date range
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: { sku: string } }
) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const queryParams = querySchema.parse(Object.fromEntries(searchParams));

    const normalizedSku = params.sku.toUpperCase();

    const metrics = await query<{
      day: string;
      units_sold: string;
      revenue: string;
      cogs: string;
      gross_profit: string;
    }>(
      `SELECT
        day, units_sold, revenue, cogs, gross_profit
      FROM sku_sales_daily
      WHERE normalized_sku = $1 AND day >= $2 AND day <= $3
      ORDER BY day DESC`,
      [normalizedSku, queryParams.from, queryParams.to]
    );

    const totals = metrics.reduce(
      (acc, row) => {
        acc.revenue += parseFloat(row.revenue || '0');
        acc.grossProfit += parseFloat(row.gross_profit || '0');
        acc.unitsSold += parseInt(row.units_sold || '0');
        return acc;
      },
      { revenue: 0, grossProfit: 0, unitsSold: 0 }
    );

    return NextResponse.json({
      success: true,
      data: {
        normalizedSku,
        from: queryParams.from,
        to: queryParams.to,
        ...totals,
        daily: metrics.map(row => ({
          day: row.day,
          unitsSold: parseInt(row.units_sold || '0'),
          revenue: parseFloat(row.revenue || '0'),
          grossProfit: parseFloat(row.gross_profit || '0'),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching SKU metrics:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'from and to query parameters are required' },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch SKU metrics',
      },
      { status: 500 }
    );
  }
}

