/**
 * Daily Sales API Route (using materialized view)
 * GET /api/metrics/daily-sales - Get daily sales from optimized materialized view
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
  sku: z.string().optional(),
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

    let sql = `
      SELECT
        day,
        normalized_sku,
        units_sold,
        revenue,
        cogs,
        gross_profit
      FROM sku_sales_daily
      WHERE day >= $1 AND day <= $2
    `;

    const queryParams: unknown[] = [fromDate, toDate];

    if (params.sku) {
      sql += ` AND normalized_sku = $3`;
      queryParams.push(params.sku.toUpperCase());
    }

    sql += ` ORDER BY day DESC, revenue DESC LIMIT 1000`;

    const dailySales = await query<{
      day: string;
      normalized_sku: string;
      units_sold: string;
      revenue: string;
      cogs: string;
      gross_profit: string;
    }>(sql, queryParams);

    // Aggregate totals
    const totals = dailySales.reduce(
      (acc, row) => {
        acc.revenue += parseFloat(row.revenue || '0');
        acc.cogs += parseFloat(row.cogs || '0');
        acc.grossProfit += parseFloat(row.gross_profit || '0');
        acc.unitsSold += parseInt(row.units_sold || '0');
        return acc;
      },
      { revenue: 0, cogs: 0, grossProfit: 0, unitsSold: 0 }
    );

    return NextResponse.json({
      success: true,
      data: {
        daily: dailySales.map(row => ({
          day: row.day,
          sku: row.normalized_sku,
          unitsSold: parseInt(row.units_sold),
          revenue: parseFloat(row.revenue),
          cogs: parseFloat(row.cogs),
          grossProfit: parseFloat(row.gross_profit),
          marginPercent: parseFloat(row.revenue) > 0
            ? (parseFloat(row.gross_profit) / parseFloat(row.revenue)) * 100
            : 0,
        })),
        totals,
      },
    });
  } catch (error) {
    console.error('Error fetching daily sales:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch daily sales',
      },
      { status: 500 }
    );
  }
}

