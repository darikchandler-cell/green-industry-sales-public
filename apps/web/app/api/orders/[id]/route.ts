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

    const order = await queryOne<Order & { shippoCredentialName?: string; returnCost?: number | null }>(
      `SELECT
        o.id, o.store_id as "storeId", o.customer_id as "customerId",
        o.external_order_id as "externalOrderId",
        o.order_number as "orderNumber", o.status, o.placed_at as "placedAt",
        o.updated_at as "updatedAt", o.currency, o.total_gross as "totalGross",
        o.total_tax as "totalTax", o.total_shipping as "totalShipping",
        o.total_discount as "totalDiscount", o.shipping_cost_actual as "shippingCostActual",
        o.shipping_profit as "shippingProfit", o.return_cost as "returnCost",
        o.tracking_number as "trackingNumber",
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

    // Fetch all tracking numbers for this order (outbound and return)
    const allTrackingNumbers = await query<{
      id: number;
      trackingNumber: string;
      carrier: string | null;
      status: string | null;
      shippoTransactionId: string | null;
      labelType: string | null;
      createdAt: Date;
    }>(
      `SELECT 
        id, 
        tracking_number as "trackingNumber",
        carrier,
        status,
        shippo_transaction_id as "shippoTransactionId",
        label_type as "labelType",
        created_at as "createdAt"
      FROM order_tracking_numbers
      WHERE order_id = $1
      ORDER BY label_type, created_at ASC`,
      [orderId]
    );
    
    // Separate outbound and return tracking numbers
    const trackingNumbers = allTrackingNumbers.filter(tn => tn.labelType !== 'return');
    const returnLabels = allTrackingNumbers.filter(tn => tn.labelType === 'return');

    if (!order) {
      return NextResponse.json(
        { success: false, error: 'Order not found' },
        { status: 404 }
      );
    }

    const items = await query<OrderItem & { cogs?: number; grossProfit?: number; marginPercent?: number }>(
      `SELECT
        oi.id, oi.order_id as "orderId", oi.raw_sku as "rawSku",
        oi.normalized_sku as "normalizedSku", oi.title, oi.quantity,
        oi.price_per_unit as "pricePerUnit", oi.line_subtotal as "lineSubtotal",
        oi.line_total as "lineTotal", oi.created_at as "createdAt",
        get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity as cogs,
        oi.line_total - (get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity) as "grossProfit",
        CASE
          WHEN oi.line_total > 0
          THEN ((oi.line_total - (get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity)) / oi.line_total * 100)
          ELSE 0
        END as "marginPercent"
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE oi.order_id = $1
      ORDER BY oi.id`,
      [orderId]
    );

    // Calculate order-level totals
    const totalCogs = items.reduce((sum, item) => sum + (parseFloat((item as any).cogs || '0')), 0);
    const totalGross = order.totalGross || 0;
    const orderMarginPercent = totalGross > 0 
      ? ((totalGross - totalCogs) / totalGross) * 100 
      : 0;

    const orderWithItems: OrderWithItems = {
      ...order,
      returnCost: order.returnCost || null,
      trackingNumbers: trackingNumbers.map(tn => ({
        id: tn.id,
        trackingNumber: tn.trackingNumber,
        carrier: tn.carrier,
        status: tn.status,
        shippoTransactionId: tn.shippoTransactionId,
        labelType: (tn.labelType || 'outbound') as 'outbound' | 'return',
        createdAt: tn.createdAt,
      })),
      returnLabels: returnLabels.map(tn => ({
        id: tn.id,
        trackingNumber: tn.trackingNumber,
        carrier: tn.carrier,
        status: tn.status,
        shippoTransactionId: tn.shippoTransactionId,
        labelType: 'return' as const,
        createdAt: tn.createdAt,
      })),
      totalCogs,
      marginPercent: orderMarginPercent,
      items: items.map(item => ({
        id: item.id,
        orderId: item.orderId,
        rawSku: item.rawSku,
        normalizedSku: item.normalizedSku,
        title: item.title,
        quantity: item.quantity,
        pricePerUnit: item.pricePerUnit,
        lineSubtotal: item.lineSubtotal,
        lineTotal: item.lineTotal,
        createdAt: item.createdAt,
        cogs: parseFloat((item as any).cogs || '0'),
        grossProfit: parseFloat((item as any).grossProfit || '0'),
        marginPercent: parseFloat((item as any).marginPercent || '0'),
      })),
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

