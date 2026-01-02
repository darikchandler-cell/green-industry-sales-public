/**
 * Geographic Metrics API Route
 * GET /api/metrics/geographic - Get sales breakdown by country and state (shipping and billing)
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';
import { normalizeCountry, normalizeState, getCountryDisplayName } from '@/lib/utils/geographic';

const querySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    let sql = `
      SELECT
        COALESCE(o.shipping_country, 'Unknown') as country,
        COALESCE(o.shipping_state, 'Unknown') as state,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(oi.line_total), 0) as revenue
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.from) {
      sql += ` AND o.placed_at >= $${paramIndex}`;
      queryParams.push(new Date(params.from));
      paramIndex++;
    }

    if (params.to) {
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      sql += ` AND o.placed_at <= $${paramIndex}`;
      queryParams.push(toDate);
      paramIndex++;
    }

    sql += ` GROUP BY o.shipping_country, o.shipping_state ORDER BY revenue DESC LIMIT 100`;

    const shippingGeographic = await query<{
      country: string;
      state: string;
      orders: string;
      revenue: string;
    }>(sql, queryParams);

    // Billing address data
    let billingSql = `
      SELECT
        COALESCE(c.billing_country, 'Unknown') as country,
        COALESCE(c.billing_state, 'Unknown') as state,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(oi.line_total), 0) as revenue
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN customers c ON c.id = o.customer_id
      WHERE c.billing_country IS NOT NULL
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
    `;

    const billingParams: unknown[] = [];
    let billingParamIndex = 1;

    if (params.from) {
      billingSql += ` AND o.placed_at >= $${billingParamIndex}`;
      billingParams.push(new Date(params.from));
      billingParamIndex++;
    }

    if (params.to) {
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      billingSql += ` AND o.placed_at <= $${billingParamIndex}`;
      billingParams.push(toDate);
      billingParamIndex++;
    }

    billingSql += ` GROUP BY c.billing_country, c.billing_state ORDER BY revenue DESC LIMIT 100`;

    const billingGeographic = await query<{
      country: string;
      state: string;
      orders: string;
      revenue: string;
    }>(billingSql, billingParams);

    // Group shipping by country (normalized)
    const shippingByCountry = shippingGeographic.reduce((acc, row) => {
      const country = normalizeCountry(row.country);
      if (!acc[country]) {
        acc[country] = { orders: 0, revenue: 0 };
      }
      acc[country].orders += parseInt(row.orders);
      acc[country].revenue += parseFloat(row.revenue);
      return acc;
    }, {} as Record<string, { orders: number; revenue: number }>);

    // Group billing by country (normalized)
    const billingByCountry = billingGeographic.reduce((acc, row) => {
      const country = normalizeCountry(row.country);
      if (!acc[country]) {
        acc[country] = { orders: 0, revenue: 0 };
      }
      acc[country].orders += parseInt(row.orders);
      acc[country].revenue += parseFloat(row.revenue);
      return acc;
    }, {} as Record<string, { orders: number; revenue: number }>);

    // Aggregate shipping by normalized country+state
    const shippingByStateNormalized = shippingGeographic.reduce((acc, row) => {
      const country = normalizeCountry(row.country);
      const state = normalizeState(row.state, country);
      const key = `${country}|${state}`;
      if (!acc[key]) {
        acc[key] = { country, state, orders: 0, revenue: 0 };
      }
      acc[key].orders += parseInt(row.orders);
      acc[key].revenue += parseFloat(row.revenue);
      return acc;
    }, {} as Record<string, { country: string; state: string; orders: number; revenue: number }>);

    // Aggregate billing by normalized country+state
    const billingByStateNormalized = billingGeographic.reduce((acc, row) => {
      const country = normalizeCountry(row.country);
      const state = normalizeState(row.state, country);
      const key = `${country}|${state}`;
      if (!acc[key]) {
        acc[key] = { country, state, orders: 0, revenue: 0 };
      }
      acc[key].orders += parseInt(row.orders);
      acc[key].revenue += parseFloat(row.revenue);
      return acc;
    }, {} as Record<string, { country: string; state: string; orders: number; revenue: number }>);

    return NextResponse.json({
      success: true,
      data: {
        shipping: Object.values(shippingByStateNormalized).map(row => ({
          country: row.country,
          state: row.state,
          orderCount: row.orders,
          revenue: row.revenue,
        })),
        billing: Object.values(billingByStateNormalized).map(row => ({
          country: row.country,
          state: row.state,
          orderCount: row.orders,
          revenue: row.revenue,
        })),
        // Legacy format for backward compatibility - now normalized
        byCountry: Object.entries(shippingByCountry)
          .map(([country, data]) => ({
            country,
            countryDisplay: getCountryDisplayName(country),
            orders: data.orders,
            revenue: data.revenue,
          }))
          .sort((a, b) => b.revenue - a.revenue),
        byState: Object.values(shippingByStateNormalized)
          .map(row => ({
            country: row.country,
            state: row.state,
            orders: row.orders,
            revenue: row.revenue,
          }))
          .sort((a, b) => b.revenue - a.revenue),
      },
    });
  } catch (error) {
    console.error('Error fetching geographic metrics:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch geographic metrics',
      },
      { status: 500 }
    );
  }
}
