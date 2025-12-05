/**
 * COGS Pricing Grouped API Route
 * GET /api/cogs/grouped - Get SKU pricing grouped by SKU with nested vendor prices
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const getSchema = z.object({
  limit: z.string().transform(Number).default('50'),
  offset: z.string().transform(Number).default('0'),
  search: z.string().optional(),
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

interface VendorPrice {
  id: number;
  vendor: string;
  cogsPrice: number;
  effectiveFrom: Date;
  source: string;
}

interface GroupedSku {
  normalizedSku: string;
  title: string | null;
  lowestPrice: number;
  vendorCount: number;
  vendors: VendorPrice[];
}

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = getSchema.parse(Object.fromEntries(searchParams));

    // Build search condition
    let searchCondition = '';
    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.search) {
      const normalizedSearch = normalizeSku(params.search);
      searchCondition = `AND (sp.normalized_sku ILIKE $${paramIndex} OR sc.title ILIKE $${paramIndex + 1})`;
      queryParams.push(`%${normalizedSearch}%`, `%${params.search}%`);
      paramIndex += 2;
    }

    // Get unique SKUs with their info (for pagination)
    const skuCountSql = `
      SELECT COUNT(DISTINCT sp.normalized_sku) as count
      FROM sku_pricing sp
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = sp.normalized_sku
      WHERE (sp.effective_to IS NULL OR sp.effective_to > NOW())
      ${searchCondition}
    `;
    const countResult = await query<{ count: string }>(skuCountSql, queryParams);
    const total = parseInt(countResult[0]?.count || '0');

    // Get paginated list of unique SKUs
    const skuListSql = `
      SELECT DISTINCT 
        sp.normalized_sku as "normalizedSku",
        sc.title,
        MIN(sp.cogs_price) as "lowestPrice",
        COUNT(DISTINCT sp.vendor) as "vendorCount"
      FROM sku_pricing sp
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = sp.normalized_sku
      WHERE (sp.effective_to IS NULL OR sp.effective_to > NOW())
      ${searchCondition}
      GROUP BY sp.normalized_sku, sc.title
      ORDER BY sp.normalized_sku ASC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;
    queryParams.push(params.limit, params.offset);

    const skuList = await query<{
      normalizedSku: string;
      title: string | null;
      lowestPrice: number;
      vendorCount: number;
    }>(skuListSql, queryParams);

    if (skuList.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          items: [],
          total,
        },
      });
    }

    // Get all vendor prices for these SKUs
    const skuValues = skuList.map(s => s.normalizedSku);
    const placeholders = skuValues.map((_, i) => `$${i + 1}`).join(', ');
    
    const vendorsSql = `
      SELECT
        sp.id,
        sp.normalized_sku as "normalizedSku",
        sp.vendor,
        sp.cogs_price as "cogsPrice",
        sp.effective_from as "effectiveFrom",
        sp.source
      FROM sku_pricing sp
      WHERE sp.normalized_sku IN (${placeholders})
        AND (sp.effective_to IS NULL OR sp.effective_to > NOW())
      ORDER BY sp.normalized_sku, sp.cogs_price ASC
    `;
    
    const vendorPrices = await query<{
      id: number;
      normalizedSku: string;
      vendor: string;
      cogsPrice: number;
      effectiveFrom: Date;
      source: string;
    }>(vendorsSql, skuValues);

    // Group vendors by SKU
    const vendorsBysku = new Map<string, VendorPrice[]>();
    for (const vp of vendorPrices) {
      const existing = vendorsBysku.get(vp.normalizedSku) || [];
      existing.push({
        id: vp.id,
        vendor: vp.vendor,
        cogsPrice: vp.cogsPrice,
        effectiveFrom: vp.effectiveFrom,
        source: vp.source,
      });
      vendorsBysku.set(vp.normalizedSku, existing);
    }

    // Build final grouped response
    const items: GroupedSku[] = skuList.map(sku => ({
      normalizedSku: sku.normalizedSku,
      title: sku.title,
      lowestPrice: Number(sku.lowestPrice),
      vendorCount: Number(sku.vendorCount),
      vendors: vendorsBysku.get(sku.normalizedSku) || [],
    }));

    return NextResponse.json({
      success: true,
      data: {
        items,
        total,
      },
    });
  } catch (error) {
    console.error('Error fetching grouped COGS pricing:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch COGS pricing',
      },
      { status: 500 }
    );
  }
}

