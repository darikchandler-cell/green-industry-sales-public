/**
 * Price History API Route
 * GET /api/metrics/price-history - Get price and COGS history for SKUs
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  sku: z.string().optional(),
  limit: z.string().transform(Number).default('100'),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    let sql = `
      SELECT
        sph.normalized_sku,
        sc.title,
        sph.effective_from,
        sph.effective_to,
        sph.cost_of_goods,
        sph.list_price,
        sph.source,
        sph.created_at
      FROM sku_price_history sph
      JOIN sku_catalog sc ON sc.normalized_sku = sph.normalized_sku
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    if (params.sku) {
      sql += ` AND sph.normalized_sku = $1`;
      queryParams.push(params.sku.toUpperCase());
    }

    sql += ` ORDER BY sph.normalized_sku, sph.effective_from DESC LIMIT $${queryParams.length + 1}`;
    queryParams.push(params.limit);

    const priceHistory = await query<{
      normalized_sku: string;
      title: string | null;
      effective_from: Date;
      effective_to: Date | null;
      cost_of_goods: string | null;
      list_price: string | null;
      source: string | null;
      created_at: Date;
    }>(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: priceHistory.map(row => ({
        sku: row.normalized_sku,
        title: row.title,
        effectiveFrom: row.effective_from,
        effectiveTo: row.effective_to,
        cogs: row.cost_of_goods ? parseFloat(row.cost_of_goods) : null,
        listPrice: row.list_price ? parseFloat(row.list_price) : null,
        source: row.source,
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    console.error('Error fetching price history:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch price history',
      },
      { status: 500 }
    );
  }
}

