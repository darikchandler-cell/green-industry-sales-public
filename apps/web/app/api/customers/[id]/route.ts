/**
 * Single Customer API Route
 * GET /api/customers/[id] - Get single customer with stats
 */

import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { logger } from '@/lib/logger';
import type { Customer } from '@/lib/types';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  // Protect API route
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

    const customer = await queryOne<Customer>(
      `SELECT
        id, email, phone, first_name as "firstName", last_name as "lastName",
        company, billing_country as "billingCountry", billing_state as "billingState",
        billing_city as "billingCity", billing_postcode as "billingPostcode",
        shipping_country as "shippingCountry", shipping_state as "shippingState",
        shipping_city as "shippingCity", shipping_postcode as "shippingPostcode",
        total_orders as "totalOrders", total_revenue as "totalRevenue",
        first_order_date as "firstOrderDate", last_order_date as "lastOrderDate",
        created_at as "createdAt", updated_at as "updatedAt"
      FROM customers
      WHERE id = $1`,
      [customerId]
    );

    if (!customer) {
      return NextResponse.json(
        { success: false, error: 'Customer not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: customer,
    });
  } catch (error) {
    logger.error('Error fetching customer', error instanceof Error ? error : undefined, {
      context: 'api.customers',
      customerId: params.id,
    });
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch customer',
      },
      { status: 500 }
    );
  }
}

