/**
 * Catalog/Inventory Analysis API Route
 * GET /api/metrics/catalog - Get SKU catalog and inventory analysis
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

// Helper to normalize category (matches database function logic)
function getNormalizedCategory(category: string | null): string {
  if (!category) return 'Uncategorized';
  return category.trim();
}

const querySchema = z.object({
  limit: z.string().transform(Number).default('50'),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    // Get catalog with sales performance
    const catalog = await query<{
      normalized_sku: string;
      title: string | null;
      category: string | null;
      brand: string | null;
      total_revenue: string;
      total_units: string;
      total_orders: string;
      first_sale: Date | null;
      last_sale: Date | null;
      current_cogs: string | null;
      current_list_price: string | null;
    }>(
      `SELECT
        sc.normalized_sku,
        sc.title,
        sc.category,
        sc.brand,
        COALESCE(SUM(oi.line_total), 0) as total_revenue,
        COALESCE(SUM(oi.quantity), 0) as total_units,
        COUNT(DISTINCT o.id) as total_orders,
        MIN(o.placed_at) as first_sale,
        MAX(o.placed_at) as last_sale,
        (
          SELECT sph.cost_of_goods
          FROM sku_price_history sph
          WHERE sph.normalized_sku = sc.normalized_sku
            AND sph.effective_from <= NOW()
            AND (sph.effective_to IS NULL OR sph.effective_to > NOW())
          ORDER BY sph.effective_from DESC
          LIMIT 1
        ) as current_cogs,
        (
          SELECT sph.list_price
          FROM sku_price_history sph
          WHERE sph.normalized_sku = sc.normalized_sku
            AND sph.effective_from <= NOW()
            AND (sph.effective_to IS NULL OR sph.effective_to > NOW())
          ORDER BY sph.effective_from DESC
          LIMIT 1
        ) as current_list_price
      FROM sku_catalog sc
      LEFT JOIN order_items oi ON oi.normalized_sku = sc.normalized_sku
      LEFT JOIN orders o ON o.id = oi.order_id
      GROUP BY sc.normalized_sku, sc.title, sc.category, sc.brand
      ORDER BY total_revenue DESC
      LIMIT $1`,
      [params.limit]
    );

    // Get category breakdown (using normalized categories)
    const categoryBreakdown = await query<{
      category: string | null;
      sku_count: string;
      total_revenue: string;
      total_units: string;
    }>(
      `SELECT
        get_normalized_category(sc.category) as category,
        COUNT(DISTINCT sc.normalized_sku) as sku_count,
        COALESCE(SUM(oi.line_total), 0) as total_revenue,
        COALESCE(SUM(oi.quantity), 0) as total_units
      FROM sku_catalog sc
      LEFT JOIN order_items oi ON oi.normalized_sku = sc.normalized_sku
      LEFT JOIN orders o ON o.id = oi.order_id
      GROUP BY get_normalized_category(sc.category)
      ORDER BY total_revenue DESC`,
      []
    );

    // Get brand breakdown
    const brandBreakdown = await query<{
      brand: string | null;
      sku_count: string;
      total_revenue: string;
      total_units: string;
    }>(
      `SELECT
        sc.brand,
        COUNT(DISTINCT sc.normalized_sku) as sku_count,
        COALESCE(SUM(oi.line_total), 0) as total_revenue,
        COALESCE(SUM(oi.quantity), 0) as total_units
      FROM sku_catalog sc
      LEFT JOIN order_items oi ON oi.normalized_sku = sc.normalized_sku
      LEFT JOIN orders o ON o.id = oi.order_id
      GROUP BY sc.brand
      ORDER BY total_revenue DESC`,
      []
    );

    // Get SKUs with no sales
    const inactiveSkus = await query<{
      normalized_sku: string;
      title: string | null;
      category: string | null;
      brand: string | null;
    }>(
      `SELECT
        sc.normalized_sku,
        sc.title,
        sc.category,
        sc.brand
      FROM sku_catalog sc
      LEFT JOIN order_items oi ON oi.normalized_sku = sc.normalized_sku
      WHERE oi.id IS NULL
      ORDER BY sc.normalized_sku
      LIMIT 50`,
      []
    );

    return NextResponse.json({
      success: true,
      data: {
        catalog: catalog.map(item => ({
          sku: item.normalized_sku,
          title: item.title,
          category: item.category ? getNormalizedCategory(item.category) : null,
          brand: item.brand,
          totalRevenue: parseFloat(item.total_revenue),
          totalUnits: parseInt(item.total_units),
          totalOrders: parseInt(item.total_orders),
          firstSale: item.first_sale,
          lastSale: item.last_sale,
          currentCogs: item.current_cogs ? parseFloat(item.current_cogs) : null,
          currentListPrice: item.current_list_price ? parseFloat(item.current_list_price) : null,
        })),
        byCategory: categoryBreakdown.map(c => ({
          category: c.category || 'Uncategorized',
          skuCount: parseInt(c.sku_count),
          totalRevenue: parseFloat(c.total_revenue),
          totalUnits: parseInt(c.total_units),
        })),
        byBrand: brandBreakdown.map(b => ({
          brand: b.brand || 'Unbranded',
          skuCount: parseInt(b.sku_count),
          totalRevenue: parseFloat(b.total_revenue),
          totalUnits: parseInt(b.total_units),
        })),
        inactiveSkus: inactiveSkus.map(s => ({
          sku: s.normalized_sku,
          title: s.title,
          category: s.category,
          brand: s.brand,
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching catalog analysis:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch catalog analysis',
      },
      { status: 500 }
    );
  }
}

