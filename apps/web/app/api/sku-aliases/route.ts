/**
 * SKU Aliases API Route
 * GET /api/sku-aliases - Get all SKU aliases
 * POST /api/sku-aliases - Create new SKU alias
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../middleware';
import { z } from 'zod';

const getSchema = z.object({
  limit: z.string().transform(Number).default('100'),
  offset: z.string().transform(Number).default('0'),
  search: z.string().optional(),
});

const postSchema = z.object({
  rawSku: z.string().min(1),
  normalizedSku: z.string().min(1),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = getSchema.parse(Object.fromEntries(searchParams));

    let sql = `
      SELECT
        sa.id,
        sa.raw_sku as "rawSku",
        sa.normalized_sku as "normalizedSku",
        sc.title,
        sa.created_at as "createdAt"
      FROM sku_aliases sa
      JOIN sku_catalog sc ON sc.normalized_sku = sa.normalized_sku
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.search) {
      sql += ` AND (sa.raw_sku ILIKE $${paramIndex} OR sa.normalized_sku ILIKE $${paramIndex} OR sc.title ILIKE $${paramIndex})`;
      queryParams.push(`%${params.search}%`);
      paramIndex++;
    }

    // Get total count
    const countSql = `SELECT COUNT(*) as count FROM (${sql}) as subquery`;
    const countResult = await query<{ count: string }>(countSql, queryParams);
    const total = parseInt(countResult[0]?.count || '0');

    sql += ` ORDER BY sa.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(params.limit, params.offset);

    const aliases = await query(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: {
        items: aliases,
        total,
      },
    });
  } catch (error) {
    console.error('Error fetching SKU aliases:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch SKU aliases',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const body = await request.json();
    const { rawSku, normalizedSku } = postSchema.parse(body);

    // Check if normalized SKU exists in catalog
    const catalogCheck = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM sku_catalog WHERE normalized_sku = $1`,
      [normalizedSku.toUpperCase()]
    );

    if (parseInt(catalogCheck[0]?.count || '0') === 0) {
      return NextResponse.json(
        { success: false, error: 'Normalized SKU does not exist in catalog' },
        { status: 400 }
      );
    }

    // Insert alias
    const result = await query<{ id: number }>(
      `INSERT INTO sku_aliases (raw_sku, normalized_sku)
      VALUES ($1, $2)
      ON CONFLICT (raw_sku, normalized_sku) DO NOTHING
      RETURNING id`,
      [rawSku, normalizedSku.toUpperCase()]
    );

    if (result.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Alias already exists' },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id: result[0].id },
    });
  } catch (error) {
    console.error('Error creating SKU alias:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create SKU alias',
      },
      { status: 500 }
    );
  }
}

