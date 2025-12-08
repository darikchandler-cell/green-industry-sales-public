/**
 * Export Analytics Data to CSV
 * GET /api/export/analytics - Export analytics data to CSV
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
    const analyticsType = searchParams.get('type'); // 'stores', 'customers', 'geographic', 'status', 'skus', 'profitability', 'tax'
    const from = searchParams.get('from');
    const to = searchParams.get('to');

    let csv = '';
    let filename = '';

    switch (analyticsType) {
      case 'stores': {
        const stores = await query<Record<string, unknown>>(
          `SELECT
            s.name as "Store Name",
            s.platform as "Platform",
            COUNT(DISTINCT o.id) as "Orders",
            COALESCE(SUM(o.total_gross), 0) as "Revenue",
            SUM(oi.quantity) as "Units Sold"
          FROM stores s
          LEFT JOIN orders o ON s.id = o.store_id
            AND o.placed_at >= $1::date AND o.placed_at <= $2::date
          LEFT JOIN order_items oi ON o.id = oi.order_id
          GROUP BY s.id, s.name, s.platform
          ORDER BY "Revenue" DESC`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        if (stores.length > 0) {
          const headers = Object.keys(stores[0]);
          csv = [
            headers.join(','),
            ...stores.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `stores-analytics-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'customers': {
        const customers = await query<Record<string, unknown>>(
          `SELECT
            c.email as "Email",
            CONCAT(c.first_name, ' ', c.last_name) as "Name",
            COUNT(DISTINCT o.id) as "Total Orders",
            COALESCE(SUM(o.total_gross), 0) as "Total Revenue",
            MIN(o.placed_at) as "First Order Date",
            MAX(o.placed_at) as "Last Order Date"
          FROM customers c
          LEFT JOIN orders o ON c.id = o.customer_id
            AND o.placed_at >= $1::date AND o.placed_at <= $2::date
          GROUP BY c.id, c.email, c.first_name, c.last_name
          HAVING COUNT(DISTINCT o.id) > 0
          ORDER BY "Total Revenue" DESC
          LIMIT 100`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        if (customers.length > 0) {
          const headers = Object.keys(customers[0]);
          csv = [
            headers.join(','),
            ...customers.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `top-customers-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'geographic': {
        const geographicRaw = await query<{ Country: string | null; State: string | null; 'Order Count': string; Revenue: string }>(
          `SELECT
            COALESCE(o.shipping_country, c.shipping_country) as "Country",
            COALESCE(o.shipping_state, c.shipping_state) as "State",
            COUNT(DISTINCT o.id) as "Order Count",
            COALESCE(SUM(o.total_gross), 0) as "Revenue"
          FROM orders o
          LEFT JOIN customers c ON c.id = o.customer_id
          WHERE o.placed_at >= $1::date AND o.placed_at <= $2::date
            AND (o.shipping_country IS NOT NULL OR c.shipping_country IS NOT NULL)
          GROUP BY COALESCE(o.shipping_country, c.shipping_country), 
                   COALESCE(o.shipping_state, c.shipping_state)
          ORDER BY "Revenue" DESC`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        // Normalize and re-aggregate the geographic data
        const normalizedGeoMap = geographicRaw.reduce((acc, row) => {
          const country = normalizeCountry(row.Country);
          const state = normalizeState(row.State, country);
          const key = `${country}|${state}`;
          if (!acc[key]) {
            acc[key] = { Country: country, State: state, 'Order Count': 0, Revenue: 0 };
          }
          acc[key]['Order Count'] += parseInt(row['Order Count']);
          acc[key].Revenue += parseFloat(row.Revenue);
          return acc;
        }, {} as Record<string, { Country: string; State: string; 'Order Count': number; Revenue: number }>);
        
        const geographic = Object.values(normalizedGeoMap).sort((a, b) => b.Revenue - a.Revenue);
        
        if (geographic.length > 0) {
          const headers = ['Country', 'State', 'Order Count', 'Revenue'];
          csv = [
            headers.join(','),
            ...geographic.map(row => 
              headers.map(h => {
                const v = row[h as keyof typeof row];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `geographic-analytics-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'status': {
        const status = await query<Record<string, unknown>>(
          `SELECT
            o.status as "Status",
            COUNT(DISTINCT o.id) as "Orders",
            COALESCE(SUM(o.total_gross), 0) as "Revenue"
          FROM orders o
          WHERE o.placed_at >= $1::date AND o.placed_at <= $2::date
          GROUP BY o.status
          ORDER BY "Revenue" DESC`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        if (status.length > 0) {
          const headers = Object.keys(status[0]);
          csv = [
            headers.join(','),
            ...status.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `order-status-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'skus': {
        const skus = await query<Record<string, unknown>>(
          `SELECT
            oi.normalized_sku as "SKU",
            sc.title as "Title",
            SUM(oi.quantity) as "Units Sold",
            COALESCE(SUM(oi.line_total), 0) as "Revenue",
            COUNT(DISTINCT o.id) as "Orders"
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          LEFT JOIN sku_catalog sc ON oi.normalized_sku = sc.normalized_sku
          WHERE o.placed_at >= $1::date AND o.placed_at <= $2::date
          GROUP BY oi.normalized_sku, sc.title
          ORDER BY "Units Sold" DESC
          LIMIT 100`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        if (skus.length > 0) {
          const headers = Object.keys(skus[0]);
          csv = [
            headers.join(','),
            ...skus.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `top-skus-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'profitability': {
        const profitability = await query<Record<string, unknown>>(
          `SELECT
            oi.normalized_sku as "SKU",
            sc.title as "Title",
            COALESCE(SUM(oi.line_total), 0) as "Revenue",
            SUM(oi.quantity) as "Units Sold",
            COALESCE(SUM(
              get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
            ), 0) as "COGS",
            COALESCE(SUM(oi.line_total), 0) - COALESCE(SUM(
              get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
            ), 0) as "Gross Profit",
            CASE
              WHEN COALESCE(SUM(oi.line_total), 0) > 0
              THEN ((COALESCE(SUM(oi.line_total), 0) - COALESCE(SUM(
                get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
              ), 0)) / COALESCE(SUM(oi.line_total), 0) * 100)
              ELSE 0
            END as "Margin %"
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          LEFT JOIN sku_catalog sc ON oi.normalized_sku = sc.normalized_sku
          WHERE o.placed_at >= $1::date AND o.placed_at <= $2::date
          GROUP BY oi.normalized_sku, sc.title
          HAVING COALESCE(SUM(oi.line_total), 0) > 0
          ORDER BY "Gross Profit" DESC
          LIMIT 100`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        if (profitability.length > 0) {
          const headers = Object.keys(profitability[0]);
          csv = [
            headers.join(','),
            ...profitability.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `sku-profitability-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'tax': {
        const taxRaw = await query<{ Country: string | null; 'Order Count': string; Revenue: string; 'Total Tax': string }>(
          `SELECT
            COALESCE(o.shipping_country, c.shipping_country, 'Unknown') as "Country",
            COUNT(DISTINCT o.id) as "Order Count",
            COALESCE(SUM(o.total_gross), 0) as "Revenue",
            COALESCE(SUM(o.total_tax), 0) as "Total Tax"
          FROM orders o
          LEFT JOIN customers c ON c.id = o.customer_id
          WHERE o.placed_at >= $1::date AND o.placed_at <= $2::date
          GROUP BY COALESCE(o.shipping_country, c.shipping_country)
          ORDER BY "Total Tax" DESC`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        // Normalize and re-aggregate the tax data
        const normalizedTaxMap = taxRaw.reduce((acc, row) => {
          const country = normalizeCountry(row.Country);
          if (!acc[country]) {
            acc[country] = { Country: country, 'Order Count': 0, Revenue: 0, 'Total Tax': 0 };
          }
          acc[country]['Order Count'] += parseInt(row['Order Count']);
          acc[country].Revenue += parseFloat(row.Revenue);
          acc[country]['Total Tax'] += parseFloat(row['Total Tax']);
          return acc;
        }, {} as Record<string, { Country: string; 'Order Count': number; Revenue: number; 'Total Tax': number }>);
        
        const tax = Object.values(normalizedTaxMap)
          .map(row => ({
            ...row,
            'Average Tax Rate %': row.Revenue > 0 ? (row['Total Tax'] / row.Revenue) * 100 : 0,
          }))
          .sort((a, b) => b['Total Tax'] - a['Total Tax']);
        
        if (tax.length > 0) {
          const headers = ['Country', 'Order Count', 'Revenue', 'Total Tax', 'Average Tax Rate %'];
          csv = [
            headers.join(','),
            ...tax.map(row => 
              headers.map(h => {
                const v = row[h as keyof typeof row];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `tax-report-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      default:
        return NextResponse.json(
          { success: false, error: 'Invalid analytics type' },
          { status: 400 }
        );
    }

    if (!csv) {
      return new NextResponse('No data found', { status: 404 });
    }

    const BOM = '\uFEFF';
    return new NextResponse(BOM + csv, {
      headers: {
        'Content-Type': 'text/csv;charset=utf-8;',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error('Error exporting analytics:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to export analytics' },
      { status: 500 }
    );
  }
}

