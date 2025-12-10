/**
 * Negative Margins API Route
 * GET /api/metrics/negative-margins - Get count and total of negative margin orders
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

// Ensure this route uses Node.js runtime (not Edge) for Neon compatibility
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface NegativeMarginStats {
  count: number;
  totalNegativeMargin: number;
  orders: Array<{
    id: number;
    orderNumber: string | null;
    platform: string;
    totalGross: number;
    netMargin: number;
    placedAt: Date;
  }>;
}

export async function GET(request: NextRequest) {
  // Protect API route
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
    
    let dateFilter = '';
    const queryParams: unknown[] = [organizationId];
    let paramIndex = 2;
    
    if (params.from && params.to) {
      const fromDate = new Date(params.from);
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      dateFilter = ` AND o.placed_at >= $${paramIndex} AND o.placed_at <= $${paramIndex + 1}`;
      queryParams.push(fromDate, toDate);
      paramIndex += 2;
    }
    
    // Get count and sum of negative margin orders (filtered by organization)
    const statsResult = await query<{
      count: string;
      total_negative_margin: string;
    }>(
      `SELECT 
        COUNT(*) as count,
        COALESCE(SUM(o.net_margin), 0) as total_negative_margin
      FROM orders o
      INNER JOIN stores s ON s.id = o.store_id
      WHERE o.net_margin < 0
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
        AND s.organization_id = $1
        ${dateFilter}`,
      queryParams
    );

    const count = parseInt(statsResult[0]?.count || '0', 10);
    const totalNegativeMargin = parseFloat(statsResult[0]?.total_negative_margin || '0');

    // Get list of negative margin orders (limited to most recent 10, filtered by organization)
    const ordersResult = await query<{
      id: number;
      order_number: string | null;
      platform: string;
      total_gross: string;
      net_margin: string;
      placed_at: Date;
    }>(
      `SELECT 
        o.id,
        o.order_number,
        s.platform,
        o.total_gross,
        o.net_margin,
        o.placed_at
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE o.net_margin < 0
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
        AND s.organization_id = $1
        ${dateFilter}
      ORDER BY o.net_margin ASC
      LIMIT 10`,
      queryParams
    );

    const orders = ordersResult.map(row => ({
      id: row.id,
      orderNumber: row.order_number,
      platform: row.platform,
      totalGross: parseFloat(row.total_gross || '0'),
      netMargin: parseFloat(row.net_margin || '0'),
      placedAt: row.placed_at,
    }));

    const response: NegativeMarginStats = {
      count,
      totalNegativeMargin,
      orders,
    };

    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (error) {
    console.error('Error fetching negative margin stats:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch negative margin stats',
      },
      { status: 500 }
    );
  }
}

