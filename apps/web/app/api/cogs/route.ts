/**
 * COGS Pricing API Route
 * GET /api/cogs - Get all SKU pricing with search/pagination
 * POST /api/cogs - Create new SKU pricing (auto-normalizes SKU)
 * DELETE /api/cogs?sku=XXX - Delete ALL pricing for a SKU
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../middleware';
import { z } from 'zod';

// Known vendors list
export const VENDORS = [
  'Ewing',
  'SiteOne',
  'Imperial',
  'HomeDepot',
  'EverydropMeters',
  'Trade',
  'HorizonDistributors',
  'SetCOGS',
] as const;

const getSchema = z.object({
  limit: z.string().transform(Number).default('50'),
  offset: z.string().transform(Number).default('0'),
  search: z.string().optional(),
  vendor: z.string().optional(),
  activeOnly: z.string().transform(v => v === 'true').default('true'),
});

const postSchema = z.object({
  sku: z.string().min(1, 'SKU is required'),
  vendor: z.string().min(1, 'Vendor is required'),
  cogsPrice: z.number().positive('Price must be positive'),
});

/**
 * Normalize SKU: trim, uppercase, remove non-alphanumeric
 */
function normalizeSku(raw: string): string {
  if (!raw || typeof raw !== 'string') {
    return '';
  }
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = getSchema.parse(Object.fromEntries(searchParams));

    let sql = `
      SELECT
        sp.id,
        sp.uuid,
        sp.normalized_sku as "normalizedSku",
        sp.vendor,
        sp.cogs_price as "cogsPrice",
        sp.effective_from as "effectiveFrom",
        sp.effective_to as "effectiveTo",
        sp.source,
        sp.created_at as "createdAt",
        sc.title
      FROM sku_pricing sp
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = sp.normalized_sku
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    // Filter active only (no effective_to or effective_to in future)
    if (params.activeOnly) {
      sql += ` AND (sp.effective_to IS NULL OR sp.effective_to > NOW())`;
    }

    if (params.search) {
      const normalizedSearch = normalizeSku(params.search);
      sql += ` AND (sp.normalized_sku ILIKE $${paramIndex} OR sc.title ILIKE $${paramIndex + 1})`;
      queryParams.push(`%${normalizedSearch}%`, `%${params.search}%`);
      paramIndex += 2;
    }

    if (params.vendor) {
      sql += ` AND sp.vendor = $${paramIndex}`;
      queryParams.push(params.vendor);
      paramIndex++;
    }

    // Get total count
    const countSql = `SELECT COUNT(*) as count FROM (${sql}) as subquery`;
    const countResult = await query<{ count: string }>(countSql, queryParams);
    const total = parseInt(countResult[0]?.count || '0');

    sql += ` ORDER BY sp.normalized_sku ASC, sp.vendor ASC, sp.effective_from DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(params.limit, params.offset);

    const pricing = await query(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: {
        items: pricing,
        total,
      },
    });
  } catch (error) {
    console.error('Error fetching COGS pricing:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch COGS pricing',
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
    const { sku, vendor, cogsPrice } = postSchema.parse(body);

    // Normalize the SKU
    const normalizedSku = normalizeSku(sku);
    if (!normalizedSku) {
      return NextResponse.json(
        { success: false, error: 'Invalid SKU after normalization' },
        { status: 400 }
      );
    }

    // Check if SKU exists in catalog, create if not
    const catalogCheck = await queryOne<{ normalized_sku: string }>(
      `SELECT normalized_sku FROM sku_catalog WHERE normalized_sku = $1`,
      [normalizedSku]
    );

    if (!catalogCheck) {
      // Create SKU in catalog
      await query(
        `INSERT INTO sku_catalog (normalized_sku, raw_example_sku)
         VALUES ($1, $2)
         ON CONFLICT (normalized_sku) DO NOTHING`,
        [normalizedSku, sku]
      );
    }

    // Check for existing active pricing for this SKU+vendor
    const existingPricing = await queryOne<{ id: number; cogs_price: number }>(
      `SELECT id, cogs_price 
       FROM sku_pricing 
       WHERE normalized_sku = $1 
         AND vendor = $2 
         AND (effective_to IS NULL OR effective_to > NOW())`,
      [normalizedSku, vendor]
    );

    const now = new Date();

    if (existingPricing) {
      // Close existing record and create new version
      await query(
        `UPDATE sku_pricing
         SET effective_to = $1
         WHERE normalized_sku = $2
           AND vendor = $3
           AND (effective_to IS NULL OR effective_to > $1)`,
        [now, normalizedSku, vendor]
      );
    }

    // Insert new pricing record
    const result = await query<{ id: number; uuid: string }>(
      `INSERT INTO sku_pricing (
        normalized_sku, vendor, cogs_price, effective_from, source
      ) VALUES ($1, $2, $3, $4, $5)
      RETURNING id, uuid`,
      [normalizedSku, vendor, cogsPrice, now, 'manual']
    );

    return NextResponse.json({
      success: true,
      data: {
        id: result[0].id,
        uuid: result[0].uuid,
        normalizedSku,
        vendor,
        cogsPrice,
        effectiveFrom: now,
        isUpdate: !!existingPricing,
      },
    });
  } catch (error) {
    console.error('Error creating COGS pricing:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create COGS pricing',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const sku = searchParams.get('sku');

    if (!sku) {
      return NextResponse.json(
        { success: false, error: 'SKU parameter is required' },
        { status: 400 }
      );
    }

    // Normalize the SKU
    const normalizedSku = normalizeSku(sku);
    if (!normalizedSku) {
      return NextResponse.json(
        { success: false, error: 'Invalid SKU after normalization' },
        { status: 400 }
      );
    }

    // Check if SKU exists in pricing table
    const existingPricing = await query<{ id: number }>(
      `SELECT id FROM sku_pricing WHERE normalized_sku = $1`,
      [normalizedSku]
    );

    if (existingPricing.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No pricing records found for this SKU' },
        { status: 404 }
      );
    }

    // Hard delete all pricing records for this SKU
    const result = await query<{ count: string }>(
      `WITH deleted AS (
        DELETE FROM sku_pricing WHERE normalized_sku = $1 RETURNING id
      ) SELECT COUNT(*) as count FROM deleted`,
      [normalizedSku]
    );

    const deletedCount = parseInt(result[0]?.count || '0');

    return NextResponse.json({
      success: true,
      data: {
        normalizedSku,
        deletedCount,
        message: `Deleted ${deletedCount} pricing record(s) for SKU ${normalizedSku}`,
      },
    });
  } catch (error) {
    console.error('Error deleting COGS pricing:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete COGS pricing',
      },
      { status: 500 }
    );
  }
}

