/**
 * Pricing Analysis API Route
 * GET /api/metrics/pricing-analysis - Get pricing trends and discount analysis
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

    // Pricing analysis - discounts, price per unit trends
    const pricing = await query<{
      total_line_subtotal: string;
      total_line_total: string;
      total_discount: string;
      avg_price_per_unit: string;
      orders_with_discount: string;
      total_orders: string;
    }>(
      `SELECT
        COALESCE(SUM(oi.line_subtotal), 0) as total_line_subtotal,
        COALESCE(SUM(oi.line_total), 0) as total_line_total,
        COALESCE(SUM(oi.line_subtotal - oi.line_total), 0) as total_discount,
        COALESCE(AVG(oi.price_per_unit), 0) as avg_price_per_unit,
        COUNT(DISTINCT CASE WHEN o.total_discount > 0 THEN o.id END) as orders_with_discount,
        COUNT(DISTINCT o.id) as total_orders
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      [fromDate, toDate]
    );

    // Price per unit by SKU
    const skuPricing = await query<{
      normalized_sku: string;
      title: string | null;
      avg_price: string;
      min_price: string;
      max_price: string;
      units_sold: string;
    }>(
      `SELECT
        oi.normalized_sku,
        MAX(sc.title) as title,
        COALESCE(AVG(oi.price_per_unit), 0) as avg_price,
        COALESCE(MIN(oi.price_per_unit), 0) as min_price,
        COALESCE(MAX(oi.price_per_unit), 0) as max_price,
        SUM(oi.quantity) as units_sold
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
      WHERE o.placed_at >= $1 AND o.placed_at <= $2
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      GROUP BY oi.normalized_sku
      HAVING SUM(oi.quantity) > 0
      ORDER BY units_sold DESC
      LIMIT 50`,
      [fromDate, toDate]
    );

    const row = pricing[0] || {};
    const totalSubtotal = parseFloat(row.total_line_subtotal || '0');
    const totalLineTotal = parseFloat(row.total_line_total || '0');
    const totalDiscount = parseFloat(row.total_discount || '0');
    const discountRate = totalSubtotal > 0 ? (totalDiscount / totalSubtotal) * 100 : 0;
    const ordersWithDiscount = parseInt(row.orders_with_discount || '0');
    const totalOrders = parseInt(row.total_orders || '0');
    const discountOrderRate = totalOrders > 0 ? (ordersWithDiscount / totalOrders) * 100 : 0;

    return NextResponse.json({
      success: true,
      data: {
        summary: {
          totalSubtotal,
          totalLineTotal,
          totalDiscount,
          discountRate,
          ordersWithDiscount,
          totalOrders,
          discountOrderRate,
          avgPricePerUnit: parseFloat(row.avg_price_per_unit || '0'),
        },
        bySku: skuPricing.map(s => ({
          sku: s.normalized_sku,
          title: s.title,
          avgPrice: parseFloat(s.avg_price),
          minPrice: parseFloat(s.min_price),
          maxPrice: parseFloat(s.max_price),
          unitsSold: parseInt(s.units_sold),
          priceRange: parseFloat(s.max_price) - parseFloat(s.min_price),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching pricing analysis:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch pricing analysis',
      },
      { status: 500 }
    );
  }
}

