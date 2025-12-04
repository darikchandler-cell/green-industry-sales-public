/**
 * Single Order API Route
 * GET /api/orders/[id] - Get single order with items
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { logger } from '@/lib/logger';
import type { Order, OrderItem, OrderWithItems } from '@/lib/types';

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

    const order = await queryOne<Order & { shippoCredentialName?: string }>(
      `SELECT
        o.id, o.store_id as "storeId", o.customer_id as "customerId",
        o.external_order_id as "externalOrderId",
        o.order_number as "orderNumber", o.status, o.placed_at as "placedAt",
        o.updated_at as "updatedAt", o.currency, o.total_gross as "totalGross",
        o.total_tax as "totalTax", o.total_shipping as "totalShipping",
        o.total_discount as "totalDiscount", o.shipping_cost_actual as "shippingCostActual",
        o.shipping_profit as "shippingProfit", o.tracking_number as "trackingNumber",
        o.shippo_credential_id as "shippoCredentialId", o.customer_email as "customerEmail",
        o.customer_name as "customerName", o.shipping_country as "shippingCountry",
        o.shipping_state as "shippingState", o.shipping_city as "shippingCity",
        o.shipping_postcode as "shippingPostcode", o.created_at as "createdAt",
        o.updated_row_at as "updatedRowAt",
        c.name as "shippoCredentialName"
      FROM orders o
      LEFT JOIN credentials c ON c.id = o.shippo_credential_id
      WHERE o.id = $1`,
      [orderId]
    );

    if (!order) {
      return NextResponse.json(
        { success: false, error: 'Order not found' },
        { status: 404 }
      );
    }

    const items = await query<OrderItem>(
      `SELECT
        id, order_id as "orderId", raw_sku as "rawSku",
        normalized_sku as "normalizedSku", title, quantity,
        price_per_unit as "pricePerUnit", line_subtotal as "lineSubtotal",
        line_total as "lineTotal", created_at as "createdAt"
      FROM order_items
      WHERE order_id = $1
      ORDER BY id`,
      [orderId]
    );

    const orderWithItems: OrderWithItems = {
      ...order,
      items,
    };

    return NextResponse.json({
      success: true,
      data: orderWithItems,
    });
  } catch (error) {
    logger.error('Error fetching order', error instanceof Error ? error : undefined, {
      context: 'api.orders',
      orderId: params.id,
    });
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch order',
      },
      { status: 500 }
    );
  }
}

