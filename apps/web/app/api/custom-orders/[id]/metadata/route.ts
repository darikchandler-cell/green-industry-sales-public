/**
 * Custom Order Metadata API Route
 * GET /api/custom-orders/[id]/metadata - Get parsed metadata for a custom order
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../../middleware';
import { parseMetadata, extractMetadataFields } from '@/lib/utils/metadata-parser';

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

    const order = await query<{
      id: number;
      metadata: string | null;
      order_type: string;
      stripe_payment_intent_id: string | null;
      stripe_invoice_id: string | null;
      stripe_payment_link_id: string | null;
    }>(
      `SELECT
        id, metadata, order_type,
        stripe_payment_intent_id, stripe_invoice_id, stripe_payment_link_id
      FROM custom_orders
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
    const parsedMetadata = parseMetadata(orderData.metadata);
    const fields = extractMetadataFields(parsedMetadata);

    return NextResponse.json({
      success: true,
      data: {
        orderId: orderData.id,
        orderType: orderData.order_type,
        stripePaymentIntentId: orderData.stripe_payment_intent_id,
        stripeInvoiceId: orderData.stripe_invoice_id,
        stripePaymentLinkId: orderData.stripe_payment_link_id,
        metadata: parsedMetadata,
        fields,
        rawMetadata: orderData.metadata,
      },
    });
  } catch (error) {
    console.error('Error fetching custom order metadata:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch metadata',
      },
      { status: 500 }
    );
  }
}

