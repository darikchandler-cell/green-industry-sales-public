/**
 * Google Ads Spend API Route
 * GET /api/google-ads/spend - Get ad spend data
 * POST /api/google-ads/spend - Create/update ad spend data
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  credentialId: z.string().optional(),
  storeId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

const createSchema = z.object({
  credentialId: z.number().int().positive(),
  storeId: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  spend: z.number().nonnegative(),
  impressions: z.number().int().nonnegative().optional(),
  clicks: z.number().int().nonnegative().optional(),
  conversions: z.number().nonnegative().optional(),
  metadata: z.record(z.unknown()).optional().nullable(),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    let sql = `
      SELECT 
        gas.id,
        gas.uuid,
        gas.credential_id as "credentialId",
        gas.store_id as "storeId",
        gas.date,
        gas.spend,
        gas.impressions,
        gas.clicks,
        gas.conversions,
        gas.cost_per_click as "costPerClick",
        gas.click_through_rate as "clickThroughRate",
        gas.conversion_rate as "conversionRate",
        gas.metadata,
        gas.created_at as "createdAt",
        gas.updated_at as "updatedAt",
        c.name as "credentialName",
        s.name as "storeName",
        s.code as "storeCode"
      FROM google_ads_spend gas
      JOIN credentials c ON c.id = gas.credential_id
      JOIN stores s ON s.id = gas.store_id
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.credentialId) {
      sql += ` AND gas.credential_id = $${paramIndex}`;
      queryParams.push(parseInt(params.credentialId));
      paramIndex++;
    }

    if (params.storeId) {
      sql += ` AND gas.store_id = $${paramIndex}`;
      queryParams.push(parseInt(params.storeId));
      paramIndex++;
    }

    if (params.from) {
      sql += ` AND gas.date >= $${paramIndex}`;
      queryParams.push(params.from);
      paramIndex++;
    }

    if (params.to) {
      sql += ` AND gas.date <= $${paramIndex}`;
      queryParams.push(params.to);
      paramIndex++;
    }

    sql += ` ORDER BY gas.date DESC, c.name, s.name`;

    const spendData = await query(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: spendData,
    });
  } catch (error) {
    console.error('Error fetching ad spend:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch ad spend',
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
    const data = createSchema.parse(body);

    // Verify credential exists and is google-ads type
    const credential = await queryOne<{ id: number; providerType: string }>(
      `SELECT id, provider_type as "providerType" FROM credentials WHERE id = $1`,
      [data.credentialId]
    );

    if (!credential) {
      return NextResponse.json(
        { success: false, error: 'Credential not found' },
        { status: 404 }
      );
    }

    if (credential.providerType !== 'google-ads') {
      return NextResponse.json(
        { success: false, error: 'Credential must be of type google-ads' },
        { status: 400 }
      );
    }

    // Verify store exists
    const store = await queryOne<{ id: number }>(
      `SELECT id FROM stores WHERE id = $1`,
      [data.storeId]
    );

    if (!store) {
      return NextResponse.json(
        { success: false, error: 'Store not found' },
        { status: 404 }
      );
    }

    // Calculate derived metrics
    const costPerClick = data.clicks && data.clicks > 0 
      ? data.spend / data.clicks 
      : null;
    const clickThroughRate = data.impressions && data.impressions > 0 && data.clicks
      ? (data.clicks / data.impressions) * 100
      : null;
    const conversionRate = data.clicks && data.clicks > 0 && data.conversions
      ? (data.conversions / data.clicks) * 100
      : null;

    // Upsert (insert or update)
    const result = await queryOne<{ id: number; uuid: string }>(
      `INSERT INTO google_ads_spend (
        credential_id, store_id, date, spend, impressions, clicks, conversions,
        cost_per_click, click_through_rate, conversion_rate, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (credential_id, store_id, date)
      DO UPDATE SET
        spend = EXCLUDED.spend,
        impressions = EXCLUDED.impressions,
        clicks = EXCLUDED.clicks,
        conversions = EXCLUDED.conversions,
        cost_per_click = EXCLUDED.cost_per_click,
        click_through_rate = EXCLUDED.click_through_rate,
        conversion_rate = EXCLUDED.conversion_rate,
        metadata = EXCLUDED.metadata,
        updated_at = NOW()
      RETURNING id, uuid`,
      [
        data.credentialId,
        data.storeId,
        data.date,
        data.spend,
        data.impressions || 0,
        data.clicks || 0,
        data.conversions || 0,
        costPerClick,
        clickThroughRate,
        conversionRate,
        data.metadata ? JSON.stringify(data.metadata) : null,
      ]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Failed to save ad spend data' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          id: result.id,
          uuid: result.uuid,
          credentialId: data.credentialId,
          storeId: data.storeId,
          date: data.date,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error saving ad spend:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to save ad spend',
      },
      { status: 500 }
    );
  }
}

