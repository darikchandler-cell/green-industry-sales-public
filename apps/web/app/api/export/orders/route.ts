/**
 * Export Orders to CSV
 * GET /api/export/orders - Export all orders to CSV
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { normalizeCountry, normalizeState } from '@/lib/utils/geographic';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const statuses = searchParams.get('statuses')?.split(',') || [];
    const platforms = searchParams.get('platforms')?.split(',') || [];

    let sql = `
      SELECT 
        o.id,
        o.external_order_id as "External Order ID",
        o.order_number as "Order Number",
        s.name as "Store Name",
        s.platform as "Platform",
        o.status as "Status",
        o.placed_at as "Placed At",
        o.updated_at as "Updated At",
        o.currency as "Currency",
        o.total_gross as "Total Gross",
        o.total_tax as "Total Tax",
        o.total_shipping as "Total Shipping",
        o.total_discount as "Total Discount",
        o.shipping_cost_actual as "Shipping Cost Actual",
        o.shipping_profit as "Shipping Profit",
        o.customer_email as "Customer Email",
        o.customer_name as "Customer Name",
        o.customer_phone as "Customer Phone",
        o.shipping_country as "Shipping Country",
        o.shipping_state as "Shipping State",
        o.shipping_city as "Shipping City",
        o.shipping_postcode as "Shipping Postcode",
        COUNT(oi.id) as "Item Count",
        SUM(oi.quantity) as "Total Quantity"
      FROM orders o
      JOIN stores s ON o.store_id = s.id
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (from) {
      sql += ` AND o.placed_at >= $${paramIndex}`;
      queryParams.push(new Date(from));
      paramIndex++;
    }

    if (to) {
      const toDate = new Date(to);
      toDate.setHours(23, 59, 59, 999);
      sql += ` AND o.placed_at <= $${paramIndex}`;
      queryParams.push(toDate);
      paramIndex++;
    }

    if (statuses.length > 0) {
      sql += ` AND o.status = ANY($${paramIndex})`;
      queryParams.push(statuses);
      paramIndex++;
    }

    if (platforms.length > 0) {
      sql += ` AND s.platform = ANY($${paramIndex})`;
      queryParams.push(platforms);
      paramIndex++;
    }

    sql += ` GROUP BY o.id, s.name, s.platform ORDER BY o.placed_at DESC`;

    const orders = await query<Record<string, unknown>>(sql, queryParams);

    // Convert to CSV
    if (orders.length === 0) {
      return new NextResponse('No orders found', { status: 404 });
    }

    const headers = Object.keys(orders[0]);
    const csvRows = [
      headers.join(','),
      ...orders.map(order => 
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
    const BOM = '\uFEFF'; // UTF-8 BOM for Excel compatibility

    return new NextResponse(BOM + csv, {
      headers: {
        'Content-Type': 'text/csv;charset=utf-8;',
        'Content-Disposition': `attachment; filename="orders-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });
  } catch (error) {
    console.error('Error exporting orders:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to export orders' },
      { status: 500 }
    );
  }
}

