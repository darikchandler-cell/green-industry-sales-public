/**
 * Export Reports Data to CSV
 * GET /api/export/reports - Export reports data to CSV
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const reportType = searchParams.get('type'); // 'refunds', 'segmentation', 'platform', 'catalog'
    const from = searchParams.get('from');
    const to = searchParams.get('to');

    let csv = '';
    let filename = '';

    switch (reportType) {
      case 'refunds': {
        const refunds = await query<Record<string, unknown>>(
          `SELECT
            o.status as "Status",
            COUNT(DISTINCT o.id) as "Order Count",
            COALESCE(SUM(o.total_gross), 0) as "Revenue"
          FROM orders o
          WHERE o.placed_at >= $1::date AND o.placed_at <= $2::date
          GROUP BY o.status
          ORDER BY "Revenue" DESC`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        if (refunds.length > 0) {
          const headers = Object.keys(refunds[0]);
          csv = [
            headers.join(','),
            ...refunds.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `refunds-report-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'segmentation': {
        const segmentation = await query<Record<string, unknown>>(
          `SELECT
            CASE
              WHEN c.total_revenue >= 10000 THEN 'VIP (10k+)'
              WHEN c.total_revenue >= 5000 THEN 'High Value (5k-10k)'
              WHEN c.total_revenue >= 1000 THEN 'Medium (1k-5k)'
              WHEN c.total_revenue >= 100 THEN 'Low (100-1k)'
              ELSE 'New (<100)'
            END as "Segment",
            COUNT(*) as "Customer Count",
            SUM(c.total_revenue) as "Total Revenue",
            AVG(c.total_revenue) as "Avg Revenue",
            SUM(c.total_orders) as "Total Orders"
          FROM customers c
          WHERE c.first_order_date >= $1::date AND c.first_order_date <= $2::date
          GROUP BY "Segment"
          ORDER BY "Total Revenue" DESC`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        if (segmentation.length > 0) {
          const headers = Object.keys(segmentation[0]);
          csv = [
            headers.join(','),
            ...segmentation.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `customer-segmentation-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'platform': {
        const platform = await query<Record<string, unknown>>(
          `SELECT
            s.platform as "Platform",
            s.name as "Store Name",
            COUNT(DISTINCT o.id) as "Orders",
            COALESCE(SUM(o.total_gross), 0) as "Revenue",
            SUM(oi.quantity) as "Units Sold",
            COALESCE(SUM(o.total_gross), 0) / NULLIF(COUNT(DISTINCT o.id), 0) as "Avg Order Value"
          FROM stores s
          LEFT JOIN orders o ON s.id = o.store_id
            AND o.placed_at >= $1::date AND o.placed_at <= $2::date
          LEFT JOIN order_items oi ON o.id = oi.order_id
          GROUP BY s.id, s.platform, s.name
          ORDER BY "Revenue" DESC`,
          [from || '2020-01-01', to || new Date().toISOString().split('T')[0]]
        );
        
        if (platform.length > 0) {
          const headers = Object.keys(platform[0]);
          csv = [
            headers.join(','),
            ...platform.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `platform-comparison-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'catalog': {
        const catalog = await query<Record<string, unknown>>(
          `SELECT
            sc.normalized_sku as "SKU",
            sc.title as "Title",
            sc.category as "Category",
            COUNT(DISTINCT o.id) as "Total Orders",
            SUM(oi.quantity) as "Total Units",
            COALESCE(SUM(oi.line_total), 0) as "Total Revenue",
            MIN(o.placed_at) as "First Sale",
            MAX(o.placed_at) as "Last Sale"
          FROM sku_catalog sc
          LEFT JOIN order_items oi ON sc.normalized_sku = oi.normalized_sku
          LEFT JOIN orders o ON oi.order_id = o.id
          GROUP BY sc.normalized_sku, sc.title, sc.category
          ORDER BY "Total Revenue" DESC`
        );
        
        if (catalog.length > 0) {
          const headers = Object.keys(catalog[0]);
          csv = [
            headers.join(','),
            ...catalog.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `catalog-report-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      case 'sync': {
        const syncStatus = await query<Record<string, unknown>>(
          `SELECT
            s.name as "Store Name",
            s.platform as "Platform",
            s.code as "Store Code",
            sc.last_synced_at as "Last Synced At",
            EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at)) / 3600 as "Hours Since Sync",
            CASE
              WHEN sc.last_synced_at IS NULL THEN 'Never Synced'
              WHEN EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at)) / 3600 < 24 THEN 'Healthy'
              WHEN EXTRACT(EPOCH FROM (NOW() - sc.last_synced_at)) / 3600 < 48 THEN 'Warning'
              ELSE 'Critical'
            END as "Status"
          FROM stores s
          LEFT JOIN sync_checkpoints sc ON s.id = sc.store_id
          ORDER BY "Hours Since Sync" DESC NULLS LAST`
        );
        
        if (syncStatus.length > 0) {
          const headers = Object.keys(syncStatus[0]);
          csv = [
            headers.join(','),
            ...syncStatus.map(row => 
              headers.map(h => {
                const v = row[h];
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n') 
                  ? `"${s.replace(/"/g, '""')}"` : s;
              }).join(',')
            )
          ].join('\n');
          filename = `sync-status-${new Date().toISOString().split('T')[0]}.csv`;
        }
        break;
      }

      default:
        return NextResponse.json(
          { success: false, error: 'Invalid report type' },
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
    console.error('Error exporting report:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to export report' },
      { status: 500 }
    );
  }
}

