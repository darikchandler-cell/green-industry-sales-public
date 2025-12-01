/**
 * Customer Metrics API Route
 * GET /api/metrics/customers - Get customer analytics (top customers, LTV, frequency)
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  limit: z.string().transform(Number).default('10'),
});

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    const topCustomers = await query<{
      id: number;
      email: string | null;
      firstName: string | null;
      lastName: string | null;
      totalOrders: number;
      totalRevenue: string;
      firstOrderDate: Date | null;
      lastOrderDate: Date | null;
    }>(
      `SELECT
        id, email, first_name as "firstName", last_name as "lastName",
        total_orders as "totalOrders", total_revenue as "totalRevenue",
        first_order_date as "firstOrderDate", last_order_date as "lastOrderDate"
      FROM customers
      WHERE total_orders > 0
      ORDER BY total_revenue DESC
      LIMIT $1`,
      [params.limit]
    );

    // Get aggregate stats
    const stats = await query<{
      totalCustomers: string;
      avgLTV: string;
      avgOrders: string;
    }>(
      `SELECT
        COUNT(*) as "totalCustomers",
        COALESCE(AVG(total_revenue), 0) as "avgLTV",
        COALESCE(AVG(total_orders), 0) as "avgOrders"
      FROM customers
      WHERE total_orders > 0`
    );

    return NextResponse.json({
      success: true,
      data: {
        topCustomers: topCustomers.map(c => ({
          id: c.id,
          email: c.email,
          name: c.firstName || c.lastName ? `${c.firstName || ''} ${c.lastName || ''}`.trim() : null,
          totalOrders: c.totalOrders,
          totalRevenue: parseFloat(c.totalRevenue),
          firstOrderDate: c.firstOrderDate,
          lastOrderDate: c.lastOrderDate,
        })),
        stats: {
          totalCustomers: parseInt(stats[0]?.totalCustomers || '0'),
          avgLTV: parseFloat(stats[0]?.avgLTV || '0'),
          avgOrders: parseFloat(stats[0]?.avgOrders || '0'),
        },
      },
    });
  } catch (error) {
    console.error('Error fetching customer metrics:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch customer metrics',
      },
      { status: 500 }
    );
  }
}

