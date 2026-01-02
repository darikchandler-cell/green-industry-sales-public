/**
 * Diagnose and Test Shippo Costs
 * 
 * This script:
 * 1. Checks current state of shipping costs in database
 * 2. Identifies orders that need syncing
 * 3. Tests syncing a sample of orders
 * 4. Verifies the results
 * 
 * Usage: 
 *   npx tsx src/scripts/diagnose-shippo-costs.ts
 *   npx tsx src/scripts/diagnose-shippo-costs.ts --test-sync
 */

import 'dotenv/config';
import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { syncShippoCostsForOrders } from '../sync/syncShippoCosts.js';
import { getSalesMetrics } from '../reports/summaryQueries.js';
// Date helper function
function subDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() - days);
  return result;
}

const TEST_SYNC = process.argv.includes('--test-sync');

async function diagnoseShippoCosts() {
  console.log('🔍 Diagnosing Shippo Shipping Costs\n');
  console.log('='.repeat(60));

  const config = loadConfig();
  initDatabase(config.databaseUrl);

  try {
    // 1. Check overall statistics
    console.log('\n📊 Step 1: Overall Statistics');
    console.log('-'.repeat(60));
    
    const overallStats = await query<{
      total_orders: string;
      orders_with_shipping_cost: string;
      orders_without_shipping_cost: string;
      total_shipping_cost_sum: string;
      orders_with_total_shipping: string;
    }>(`
      SELECT 
        COUNT(*) as total_orders,
        COUNT(CASE WHEN shipping_cost_actual IS NOT NULL THEN 1 END) as orders_with_shipping_cost,
        COUNT(CASE WHEN shipping_cost_actual IS NULL THEN 1 END) as orders_without_shipping_cost,
        SUM(COALESCE(shipping_cost_actual, 0)) as total_shipping_cost_sum,
        COUNT(CASE WHEN total_shipping > 0 THEN 1 END) as orders_with_total_shipping
      FROM orders
      WHERE status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
    `);

    const stats = overallStats[0];
    const totalOrders = parseInt(stats.total_orders || '0');
    const withCost = parseInt(stats.orders_with_shipping_cost || '0');
    const withoutCost = parseInt(stats.orders_without_shipping_cost || '0');
    const totalCost = parseFloat(stats.total_shipping_cost_sum || '0');
    const withTotalShipping = parseInt(stats.orders_with_total_shipping || '0');

    console.log(`Total Orders: ${totalOrders}`);
    console.log(`Orders with Shippo Cost: ${withCost} (${totalOrders > 0 ? ((withCost / totalOrders) * 100).toFixed(1) : '0'}%)`);
    console.log(`Orders without Shippo Cost: ${withoutCost} (${totalOrders > 0 ? ((withoutCost / totalOrders) * 100).toFixed(1) : '0'}%)`);
    console.log(`Total Shippo Costs in DB: $${totalCost.toFixed(2)}`);
    console.log(`Orders with customer-paid shipping: ${withTotalShipping}`);

    // 2. Check orders that need syncing
    console.log('\n📋 Step 2: Orders Needing Sync');
    console.log('-'.repeat(60));
    
    const needsSync = await query<{
      count: string;
      total_customer_paid: string;
    }>(`
      SELECT 
        COUNT(*) as count,
        SUM(total_shipping) as total_customer_paid
      FROM orders
      WHERE shipping_cost_actual IS NULL
        AND total_shipping IS NOT NULL
        AND total_shipping > 0
        AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
    `);

    const syncNeeded = parseInt(needsSync[0]?.count || '0');
    const customerPaidTotal = parseFloat(needsSync[0]?.total_customer_paid || '0');

    console.log(`Orders needing sync: ${syncNeeded}`);
    console.log(`Total customer-paid shipping for unsynced orders: $${customerPaidTotal.toFixed(2)}`);

    if (syncNeeded === 0) {
      console.log('✅ All orders that should have shipping costs are synced!');
    } else {
      console.log(`⚠️  ${syncNeeded} orders need syncing`);
    }

    // 3. Check recent orders (last 30 days)
    console.log('\n📅 Step 3: Recent Orders (Last 30 Days)');
    console.log('-'.repeat(60));
    
    const thirtyDaysAgo = subDays(new Date(), 30);
    const recentStats = await query<{
      total: string;
      with_cost: string;
      without_cost: string;
      total_cost: string;
    }>(`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN shipping_cost_actual IS NOT NULL THEN 1 END) as with_cost,
        COUNT(CASE WHEN shipping_cost_actual IS NULL AND total_shipping > 0 THEN 1 END) as without_cost,
        SUM(COALESCE(shipping_cost_actual, 0)) as total_cost
      FROM orders
      WHERE placed_at >= $1::timestamp
        AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
    `, [thirtyDaysAgo.toISOString()]);

    const recent = recentStats[0];
    const recentTotal = parseInt(recent.total || '0');
    const recentWithCost = parseInt(recent.with_cost || '0');
    const recentWithoutCost = parseInt(recent.without_cost || '0');
    const recentTotalCost = parseFloat(recent.total_cost || '0');

    console.log(`Recent orders (30 days): ${recentTotal}`);
    console.log(`  With Shippo cost: ${recentWithCost}`);
    console.log(`  Without Shippo cost: ${recentWithoutCost}`);
    console.log(`  Total Shippo costs: $${recentTotalCost.toFixed(2)}`);

    // 4. Check sample orders that need syncing
    console.log('\n🔍 Step 4: Sample Orders Needing Sync');
    console.log('-'.repeat(60));
    
    const sampleOrders = await query<{
      id: number;
      external_order_id: string;
      order_number: string | null;
      total_shipping: number | null;
      placed_at: Date;
      store_id: number;
    }>(`
      SELECT id, external_order_id, order_number, total_shipping, placed_at, store_id
      FROM orders
      WHERE shipping_cost_actual IS NULL
        AND total_shipping IS NOT NULL
        AND total_shipping > 0
        AND status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ORDER BY placed_at DESC
      LIMIT 10
    `);

    if (sampleOrders.length > 0) {
      console.log(`Showing ${sampleOrders.length} sample orders:\n`);
      sampleOrders.forEach((order, idx) => {
        const totalShipping = typeof order.total_shipping === 'string' 
          ? parseFloat(order.total_shipping) 
          : (order.total_shipping || 0);
        console.log(`${idx + 1}. Order ID: ${order.id}`);
        console.log(`   External ID: ${order.external_order_id}`);
        console.log(`   Order Number: ${order.order_number || 'N/A'}`);
        console.log(`   Customer Paid: $${totalShipping.toFixed(2)}`);
        console.log(`   Placed: ${order.placed_at instanceof Date ? order.placed_at.toISOString().split('T')[0] : String(order.placed_at).split('T')[0]}`);
        console.log(`   Store ID: ${order.store_id}`);
        console.log('');
      });
    } else {
      console.log('✅ No orders need syncing!');
    }

    // 5. Check Shippo credentials
    console.log('\n🔑 Step 5: Shippo Credentials Check');
    console.log('-'.repeat(60));
    
    const credentials = await query<{
      id: number;
      provider_type: string;
      is_active: boolean;
    }>(`
      SELECT id, provider_type, is_active
      FROM credentials
      WHERE provider_type = 'shippo'
    `);

    console.log(`Shippo credentials in DB: ${credentials.length}`);
    const activeCreds = credentials.filter(c => c.is_active);
    console.log(`Active credentials: ${activeCreds.length}`);

    if (config.shippoApiKey) {
      console.log('✅ Global SHIPPO_API_KEY found in config');
    } else {
      console.log('⚠️  No global SHIPPO_API_KEY in config');
    }

    if (credentials.length === 0 && !config.shippoApiKey) {
      console.log('❌ No Shippo credentials found!');
      console.log('   You need to either:');
      console.log('   1. Set SHIPPO_API_KEY in .env, OR');
      console.log('   2. Add Shippo credentials via the dashboard');
    }

    // 6. Check store associations
    console.log('\n🏪 Step 6: Store Associations');
    console.log('-'.repeat(60));
    
    const associations = await query<{
      store_id: number;
      credential_id: number;
      store_code: string;
    }>(`
      SELECT ssa.store_id, ssa.credential_id, s.code as store_code
      FROM shippo_store_associations ssa
      JOIN stores s ON s.id = ssa.store_id
    `);

    console.log(`Store associations: ${associations.length}`);
    if (associations.length > 0) {
      associations.forEach(assoc => {
        console.log(`  Store ${assoc.store_code} (ID: ${assoc.store_id}) -> Credential ${assoc.credential_id}`);
      });
    } else {
      console.log('  No store associations found (will use global config if available)');
    }

    // 7. Test metrics query (what email uses)
    console.log('\n📧 Step 7: Email Metrics Check');
    console.log('-'.repeat(60));
    
    const lastWeek = subDays(new Date(), 7);
    const today = new Date();
    
    const metrics = await getSalesMetrics({
      from: lastWeek,
      to: today,
    });

    console.log(`Last 7 days metrics:`);
    console.log(`  Shipping Cost (outbound): $${metrics.shippingCost.toFixed(2)}`);
    console.log(`  Return Cost: $${metrics.returnCost.toFixed(2)}`);
    console.log(`  Total Shipping Costs: $${metrics.totalShippingCosts.toFixed(2)}`);
    console.log(`  Shipping Revenue: $${metrics.shippingRevenue.toFixed(2)}`);
    console.log(`  Shipping Profit: $${metrics.shippingProfit.toFixed(2)}`);

    if (metrics.shippingCost === 0 && metrics.totalShippingCosts === 0) {
      console.log('\n⚠️  WARNING: Shipping costs are $0 in metrics!');
      console.log('   This is what the email will show.');
      if (syncNeeded > 0) {
        console.log(`   ${syncNeeded} orders need syncing.`);
      }
    }

    // 8. Test sync if requested
    if (TEST_SYNC && sampleOrders.length > 0) {
      console.log('\n🧪 Step 8: Testing Sync (First 5 Orders)');
      console.log('-'.repeat(60));
      
      const testOrderIds = sampleOrders.slice(0, 5).map(o => o.id);
      console.log(`Testing sync for orders: ${testOrderIds.join(', ')}\n`);

      const result = await syncShippoCostsForOrders(testOrderIds);
      
      console.log(`Sync Results:`);
      console.log(`  Updated: ${result.updated}`);
      console.log(`  Errors: ${result.errors}`);

      // Verify the results
      const verifyOrders = await query<{
        id: number;
        shipping_cost_actual: number | null;
        return_cost: number | null;
      }>(`
        SELECT id, shipping_cost_actual, return_cost
        FROM orders
        WHERE id = ANY($1::bigint[])
      `, [testOrderIds]);

      console.log('\nVerification:');
      verifyOrders.forEach(order => {
        const cost = typeof order.shipping_cost_actual === 'string' 
          ? parseFloat(order.shipping_cost_actual) 
          : (order.shipping_cost_actual || 0);
        const returnCost = typeof order.return_cost === 'string'
          ? parseFloat(order.return_cost)
          : (order.return_cost || 0);
        if (order.shipping_cost_actual !== null) {
          console.log(`  ✅ Order ${order.id}: $${cost.toFixed(2)}${returnCost > 0 ? ` (return: $${returnCost.toFixed(2)})` : ''}`);
        } else {
          console.log(`  ❌ Order ${order.id}: Still NULL (not found in Shippo)`);
        }
      });
    }

    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('📋 SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total orders: ${totalOrders}`);
    console.log(`Orders with Shippo cost: ${withCost} (${totalOrders > 0 ? ((withCost / totalOrders) * 100).toFixed(1) : '0'}%)`);
    console.log(`Orders needing sync: ${syncNeeded}`);
    console.log(`Current total shipping costs: $${totalCost.toFixed(2)}`);
    console.log(`Last 7 days shipping costs: $${metrics.shippingCost.toFixed(2)}`);
    
    if (syncNeeded > 0) {
      console.log('\n⚠️  ACTION REQUIRED:');
      console.log(`   Run: npm run sync:shippo -- --recent (for last 30 days)`);
      console.log(`   Or: npm run sync:shippo -- --all (for all orders)`);
    } else {
      console.log('\n✅ All orders that should have shipping costs are synced!');
    }

  } catch (error) {
    console.error('\n❌ Error during diagnosis:', error);
    if (error instanceof Error) {
      console.error('   Message:', error.message);
      console.error('   Stack:', error.stack);
    }
    process.exit(1);
  }
}

diagnoseShippoCosts()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  });

