/**
 * Customer Orders API Route
 * GET /api/customers/[id]/orders - Get all orders for a specific customer
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  limit: z.string().transform(Number).default('50'),
  offset: z.string().transform(Number).default('0'),
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const customerId = parseInt(params.id);
    if (isNaN(customerId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid customer ID' },
        { status: 400 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const queryParams = querySchema.parse(Object.fromEntries(searchParams));

    // Get customer info
    const customer = await query<{
      id: number;
      email: string | null;
      first_name: string | null;
      last_name: string | null;
      phone: string | null;
      company: string | null;
      total_orders: number;
      total_revenue: string;
      first_order_date: Date | null;
      last_order_date: Date | null;
    }>(
      `SELECT
        id, email, first_name, last_name, phone, company,
        total_orders, total_revenue, first_order_date, last_order_date
      FROM customers
      WHERE id = $1`,
      [customerId]
    );

    if (customer.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Customer not found' },
        { status: 404 }
      );
    }

    // Get total count
    const countResult = await query<{ count: string }>(
      `SELECT COUNT(*) as count
      FROM orders
      WHERE customer_id = $1`,
      [customerId]
    );
    const total = parseInt(countResult[0]?.count || '0');

    // Get orders
    const orders = await query<{
      id: number;
      order_number: string | null;
      external_order_id: string;
      status: string;
      placed_at: Date;
      total_gross: string;
      store_id: number;
      store_name: string;
      platform: string;
    }>(
      `SELECT
        o.id,
        o.order_number,
        o.external_order_id,
        o.status,
        o.placed_at,
        o.total_gross,
        o.store_id,
        s.name as store_name,
        s.platform
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE o.customer_id = $1
      ORDER BY o.placed_at DESC
      LIMIT $2 OFFSET $3`,
      [customerId, queryParams.limit, queryParams.offset]
    );

    return NextResponse.json({
      success: true,
      data: {
        customer: {
          id: customer[0].id,
          email: customer[0].email,
          name: customer[0].first_name || customer[0].last_name
            ? `${customer[0].first_name || ''} ${customer[0].last_name || ''}`.trim()
            : null,
          phone: customer[0].phone,
          company: customer[0].company,
          totalOrders: customer[0].total_orders,
          totalRevenue: parseFloat(customer[0].total_revenue || '0'),
          firstOrderDate: customer[0].first_order_date,
          lastOrderDate: customer[0].last_order_date,
        },
        orders: orders.map(o => ({
          id: o.id,
          orderNumber: o.order_number || o.external_order_id,
          status: o.status,
          placedAt: o.placed_at,
          totalGross: parseFloat(o.total_gross || '0'),
          storeId: o.store_id,
          storeName: o.store_name,
          platform: o.platform,
        })),
        total,
      },
    });
  } catch (error) {
    console.error('Error fetching customer orders:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch customer orders',
      },
      { status: 500 }
    );
  }
}
