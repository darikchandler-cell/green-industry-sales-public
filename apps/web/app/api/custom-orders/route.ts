/**
 * Custom Orders API Route
 * GET /api/custom-orders - Get custom orders (Stripe) with filters
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../middleware';
import { z } from 'zod';
import type { CustomOrder, PaginatedResponse } from '@/lib/types';

const querySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  customerId: z.string().transform(Number).optional(),
  orderType: z.enum(['paylink', 'invoice']).optional(),
  status: z.enum(['paid', 'pending', 'failed', 'refunded']).optional(),
  customerEmail: z.string().optional(),
  limit: z.string().transform(Number).default('100'),
  offset: z.string().transform(Number).default('0'),
});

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

    if (params.limit > 1000) {
      return NextResponse.json(
        { success: false, error: 'Limit cannot exceed 1000' },
        { status: 400 }
      );
    }

    let sql = `
      SELECT
        id, customer_id as "customerId",
        stripe_payment_intent_id as "stripePaymentIntentId",
        stripe_invoice_id as "stripeInvoiceId",
        stripe_payment_link_id as "stripePaylinkId",
        order_type as "orderType", status, placed_at as "placedAt",
        paid_at as "paidAt", currency, total_customer_paid as "totalCustomerPaid",
        total_custom_paid as "totalCustomPaid", description,
        customer_email as "customerEmail", customer_name as "customerName",
        customer_phone as "customerPhone", shipping_country as "shippingCountry",
        shipping_state as "shippingState", shipping_city as "shippingCity",
        shipping_postcode as "shippingPostcode", metadata,
        created_at as "createdAt", updated_at as "updatedAt"
      FROM custom_orders
      WHERE organization_id = $1
    `;

    const queryParams: unknown[] = [organizationId];
    let paramIndex = 2;

    if (params.from) {
      sql += ` AND placed_at >= $${paramIndex}`;
      queryParams.push(new Date(params.from));
      paramIndex++;
    }

    if (params.to) {
      // Set to end of day (23:59:59.999) to include the full day
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      sql += ` AND placed_at <= $${paramIndex}`;
      queryParams.push(toDate);
      paramIndex++;
    }

    if (params.customerId) {
      sql += ` AND customer_id = $${paramIndex}`;
      queryParams.push(params.customerId);
      paramIndex++;
    }

    if (params.orderType) {
      sql += ` AND order_type = $${paramIndex}`;
      queryParams.push(params.orderType);
      paramIndex++;
    }

    if (params.status) {
      sql += ` AND status = $${paramIndex}`;
      queryParams.push(params.status);
      paramIndex++;
    }

    if (params.customerEmail) {
      sql += ` AND customer_email ILIKE $${paramIndex}`;
      queryParams.push(`%${params.customerEmail}%`);
      paramIndex++;
    }

    // Get total count
    const countSql = `SELECT COUNT(*) as count FROM (${sql}) as subquery`;
    const countResult = await queryOne<{ count: string }>(countSql, queryParams);
    const total = parseInt(countResult?.count || '0');

    // Get orders with pagination
    sql += ` ORDER BY placed_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(params.limit, params.offset);

    const orders = await query<CustomOrder>(sql, queryParams);

    const response: PaginatedResponse<CustomOrder> = {
      items: orders,
      total,
      limit: params.limit,
      offset: params.offset,
    };

    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (error) {
    console.error('Error fetching custom orders:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch custom orders',
      },
      { status: 500 }
    );
  }
}

