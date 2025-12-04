/**
 * Test script to verify sync results in database
 */

import { config } from 'dotenv';

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from './db.js';
import { loadConfig } from './config.js';

async function verifySync() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    console.log('\n=== WooCommerce Sync Verification ===\n');
    
    // Check order counts per store
    console.log('Order counts by store:');
    const orderCounts = await query<{
      platform: string;
      code: string;
      name: string;
      order_count: number;
      last_order: Date | null;
      last_synced: Date | null;
    }>(
      `SELECT 
        s.platform,
        s.code,
        s.name,
        COUNT(DISTINCT o.id) as order_count,
        MAX(o.placed_at) as last_order,
        sc.last_synced_at as last_synced
      FROM stores s
      LEFT JOIN orders o ON s.id = o.store_id
      LEFT JOIN sync_checkpoint sc ON s.id = sc.store_id
      WHERE s.platform = 'woocommerce'
      GROUP BY s.id, s.platform, s.code, s.name, sc.last_synced_at
      ORDER BY s.code`
    );
    
    for (const store of orderCounts) {
      console.log(`  ${store.name} (${store.code}):`);
      console.log(`    Orders: ${store.order_count}`);
      console.log(`    Last Order: ${store.last_order ? store.last_order.toISOString() : 'None'}`);
      console.log(`    Last Synced: ${store.last_synced ? store.last_synced.toISOString() : 'Never'}`);
      console.log('');
    }
    
    // Check data completeness
    console.log('\n=== Data Completeness ===\n');
    const completeness = await query<{
      total_orders: number;
      orders_with_email: number;
      orders_with_total: number;
      orders_with_shipping: number;
      orders_with_items: number;
    }>(
      `SELECT 
        COUNT(*) as total_orders,
        COUNT(CASE WHEN customer_email IS NOT NULL THEN 1 END) as orders_with_email,
        COUNT(CASE WHEN total_gross IS NOT NULL THEN 1 END) as orders_with_total,
        COUNT(CASE WHEN shipping_country IS NOT NULL THEN 1 END) as orders_with_shipping,
        COUNT(DISTINCT CASE WHEN oi.id IS NOT NULL THEN o.id END) as orders_with_items
      FROM orders o
      JOIN stores s ON o.store_id = s.id
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE s.platform = 'woocommerce'`
    );
    
    const stats = completeness[0];
    console.log(`Total WooCommerce Orders: ${stats.total_orders}`);
    console.log(`Orders with Email: ${stats.orders_with_email} (${((stats.orders_with_email / stats.total_orders) * 100).toFixed(1)}%)`);
    console.log(`Orders with Total: ${stats.orders_with_total} (${((stats.orders_with_total / stats.total_orders) * 100).toFixed(1)}%)`);
    console.log(`Orders with Shipping: ${stats.orders_with_shipping} (${((stats.orders_with_shipping / stats.total_orders) * 100).toFixed(1)}%)`);
    console.log(`Orders with Items: ${stats.orders_with_items} (${((stats.orders_with_items / stats.total_orders) * 100).toFixed(1)}%)`);
    
    // Check recent orders
    console.log('\n=== Recent Orders (Last 5) ===\n');
    const recentOrders = await query<{
      store_name: string;
      order_number: string;
      external_order_id: string;
      placed_at: Date;
      total_gross: number | null;
      item_count: number;
    }>(
      `SELECT 
        s.name as store_name,
        o.order_number,
        o.external_order_id,
        o.placed_at,
        o.total_gross,
        COUNT(oi.id) as item_count
      FROM orders o
      JOIN stores s ON o.store_id = s.id
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE s.platform = 'woocommerce'
      GROUP BY s.name, o.order_number, o.external_order_id, o.placed_at, o.total_gross
      ORDER BY o.placed_at DESC
      LIMIT 5`
    );
    
    for (const order of recentOrders) {
      console.log(`  ${order.store_name}: Order #${order.order_number || order.external_order_id}`);
      console.log(`    Placed: ${order.placed_at.toISOString()}`);
      console.log(`    Total: $${order.total_gross || 0}`);
      console.log(`    Items: ${order.item_count}`);
      console.log('');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

verifySync();

