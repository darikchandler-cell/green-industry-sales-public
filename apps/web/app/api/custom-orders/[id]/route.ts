/**
 * Single Custom Order API Route
 * GET /api/custom-orders/[id] - Get single custom order
 */

import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import type { CustomOrder } from '@/lib/types';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const orderId = parseInt(params.id);

    if (isNaN(orderId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid order ID' },
        { status: 400 }
      );
    }

    const order = await queryOne<CustomOrder>(
      `SELECT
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
      WHERE id = $1`,
      [orderId]
    );

    if (!order) {
      return NextResponse.json(
        { success: false, error: 'Custom order not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error('Error fetching custom order:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch custom order',
      },
      { status: 500 }
    );
  }
}

