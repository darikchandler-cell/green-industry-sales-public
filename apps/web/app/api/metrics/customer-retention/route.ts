/**
 * Customer Retention API Route
 * GET /api/metrics/customer-retention - Get customer retention and repeat purchase metrics
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Get session with organization
    const session = await getSessionWithOrg();
    if (!session?.user?.organizationId) {
      return NextResponse.json(
        { success: false, error: 'No organization found for user' },
        { status: 403 }
      );
    }
    const organizationId = session.user.organizationId;

    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    const queryParams: unknown[] = [organizationId];
    let dateFilter = 'WHERE s.organization_id = $1';
    let paramIndex = 2;
    
    if (params.from && params.to) {
      const fromDate = new Date(params.from);
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      dateFilter += ` AND o.placed_at >= $${paramIndex} AND o.placed_at <= $${paramIndex + 1}`;
      queryParams.push(fromDate, toDate);
      paramIndex += 2;
    }

    // Customer retention metrics (filtered by organization)
    // Count customers who have orders in the date range
    const retention = await query<{
      total_customers: string;
      repeat_customers: string;
      new_customers: string;
      avg_orders_per_customer: string;
      avg_days_between_orders: string;
    }>(
      `SELECT
        COUNT(DISTINCT c.id) as total_customers,
        COUNT(DISTINCT CASE WHEN c.total_orders > 1 THEN c.id END) as repeat_customers,
        COUNT(DISTINCT CASE WHEN c.total_orders = 1 THEN c.id END) as new_customers,
        COALESCE(AVG(c.total_orders), 0) as avg_orders_per_customer,
        COALESCE(
          AVG(
            EXTRACT(EPOCH FROM (c.last_order_date - c.first_order_date)) / 
            NULLIF(c.total_orders - 1, 0)) / 86400,
          0
        ) as avg_days_between_orders
      FROM customers c
      INNER JOIN orders o ON o.customer_id = c.id
      INNER JOIN stores s ON s.id = o.store_id
      ${dateFilter}
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
        AND c.total_orders > 0`,
      queryParams
    );

    // Cohort analysis - customers by acquisition month (filtered by organization)
    const cohortParams: unknown[] = [organizationId];
    if (params.from && params.to) {
      cohortParams.push(new Date(params.from), new Date(params.to));
    }
    
    const cohorts = await query<{
      cohort_month: string;
      customers: string;
      total_revenue: string;
      avg_ltv: string;
    }>(
      `SELECT
        date_trunc('month', c.first_order_date)::date as cohort_month,
        COUNT(*) as customers,
        COALESCE(SUM(c.total_revenue), 0) as total_revenue,
        COALESCE(AVG(c.total_revenue), 0) as avg_ltv
      FROM customers c
      WHERE c.first_order_date IS NOT NULL
        AND c.organization_id = $1
        ${params.from && params.to
          ? `AND c.first_order_date >= $2 AND c.first_order_date <= $3`
          : ''}
      GROUP BY cohort_month
      ORDER BY cohort_month DESC
      LIMIT 12`,
      cohortParams
    );

    const row = retention[0] || {};
    const totalCustomers = parseInt(row.total_customers || '0');
    const repeatCustomers = parseInt(row.repeat_customers || '0');
    const newCustomers = parseInt(row.new_customers || '0');
    const retentionRate = totalCustomers > 0 ? (repeatCustomers / totalCustomers) * 100 : 0;

    return NextResponse.json({
      success: true,
      data: {
        metrics: {
          totalCustomers,
          repeatCustomers,
          newCustomers,
          retentionRate,
          avgOrdersPerCustomer: parseFloat(row.avg_orders_per_customer || '0'),
          avgDaysBetweenOrders: parseFloat(row.avg_days_between_orders || '0'),
        },
        cohorts: cohorts.map(c => ({
          cohortMonth: c.cohort_month,
          customers: parseInt(c.customers),
          totalRevenue: parseFloat(c.total_revenue),
          avgLTV: parseFloat(c.avg_ltv),
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching customer retention:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch customer retention',
      },
      { status: 500 }
    );
  }
}

