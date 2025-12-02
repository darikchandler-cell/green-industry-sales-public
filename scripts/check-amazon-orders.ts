/**
 * Check for Amazon orders in the database
 */

import { query } from '../apps/backend/src/db.js';
import { initDatabase } from '../apps/backend/src/db.js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env' });

async function checkAmazonOrders() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    console.error('NEON_DATABASE_URL not set');
    process.exit(1);
  }

  initDatabase(databaseUrl);

  try {
    // Check for Amazon stores
    const amazonStores = await query<{
      id: number;
      code: string;
      name: string;
      platform: string;
      is_active: boolean;
    }>(
      `SELECT id, code, name, platform, is_active
       FROM stores
       WHERE platform = 'amazon'
       ORDER BY name`
    );

    console.log(`\n📦 Found ${amazonStores.length} Amazon store(s):\n`);
    for (const store of amazonStores) {
      console.log(`  - ${store.name} (${store.code}) - ${store.is_active ? 'Active' : 'Inactive'}`);
    }

    // Check for orders from Amazon stores
    const amazonOrders = await query<{
      count: string;
      total_revenue: string;
      latest_order: Date | null;
    }>(
      `SELECT 
        COUNT(DISTINCT o.id) as count,
        COALESCE(SUM(o.total_gross), 0) as total_revenue,
        MAX(o.placed_at) as latest_order
       FROM orders o
       JOIN stores s ON s.id = o.store_id
       WHERE s.platform = 'amazon'`
    );

    const orderCount = parseInt(amazonOrders[0]?.count || '0');
    const totalRevenue = parseFloat(amazonOrders[0]?.total_revenue || '0');
    const latestOrder = amazonOrders[0]?.latest_order;

    console.log(`\n📊 Amazon Orders Summary:\n`);
    console.log(`  Total Orders: ${orderCount}`);
    console.log(`  Total Revenue: $${totalRevenue.toFixed(2)}`);
    if (latestOrder) {
      console.log(`  Latest Order: ${new Date(latestOrder).toLocaleString()}`);
    } else {
      console.log(`  Latest Order: None`);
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
         WHERE s.platform = 'amazon'
         ORDER BY o.placed_at DESC
         LIMIT 10`
      );

      console.log(`\n🛒 Recent Amazon Orders (last 10):\n`);
      for (const order of recentOrders) {
        const date = new Date(order.placed_at).toLocaleDateString();
        const amount = order.total_gross ? `$${order.total_gross.toFixed(2)}` : '—';
        console.log(`  - ${order.order_number || order.external_order_id} | ${date} | ${amount} | ${order.status} | ${order.store_name}`);
      }
    } else {
      console.log(`\n⚠️  No Amazon orders found in the database.`);
      console.log(`\n   This could mean:`);
      console.log(`   1. The sync hasn't run yet`);
      console.log(`   2. There are no orders in your Amazon account`);
      console.log(`   3. There's an issue with the Amazon API connection`);
      console.log(`   4. The region/marketplace configuration is incorrect`);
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
       WHERE s.platform = 'amazon'`
    );

    if (checkpoints.length > 0) {
      console.log(`\n🔄 Sync Checkpoints:\n`);
      for (const cp of checkpoints) {
        if (cp.last_synced_at) {
          console.log(`  - ${cp.store_name}: Last synced ${new Date(cp.last_synced_at).toLocaleString()}`);
        } else {
          console.log(`  - ${cp.store_name}: Never synced`);
        }
      }
    } else {
      console.log(`\n⚠️  No sync checkpoints found for Amazon stores.`);
    }

  } catch (error) {
    console.error('Error checking Amazon orders:', error);
    process.exit(1);
  }
}

checkAmazonOrders()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

