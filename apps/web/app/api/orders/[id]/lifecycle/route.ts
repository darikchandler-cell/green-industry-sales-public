/**
 * Order Lifecycle API Route
 * GET /api/orders/[id]/lifecycle - Get lifecycle events for an order
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../../middleware';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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

    // Get order with all status changes from updated_at timestamps
    const order = await query<{
      id: number;
      status: string;
      placed_at: Date;
      updated_at: Date;
      created_at: Date;
      order_number: string | null;
      external_order_id: string;
    }>(
      `SELECT
        id, status, placed_at, updated_at, created_at,
        order_number, external_order_id
      FROM orders
      WHERE id = $1`,
      [orderId]
    );

    if (order.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Order not found' },
        { status: 404 }
      );
    }

    const orderData = order[0];

    // Build lifecycle events from order timestamps
    const events = [
      {
        event: 'created',
        status: 'draft',
        timestamp: orderData.created_at,
        description: 'Order created in system',
      },
      {
        event: 'placed',
        status: orderData.status,
        timestamp: orderData.placed_at,
        description: `Order placed (${orderData.status})`,
      },
    ];

    // If updated_at is different from placed_at, add update event
    if (orderData.updated_at.getTime() !== orderData.placed_at.getTime()) {
      events.push({
        event: 'updated',
        status: orderData.status,
        timestamp: orderData.updated_at,
        description: `Order status updated to ${orderData.status}`,
      });
    }

    // Sort by timestamp
    events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    return NextResponse.json({
      success: true,
      data: {
        orderId: orderData.id,
        orderNumber: orderData.order_number || orderData.external_order_id,
        currentStatus: orderData.status,
        events,
      },
    });
  } catch (error) {
    console.error('Error fetching order lifecycle:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch order lifecycle',
      },
      { status: 500 }
    );
  }
}

