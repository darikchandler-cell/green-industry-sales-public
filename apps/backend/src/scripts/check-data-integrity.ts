/**
 * Data Integrity Check Script
 * 
 * Checks for missing relationships, orphaned data, and sync issues
 */

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'data_integrity_check' });

interface IntegrityReport {
  ordersWithoutCustomer: {
    count: number;
    withEmail: number;
    sample: Array<{ id: number; order_number: string | null; customer_email: string | null; placed_at: Date }>;
  };
  ordersWithoutStore: {
    count: number;
  };
  orderItemsWithoutSku: {
    count: number;
    sample: Array<{ id: number; order_id: number; raw_sku: string; normalized_sku: string }>;
  };
  ordersWithoutItems: {
    count: number;
    sample: Array<{ id: number; order_number: string | null; placed_at: Date }>;
  };
  customersWithoutOrders: {
    count: number;
    sample: Array<{ id: number; email: string | null; created_at: Date }>;
  };
  ordersWithoutShippingCosts: {
    count: number;
    withShippingRevenue: number;
    sample: Array<{ id: number; order_number: string | null; total_shipping: number | null; shipping_cost_actual: number | null }>;
  };
  orderItemsWithoutCogs: {
    count: number;
    withRevenue: number;
    sample: Array<{ id: number; order_id: number; normalized_sku: string; line_total: number | null }>;
  };
  materializedViewStale: {
    lastRefresh: Date | null;
    daysSinceRefresh: number | null;
    orderCountSinceRefresh: number;
    viewExists: boolean;
  };
  customerStatsStale: {
    customersWithStaleStats: number;
    sample: Array<{ id: number; email: string | null; calculated_revenue: string; stored_revenue: string }>;
  };
}

async function checkDataIntegrity(): Promise<IntegrityReport> {
  log.info('Starting data integrity check');

  // 1. Orders without customer_id (but may have customer_email)
  const ordersWithoutCustomer = await query<{
    id: number;
    order_number: string | null;
    customer_email: string | null;
    placed_at: Date;
  }>(
    `SELECT 
      id, order_number, customer_email, placed_at
    FROM orders
    WHERE customer_id IS NULL
    ORDER BY placed_at DESC
    LIMIT 10`
  );

  const ordersWithoutCustomerCount = await query<{
    count: string;
    with_email: string;
  }>(
    `SELECT 
      COUNT(*) as count,
      COUNT(*) FILTER (WHERE customer_email IS NOT NULL) as with_email
    FROM orders
    WHERE customer_id IS NULL`
  );

  // 2. Orders without store (should never happen due to FK constraint, but check anyway)
  const ordersWithoutStore = await query<{ count: string }>(
    `SELECT COUNT(*) as count
    FROM orders o
    WHERE NOT EXISTS (SELECT 1 FROM stores s WHERE s.id = o.store_id)`
  );

  // 3. Order items without valid SKU in catalog
  const orderItemsWithoutSku = await query<{
    id: number;
    order_id: number;
    raw_sku: string;
    normalized_sku: string;
  }>(
    `SELECT oi.id, oi.order_id, oi.raw_sku, oi.normalized_sku
    FROM order_items oi
    WHERE NOT EXISTS (
      SELECT 1 FROM sku_catalog sc WHERE sc.normalized_sku = oi.normalized_sku
    )
    LIMIT 10`
  );

  const orderItemsWithoutSkuCount = await query<{ count: string }>(
    `SELECT COUNT(*) as count
    FROM order_items oi
    WHERE NOT EXISTS (
      SELECT 1 FROM sku_catalog sc WHERE sc.normalized_sku = oi.normalized_sku
    )`
  );

  // 4. Orders without order items
  const ordersWithoutItems = await query<{
    id: number;
    order_number: string | null;
    placed_at: Date;
  }>(
    `SELECT o.id, o.order_number, o.placed_at
    FROM orders o
    WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id)
    ORDER BY o.placed_at DESC
    LIMIT 10`
  );

  const ordersWithoutItemsCount = await query<{ count: string }>(
    `SELECT COUNT(*) as count
    FROM orders o
    WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id)`
  );

  // 5. Customers without any orders
  const customersWithoutOrders = await query<{
    id: number;
    email: string | null;
    created_at: Date;
  }>(
    `SELECT c.id, c.email, c.created_at
    FROM customers c
    WHERE NOT EXISTS (
      SELECT 1 FROM orders o WHERE o.customer_id = c.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM custom_orders co WHERE co.customer_id = c.id
    )
    ORDER BY c.created_at DESC
    LIMIT 10`
  );

  const customersWithoutOrdersCount = await query<{ count: string }>(
    `SELECT COUNT(*) as count
    FROM customers c
    WHERE NOT EXISTS (
      SELECT 1 FROM orders o WHERE o.customer_id = c.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM custom_orders co WHERE co.customer_id = c.id
    )`
  );

  // 6. Orders with shipping revenue but no shipping costs
  const ordersWithoutShippingCosts = await query<{
    id: number;
    order_number: string | null;
    total_shipping: number | null;
    shipping_cost_actual: number | null;
  }>(
    `SELECT id, order_number, total_shipping, shipping_cost_actual
    FROM orders
    WHERE total_shipping > 0 AND shipping_cost_actual IS NULL
    ORDER BY placed_at DESC
    LIMIT 10`
  );

  const ordersWithoutShippingCostsCount = await query<{
    count: string;
    with_revenue: string;
  }>(
    `SELECT 
      COUNT(*) as count,
      COUNT(*) FILTER (WHERE total_shipping > 0) as with_revenue
    FROM orders
    WHERE total_shipping > 0 AND shipping_cost_actual IS NULL`
  );

  // 7. Order items without COGS (but have revenue)
  const orderItemsWithoutCogs = await query<{
    id: number;
    order_id: number;
    normalized_sku: string;
    line_total: number | null;
  }>(
    `SELECT oi.id, oi.order_id, oi.normalized_sku, oi.line_total
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE oi.line_total > 0
    AND NOT EXISTS (
      SELECT 1 FROM sku_price_history sph
      WHERE sph.normalized_sku = oi.normalized_sku
      AND sph.effective_from <= o.placed_at
      AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
    )
    ORDER BY o.placed_at DESC
    LIMIT 10`
  );

  const orderItemsWithoutCogsCount = await query<{
    count: string;
    with_revenue: string;
  }>(
    `SELECT 
      COUNT(*) as count,
      COUNT(*) FILTER (WHERE oi.line_total > 0) as with_revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE oi.line_total > 0
    AND NOT EXISTS (
      SELECT 1 FROM sku_price_history sph
      WHERE sph.normalized_sku = oi.normalized_sku
      AND sph.effective_from <= o.placed_at
      AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
    )`
  );

  // 8. Materialized view staleness
  // Note: pg_stat_user_tables may not have accurate refresh time
  // We'll check if view exists and count orders instead
  const latestOrderDate = await query<{ max_date: Date | null }>(
    `SELECT MAX(placed_at) as max_date FROM orders`
  );

  // Check if materialized view exists
  const viewExistsCheck = await query<{ exists: boolean }>(
    `SELECT EXISTS (
      SELECT 1 FROM pg_matviews WHERE matviewname = 'sku_sales_daily'
    ) as exists`
  ).catch(() => [{ exists: false }]);

  const viewExistsResult = viewExistsCheck[0]?.exists || false;

  // Get a sample of the materialized view to see if it's being used
  let materializedViewSample: Array<{ day: Date | null }> = [];
  let orderCountSinceRefresh: Array<{ count: string }> = [{ count: '0' }];

  if (viewExistsResult) {
    materializedViewSample = await query<{ day: Date | null }>(
      `SELECT MAX(day) as day FROM sku_sales_daily LIMIT 1`
    ).catch(() => []);

    orderCountSinceRefresh = await query<{ count: string }>(
      `SELECT COUNT(*) as count
      FROM orders
      WHERE placed_at > COALESCE(
        (SELECT MAX(day) FROM sku_sales_daily),
        '1970-01-01'::timestamp
      )`
    ).catch(() => [{ count: '0' }]);
  }

  const latestOrder = latestOrderDate[0]?.max_date || null;
  const viewLatestDay = materializedViewSample[0]?.day || null;
  
  const daysSinceRefresh = viewLatestDay && latestOrder
    ? Math.floor((new Date(latestOrder).getTime() - new Date(viewLatestDay).getTime()) / (1000 * 60 * 60 * 24))
    : null;

  // 9. Customer stats staleness (compare stored vs calculated)
  const customerStatsStale = await query<{
    id: number;
    email: string | null;
    calculated_revenue: string;
    stored_revenue: string;
  }>(
    `SELECT 
      c.id,
      c.email,
      COALESCE((
        SELECT SUM(o.total_gross) 
        FROM orders o 
        WHERE o.customer_id = c.id 
        AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
      ) + (
        SELECT SUM(co.total_customer_paid)
        FROM custom_orders co
        WHERE co.customer_id = c.id
        AND co.status = 'paid'
      ), 0)::text as calculated_revenue,
      c.total_revenue::text as stored_revenue
    FROM customers c
    WHERE ABS(
      COALESCE((
        SELECT SUM(o.total_gross) 
        FROM orders o 
        WHERE o.customer_id = c.id 
        AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
      ) + (
        SELECT SUM(co.total_customer_paid)
        FROM custom_orders co
        WHERE co.customer_id = c.id
        AND co.status = 'paid'
      ), 0) - c.total_revenue
    ) > 0.01
    LIMIT 10`
  );

  const customerStatsStaleCount = await query<{ count: string }>(
    `SELECT COUNT(*) as count
    FROM customers c
    WHERE ABS(
      COALESCE((
        SELECT SUM(o.total_gross) 
        FROM orders o 
        WHERE o.customer_id = c.id 
        AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
      ) + (
        SELECT SUM(co.total_customer_paid)
        FROM custom_orders co
        WHERE co.customer_id = c.id
        AND co.status = 'paid'
      ), 0) - c.total_revenue
    ) > 0.01`
  );

  return {
    ordersWithoutCustomer: {
      count: parseInt(ordersWithoutCustomerCount[0]?.count || '0'),
      withEmail: parseInt(ordersWithoutCustomerCount[0]?.with_email || '0'),
      sample: ordersWithoutCustomer,
    },
    ordersWithoutStore: {
      count: parseInt(ordersWithoutStore[0]?.count || '0'),
    },
    orderItemsWithoutSku: {
      count: parseInt(orderItemsWithoutSkuCount[0]?.count || '0'),
      sample: orderItemsWithoutSku,
    },
    ordersWithoutItems: {
      count: parseInt(ordersWithoutItemsCount[0]?.count || '0'),
      sample: ordersWithoutItems,
    },
    customersWithoutOrders: {
      count: parseInt(customersWithoutOrdersCount[0]?.count || '0'),
      sample: customersWithoutOrders,
    },
    ordersWithoutShippingCosts: {
      count: parseInt(ordersWithoutShippingCostsCount[0]?.count || '0'),
      withShippingRevenue: parseInt(ordersWithoutShippingCostsCount[0]?.with_revenue || '0'),
      sample: ordersWithoutShippingCosts,
    },
    orderItemsWithoutCogs: {
      count: parseInt(orderItemsWithoutCogsCount[0]?.count || '0'),
      withRevenue: parseInt(orderItemsWithoutCogsCount[0]?.with_revenue || '0'),
      sample: orderItemsWithoutCogs,
    },
    materializedViewStale: {
      lastRefresh: viewLatestDay,
      daysSinceRefresh,
      orderCountSinceRefresh: parseInt(orderCountSinceRefresh[0]?.count || '0'),
      viewExists: viewExistsResult,
    },
    customerStatsStale: {
      customersWithStaleStats: parseInt(customerStatsStaleCount[0]?.count || '0'),
      sample: customerStatsStale,
    },
  };
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);

    log.info('Running data integrity check...');
    const report = await checkDataIntegrity();

    console.log('\n' + '='.repeat(80));
    console.log('DATA INTEGRITY REPORT');
    console.log('='.repeat(80) + '\n');

    // Orders without customer
    console.log('📋 ORDERS WITHOUT CUSTOMER_ID');
    console.log(`   Total: ${report.ordersWithoutCustomer.count}`);
    console.log(`   With email (can be backfilled): ${report.ordersWithoutCustomer.withEmail}`);
    if (report.ordersWithoutCustomer.sample.length > 0) {
      console.log('   Sample orders:');
      report.ordersWithoutCustomer.sample.slice(0, 5).forEach(o => {
        console.log(`     - Order #${o.order_number || o.id} (${o.customer_email || 'no email'}) - ${o.placed_at.toISOString().split('T')[0]}`);
      });
    }
    console.log('');

    // Orders without store
    if (report.ordersWithoutStore.count > 0) {
      console.log('⚠️  ORDERS WITHOUT STORE (CRITICAL!)');
      console.log(`   Total: ${report.ordersWithoutStore.count}`);
      console.log('   ⚠️  This should never happen - indicates data corruption');
      console.log('');
    }

    // Order items without SKU
    if (report.orderItemsWithoutSku.count > 0) {
      console.log('⚠️  ORDER ITEMS WITHOUT SKU IN CATALOG');
      console.log(`   Total: ${report.orderItemsWithoutSku.count}`);
      console.log('   Sample:');
      report.orderItemsWithoutSku.sample.slice(0, 5).forEach(oi => {
        console.log(`     - Item ${oi.id} (Order ${oi.order_id}): ${oi.raw_sku} → ${oi.normalized_sku}`);
      });
      console.log('');
    }

    // Orders without items
    if (report.ordersWithoutItems.count > 0) {
      console.log('⚠️  ORDERS WITHOUT ITEMS');
      console.log(`   Total: ${report.ordersWithoutItems.count}`);
      console.log('   Sample:');
      report.ordersWithoutItems.sample.slice(0, 5).forEach(o => {
        console.log(`     - Order #${o.order_number || o.id} - ${o.placed_at.toISOString().split('T')[0]}`);
      });
      console.log('');
    }

    // Customers without orders
    if (report.customersWithoutOrders.count > 0) {
      console.log('ℹ️  CUSTOMERS WITHOUT ORDERS');
      console.log(`   Total: ${report.customersWithoutOrders.count}`);
      console.log('   (This is normal - customers may be created but never complete orders)');
      console.log('');
    }

    // Orders without shipping costs
    if (report.ordersWithoutShippingCosts.count > 0) {
      console.log('📦 ORDERS WITHOUT SHIPPING COSTS');
      console.log(`   Total: ${report.ordersWithoutShippingCosts.count}`);
      console.log(`   With shipping revenue: ${report.ordersWithoutShippingCosts.withShippingRevenue}`);
      console.log('   Action: Run Shippo sync to backfill shipping costs');
      console.log('');
    }

    // Order items without COGS
    if (report.orderItemsWithoutCogs.count > 0) {
      console.log('💰 ORDER ITEMS WITHOUT COGS');
      console.log(`   Total: ${report.orderItemsWithoutCogs.count}`);
      console.log(`   With revenue: ${report.orderItemsWithoutCogs.withRevenue}`);
      console.log('   Action: Run COGS backfill: npm run backfill:cogs');
      console.log('');
    }

    // Materialized view
    console.log('📊 MATERIALIZED VIEW STATUS');
    if (!report.materializedViewStale.viewExists) {
      console.log('   ⚠️  Materialized view does not exist');
      console.log('   Action: Create materialized view (run migrations or schema setup)');
    } else if (report.materializedViewStale.lastRefresh) {
      console.log(`   Latest day in view: ${report.materializedViewStale.lastRefresh.toISOString().split('T')[0]}`);
      if (report.materializedViewStale.daysSinceRefresh !== null) {
        console.log(`   Days behind latest order: ${report.materializedViewStale.daysSinceRefresh}`);
      }
    } else {
      console.log('   View appears empty or never refreshed');
    }
    console.log(`   Orders since last refresh: ${report.materializedViewStale.orderCountSinceRefresh}`);
    if (report.materializedViewStale.viewExists && report.materializedViewStale.orderCountSinceRefresh > 0) {
      console.log('   Action: Refresh materialized view for better performance');
      console.log('   Command: REFRESH MATERIALIZED VIEW CONCURRENTLY sku_sales_daily;');
    }
    console.log('');

    // Customer stats
    if (report.customerStatsStale.customersWithStaleStats > 0) {
      console.log('👥 CUSTOMER STATS STALE');
      console.log(`   Customers with stale stats: ${report.customerStatsStale.customersWithStaleStats}`);
      console.log('   Sample:');
      report.customerStatsStale.sample.slice(0, 5).forEach(c => {
        console.log(`     - Customer ${c.id} (${c.email || 'no email'}): Stored $${c.stored_revenue} vs Calculated $${c.calculated_revenue}`);
      });
      console.log('   Action: Recalculate customer stats');
      console.log('   Command: npm run recalculate:customer-stats');
      console.log('');
    }

    console.log('='.repeat(80));
    console.log('SUMMARY');
    console.log('='.repeat(80));
    
    const issues = [
      report.ordersWithoutStore.count > 0 && '⚠️  Orders without store (CRITICAL)',
      report.orderItemsWithoutSku.count > 0 && '⚠️  Order items without SKU',
      report.ordersWithoutItems.count > 0 && '⚠️  Orders without items',
      report.ordersWithoutShippingCosts.count > 0 && '📦 Orders need shipping costs',
      report.orderItemsWithoutCogs.count > 0 && '💰 Order items need COGS',
      report.materializedViewStale.orderCountSinceRefresh > 0 && '📊 Materialized view needs refresh',
      report.customerStatsStale.customersWithStaleStats > 0 && '👥 Customer stats need update',
    ].filter(Boolean);

    if (issues.length === 0) {
      console.log('✅ No critical issues found!');
    } else {
      console.log(`Found ${issues.length} issue(s) to address:`);
      issues.forEach(issue => console.log(`  - ${issue}`));
    }

    console.log('');

    log.info('Data integrity check completed', {
      issuesFound: issues.length,
    });

  } catch (error) {
    log.error('Data integrity check failed', error as Error);
    console.error('Error:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('check-data-integrity.ts')) {
  main();
}

export { checkDataIntegrity };

