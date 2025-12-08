/**
 * Export Custom Orders to CSV
 * GET /api/export/custom-orders - Export all custom orders to CSV
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { normalizeCountry, normalizeState } from '@/lib/utils/geographic';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const customOrders = await query<Record<string, unknown>>(
      `SELECT
        co.id as "ID",
        co.order_type as "Order Type",
        co.status as "Status",
        co.placed_at as "Placed At",
        co.paid_at as "Paid At",
        co.currency as "Currency",
        co.total_customer_paid as "Total Customer Paid",
        co.total_custom_paid as "Total Custom Paid",
        co.customer_email as "Customer Email",
        co.customer_name as "Customer Name",
        co.customer_phone as "Customer Phone",
        co.shipping_country as "Shipping Country",
        co.shipping_state as "Shipping State",
        co.shipping_city as "Shipping City",
        co.shipping_postcode as "Shipping Postcode",
        co.stripe_payment_intent_id as "Stripe Payment Intent ID",
        co.stripe_invoice_id as "Stripe Invoice ID",
        co.stripe_payment_link_id as "Stripe Payment Link ID",
        co.description as "Description",
        co.created_at as "Created At",
        co.updated_at as "Updated At"
      FROM custom_orders co
      ORDER BY co.placed_at DESC`
    );

    if (customOrders.length === 0) {
      return new NextResponse('No custom orders found', { status: 404 });
    }

    const headers = Object.keys(customOrders[0]);
    const csvRows = [
      headers.join(','),
      ...customOrders.map(order => 
        headers.map(header => {
          let value = order[header];
          // Normalize country and state fields
          if (header === 'Shipping Country' && value) {
            value = normalizeCountry(String(value));
          }
          if (header === 'Shipping State' && value) {
            const countryValue = order['Shipping Country'];
            value = normalizeState(String(value), countryValue ? normalizeCountry(String(countryValue)) : undefined);
          }
          if (value === null || value === undefined) return '';
          const stringValue = String(value);
          if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
            return `"${stringValue.replace(/"/g, '""')}"`;
          }
          return stringValue;
        }).join(',')
      )
    ];

    const csv = csvRows.join('\n');
    const BOM = '\uFEFF';

    return new NextResponse(BOM + csv, {
      headers: {
        'Content-Type': 'text/csv;charset=utf-8;',
        'Content-Disposition': `attachment; filename="custom-orders-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });
  } catch (error) {
    console.error('Error exporting custom orders:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to export custom orders' },
      { status: 500 }
    );
  }
}

