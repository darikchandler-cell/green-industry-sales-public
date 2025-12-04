/**
 * Walmart Orders Diagnostic API
 * GET /api/diagnostics/walmart-orders - Check if Walmart orders exist in database
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Check for Walmart stores
    const walmartStores = await query<{
      id: number;
      code: string;
      name: string;
      platform: string;
      is_active: boolean;
    }>(
      `SELECT id, code, name, platform, is_active
       FROM stores
       WHERE platform = 'walmart'
       ORDER BY name`
    );

    // Check for orders from Walmart stores (NO DATE FILTER)
    const walmartOrdersAll = await query<{
      count: string;
      total_revenue: string;
      earliest_order: Date | null;
      latest_order: Date | null;
    }>(
      `SELECT 
        COUNT(DISTINCT o.id) as count,
        COALESCE(SUM(o.total_gross), 0) as total_revenue,
        MIN(o.placed_at) as earliest_order,
        MAX(o.placed_at) as latest_order
       FROM orders o
       JOIN stores s ON s.id = o.store_id
       WHERE s.platform = 'walmart'`
    );

    const orderCount = parseInt(walmartOrdersAll[0]?.count || '0');
    const totalRevenue = parseFloat(walmartOrdersAll[0]?.total_revenue || '0');
    const earliestOrder = walmartOrdersAll[0]?.earliest_order;
    const latestOrder = walmartOrdersAll[0]?.latest_order;

    // Check orders in last 30 days (default UI filter)
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);

    const walmartOrdersLast30 = await query<{
      count: string;
    }>(
      `SELECT 
        COUNT(DISTINCT o.id) as count
       FROM orders o
       JOIN stores s ON s.id = o.store_id
       WHERE s.platform = 'walmart'
         AND o.placed_at >= $1
         AND o.placed_at <= $2`,
      [thirtyDaysAgo, today]
    );

    const ordersLast30 = parseInt(walmartOrdersLast30[0]?.count || '0');

    // Check orders by status
    const ordersByStatus = await query<{
      status: string;
      count: string;
    }>(
      `SELECT 
        o.status,
        COUNT(DISTINCT o.id) as count
       FROM orders o
       JOIN stores s ON s.id = o.store_id
       WHERE s.platform = 'walmart'
       GROUP BY o.status
       ORDER BY count DESC`
    );

    // Get recent orders (last 10)
    const recentOrders = orderCount > 0 ? await query<{
      id: number;
      external_order_id: string;
      order_number: string;
      placed_at: Date;
      total_gross: number | null;
      status: string;
      store_name: string;
    }>(
      `SELECT 
        o.id,
        o.external_order_id,
        o.order_number,
        o.placed_at,
        o.total_gross,
        o.status,
        s.name as store_name
       FROM orders o
       JOIN stores s ON s.id = o.store_id
       WHERE s.platform = 'walmart'
       ORDER BY o.placed_at DESC
       LIMIT 10`
    ) : [];

    // Check sync checkpoints
    const checkpoints = await query<{
      store_id: number;
      store_name: string;
      last_synced_at: Date | null;
    }>(
      `SELECT 
        sc.store_id,
        s.name as store_name,
        sc.last_synced_at
       FROM sync_checkpoint sc
       JOIN stores s ON s.id = sc.store_id
       WHERE s.platform = 'walmart'`
    );

    return NextResponse.json({
      success: true,
      data: {
        stores: walmartStores,
        orders: {
          total: orderCount,
          totalRevenue,
          earliestOrder: earliestOrder ? new Date(earliestOrder).toISOString() : null,
          latestOrder: latestOrder ? new Date(latestOrder).toISOString() : null,
          last30Days: ordersLast30,
        },
        ordersByStatus: ordersByStatus.map(s => ({
          status: s.status,
          count: parseInt(s.count),
        })),
        recentOrders: recentOrders.map(o => ({
          id: o.id,
          externalOrderId: o.external_order_id,
          orderNumber: o.order_number,
          placedAt: new Date(o.placed_at).toISOString(),
          totalGross: o.total_gross,
          status: o.status,
          storeName: o.store_name,
        })),
        syncCheckpoints: checkpoints.map(cp => ({
          storeId: cp.store_id,
          storeName: cp.store_name,
          lastSyncedAt: cp.last_synced_at ? new Date(cp.last_synced_at).toISOString() : null,
        })),
        diagnostics: {
          hasOrders: orderCount > 0,
          hasOrdersInLast30Days: ordersLast30 > 0,
          hasStores: walmartStores.length > 0,
          hasSyncCheckpoints: checkpoints.length > 0,
          possibleIssues: [
            orderCount === 0 && walmartStores.length === 0 ? 'No Walmart stores found - sync may have never run' : null,
            orderCount === 0 && walmartStores.length > 0 ? 'Walmart store exists but no orders - sync may have failed' : null,
            orderCount > 0 && ordersLast30 === 0 ? `You have ${orderCount} Walmart orders, but none in the last 30 days. Adjust the date range in the UI.` : null,
            ordersByStatus.find(s => s.status === 'processing' && parseInt(s.count) > 0) ? 'Walmart orders default to "processing" status - make sure your status filter includes "processing"' : null,
          ].filter(Boolean),
        },
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

