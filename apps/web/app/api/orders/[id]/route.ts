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

    const order = await queryOne<Order>(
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
      WHERE id = $1`,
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

