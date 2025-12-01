/**
 * Customer Segmentation API Route
 * GET /api/metrics/customer-segmentation - Get customer segmentation and acquisition trends
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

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

    let dateFilter = '';
    const queryParams: unknown[] = [];
    if (params.from && params.to) {
      const fromDate = new Date(params.from);
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      dateFilter = 'WHERE o.placed_at >= $1 AND o.placed_at <= $2';
      queryParams.push(fromDate, toDate);
    }

    // Customer segments by order count
    const segments = await query<{
      segment: string;
      customer_count: string;
      total_revenue: string;
      avg_revenue: string;
      total_orders: string;
    }>(
      `SELECT
        CASE
          WHEN c.total_orders >= 10 THEN 'VIP (10+ orders)'
          WHEN c.total_orders >= 5 THEN 'Loyal (5-9 orders)'
          WHEN c.total_orders >= 2 THEN 'Repeat (2-4 orders)'
          ELSE 'New (1 order)'
        END as segment,
        COUNT(DISTINCT c.id) as customer_count,
        COALESCE(SUM(c.total_revenue), 0) as total_revenue,
        COALESCE(AVG(c.total_revenue), 0) as avg_revenue,
        COALESCE(SUM(c.total_orders), 0) as total_orders
      FROM customers c
      ${dateFilter ? `JOIN orders o ON o.customer_id = c.id ${dateFilter}` : ''}
      WHERE c.total_orders > 0
      GROUP BY segment
      ORDER BY 
        CASE segment
          WHEN 'VIP (10+ orders)' THEN 1
          WHEN 'Loyal (5-9 orders)' THEN 2
          WHEN 'Repeat (2-4 orders)' THEN 3
          ELSE 4
        END`,
      queryParams
    );

    // New customer acquisition by month
    const acquisition = await query<{
      month: string;
      new_customers: string;
      first_order_revenue: string;
    }>(
      `SELECT
        date_trunc('month', c.first_order_date)::date as month,
        COUNT(*) as new_customers,
        COALESCE(SUM(c.total_revenue), 0) as first_order_revenue
      FROM customers c
      WHERE c.first_order_date IS NOT NULL
        ${params.from && params.to 
          ? `AND c.first_order_date >= $1 AND c.first_order_date <= $2`
          : ''}
      GROUP BY month
      ORDER BY month DESC
      LIMIT 12`,
      params.from && params.to ? [new Date(params.from), new Date(params.to)] : []
    );

    // Customer lifetime value distribution
    const ltvDistribution = await query<{
      range: string;
      customer_count: string;
      total_revenue: string;
    }>(
      `SELECT
        CASE
          WHEN c.total_revenue >= 10000 THEN '$10k+'
          WHEN c.total_revenue >= 5000 THEN '$5k-$10k'
          WHEN c.total_revenue >= 2000 THEN '$2k-$5k'
          WHEN c.total_revenue >= 1000 THEN '$1k-$2k'
          WHEN c.total_revenue >= 500 THEN '$500-$1k'
          ELSE 'Under $500'
        END as range,
        COUNT(*) as customer_count,
        COALESCE(SUM(c.total_revenue), 0) as total_revenue
      FROM customers c
      WHERE c.total_orders > 0
      GROUP BY range
      ORDER BY 
        CASE range
          WHEN '$10k+' THEN 1
          WHEN '$5k-$10k' THEN 2
          WHEN '$2k-$5k' THEN 3
          WHEN '$1k-$2k' THEN 4
          WHEN '$500-$1k' THEN 5
          ELSE 6
        END`,
      []
    );

    return NextResponse.json({
      success: true,
      data: {
        segments: segments.map(s => ({
          segment: s.segment,
          customerCount: parseInt(s.customer_count),
          totalRevenue: parseFloat(s.total_revenue),
          avgRevenue: parseFloat(s.avg_revenue),
          totalOrders: parseInt(s.total_orders),
        })),
        acquisition: acquisition.map(a => ({
          month: a.month,
          newCustomers: parseInt(a.new_customers),
          firstOrderRevenue: parseFloat(a.first_order_revenue),
        })),
        ltvDistribution: ltvDistribution.map(l => ({
          range: l.range,
          customerCount: parseInt(l.customer_count),
          totalRevenue: parseFloat(l.total_revenue),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching customer segmentation:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch customer segmentation',
      },
      { status: 500 }
    );
  }
}

