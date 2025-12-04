/**
 * Check Walmart Orders in Database
 * 
 * This script checks if Walmart orders exist in the database and provides
 * diagnostic information about why they might not be showing in the UI.
 */

import * as dotenv from 'dotenv';
dotenv.config({ path: '.env' });

import { initDatabase, query, queryOne } from '../apps/backend/src/db.js';

async function checkWalmartOrders() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    console.error('NEON_DATABASE_URL not set');
    process.exit(1);
  }

  initDatabase(databaseUrl);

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

    console.log(`\n📦 Found ${walmartStores.length} Walmart store(s):\n`);
    for (const store of walmartStores) {
      console.log(`  - ${store.name} (${store.code}) - ${store.is_active ? 'Active' : 'Inactive'}`);
    }

    if (walmartStores.length === 0) {
      console.log(`\n⚠️  No Walmart stores found in the database.`);
      console.log(`\n   This means the sync hasn't created a store record yet.`);
      console.log(`   Possible reasons:`);
      console.log(`   1. The sync hasn't run yet`);
      console.log(`   2. The Walmart credentials are invalid or not configured`);
      console.log(`   3. The sync failed before creating the store record`);
      return;
    }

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

    console.log(`\n📊 Walmart Orders Summary (ALL TIME):\n`);
    console.log(`  Total Orders: ${orderCount}`);
    console.log(`  Total Revenue: $${totalRevenue.toFixed(2)}`);
    if (earliestOrder) {
      console.log(`  Earliest Order: ${new Date(earliestOrder).toLocaleString()}`);
    }
    if (latestOrder) {
      console.log(`  Latest Order: ${new Date(latestOrder).toLocaleString()}`);
    }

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
    console.log(`\n  Orders in Last 30 Days: ${ordersLast30}`);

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

    console.log(`\n📋 Orders by Status:\n`);
    for (const row of ordersByStatus) {
      console.log(`  - ${row.status}: ${row.count} orders`);
    }

    // Get recent orders
    if (orderCount > 0) {
      const recentOrders = await query<{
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
      );

      console.log(`\n🛒 Recent Walmart Orders (last 10):\n`);
      for (const order of recentOrders) {
        const date = new Date(order.placed_at).toLocaleDateString();
        const amount = order.total_gross ? `$${order.total_gross.toFixed(2)}` : '—';
        console.log(`  - ${order.order_number || order.external_order_id} | ${date} | ${amount} | ${order.status} | ${order.store_name}`);
      }
    } else {
      console.log(`\n⚠️  No Walmart orders found in the database.`);
      console.log(`\n   This could mean:`);
      console.log(`   1. The sync hasn't run yet`);
      console.log(`   2. There are no orders in your Walmart account`);
      console.log(`   3. There's an issue with the Walmart API connection`);
      console.log(`   4. The credentials are invalid or expired`);
    }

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

    if (checkpoints.length > 0) {
      console.log(`\n🔄 Sync Checkpoints:\n`);
      for (const checkpoint of checkpoints) {
        if (checkpoint.last_synced_at) {
          console.log(`  - ${checkpoint.store_name}: Last synced ${new Date(checkpoint.last_synced_at).toLocaleString()}`);
        } else {
          console.log(`  - ${checkpoint.store_name}: Never synced`);
        }
      }
    } else {
      console.log(`\n⚠️  No sync checkpoints found for Walmart stores.`);
      console.log(`   This means the sync has never run successfully.`);
    }

    // Diagnostic: Check if orders exist but are outside date range
    if (orderCount > 0 && ordersLast30 === 0) {
      console.log(`\n💡 DIAGNOSTIC: You have ${orderCount} Walmart orders, but none in the last 30 days.`);
      console.log(`   The UI defaults to showing orders from the last 30 days.`);
      console.log(`   To see older orders, adjust the date range in the UI.`);
    }

    // Diagnostic: Check if orders exist but have wrong status
    if (orderCount > 0) {
      const processingOrders = ordersByStatus.find(s => s.status === 'processing');
      if (processingOrders && parseInt(processingOrders.count) > 0) {
        console.log(`\n💡 DIAGNOSTIC: You have ${processingOrders.count} orders with status 'processing'.`);
        console.log(`   Walmart orders default to 'processing' status.`);
        console.log(`   Make sure your status filter includes 'processing' or is cleared.`);
      }
    }

  } catch (error) {
    console.error('Error checking Walmart orders:', error);
    process.exit(1);
  }
}

checkWalmartOrders().catch(console.error);

