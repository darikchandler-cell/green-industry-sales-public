/**
 * Customer Orders API Route
 * GET /api/customers/[id]/orders - Get all orders for a customer (regular + custom)
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../../middleware';
import type { Order, CustomOrder } from '@/lib/types';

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

    // Get regular orders
    const regularOrders = await query<Order>(
      `SELECT
        id, store_id as "storeId", customer_id as "customerId",
        external_order_id as "externalOrderId",
        order_number as "orderNumber", status, placed_at as "placedAt",
        updated_at as "updatedAt", currency, total_gross as "totalGross",
        total_tax as "totalTax", total_shipping as "totalShipping",
        total_discount as "totalDiscount", shipping_cost_actual as "shippingCostActual",
        shipping_profit as "shippingProfit", customer_email as "customerEmail",
        customer_name as "customerName", shipping_country as "shippingCountry",
        shipping_state as "shippingState", shipping_city as "shippingCity",
        shipping_postcode as "shippingPostcode", created_at as "createdAt",
        updated_row_at as "updatedRowAt"
      FROM orders
      WHERE customer_id = $1
      ORDER BY placed_at DESC`,
      [customerId]
    );

    // Get custom orders
    const customOrders = await query<CustomOrder>(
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
      WHERE customer_id = $1
      ORDER BY placed_at DESC`,
      [customerId]
    );

    return NextResponse.json({
      success: true,
      data: {
        regularOrders,
        customOrders,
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

