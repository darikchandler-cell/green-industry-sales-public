/**
 * Export Customers to CSV
 * GET /api/export/customers - Export all customers to CSV
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { normalizeCountry, normalizeState } from '@/lib/utils/geographic';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const customers = await query<Record<string, unknown>>(
      `SELECT
        c.id as "ID",
        c.email as "Email",
        COALESCE(c.phone, co.customer_phone, oo.customer_phone) as "Phone",
        c.first_name as "First Name",
        c.last_name as "Last Name",
        c.company as "Company",
        c.billing_country as "Billing Country",
        c.billing_state as "Billing State",
        c.billing_city as "Billing City",
        c.billing_postcode as "Billing Postcode",
        c.shipping_country as "Shipping Country",
        c.shipping_state as "Shipping State",
        c.shipping_city as "Shipping City",
        c.shipping_postcode as "Shipping Postcode",
        c.total_orders as "Total Orders",
        c.total_revenue as "Total Revenue",
        c.first_order_date as "First Order Date",
        c.last_order_date as "Last Order Date",
        c.created_at as "Created At",
        c.updated_at as "Updated At"
      FROM customers c
      LEFT JOIN LATERAL (
        SELECT customer_phone
        FROM custom_orders
        WHERE customer_id = c.id 
          AND customer_phone IS NOT NULL
          AND customer_phone != ''
        ORDER BY placed_at DESC
        LIMIT 1
      ) co ON true
      LEFT JOIN LATERAL (
        SELECT customer_phone
        FROM orders
        WHERE customer_id = c.id 
          AND customer_phone IS NOT NULL
          AND customer_phone != ''
        ORDER BY placed_at DESC
        LIMIT 1
      ) oo ON true
      ORDER BY c.id`
    );

    if (customers.length === 0) {
      return new NextResponse('No customers found', { status: 404 });
    }

    const headers = Object.keys(customers[0]);
    const csvRows = [
      headers.join(','),
      ...customers.map(customer => 
        headers.map(header => {
          let value = customer[header];
          // Normalize country and state fields
          if ((header === 'Billing Country' || header === 'Shipping Country') && value) {
            value = normalizeCountry(String(value));
          }
          if ((header === 'Billing State' || header === 'Shipping State') && value) {
            const countryField = header.replace('State', 'Country');
            const countryValue = customer[countryField];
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
        'Content-Disposition': `attachment; filename="customers-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });
  } catch (error) {
    console.error('Error exporting customers:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to export customers' },
      { status: 500 }
    );
  }
}

