/**
 * Compare Email Metrics vs UI Metrics
 * 
 * This script verifies that the email report queries match the UI queries
 * to ensure data accuracy and consistency.
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { loadConfig } from '../config.js';
import { initDatabase, query } from '../db.js';
import { priorWeek } from '../utils/dates.js';
import { getSalesMetrics } from '../reports/summaryQueries.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ action: 'compareEmailUIMetrics' });

async function getEmailMetrics(dateRange: { from: Date; to: Date }): Promise<any> {
  const metrics = await getSalesMetrics(dateRange);
  return {
    revenue: metrics.revenue,
    totalRevenue: metrics.totalRevenue,
    customOrdersRevenue: metrics.customOrdersRevenue,
    orderCount: metrics.orderCount,
    customOrderCount: metrics.customOrderCount,
    unitsSold: metrics.unitsSold,
    grossProfit: metrics.grossProfit,
    marginDollars: metrics.marginDollars,
  };
}

async function getUIMetrics(dateRange: { from: Date; to: Date }): Promise<any> {
  // Simulate UI query - using the same logic as metrics-calculations.ts
  const from = dateRange.from;
  const to = dateRange.to;
  
  // Regular orders revenue (matches UI calculateRevenue)
  const regularResult = await query<{ revenue: string }>(
    `SELECT
      COALESCE(SUM(oi.line_total), 0) as revenue
    FROM orders o
    INNER JOIN order_items oi ON oi.order_id = o.id
    INNER JOIN stores s ON s.id = o.store_id
    WHERE o.placed_at >= $1 AND o.placed_at <= $2
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
    [from, to]
  );

  // Custom orders revenue (matches UI)
  let customRevenue = 0;
  try {
    const customResult = await query<{ revenue: string }>(
      `SELECT COALESCE(SUM(total_customer_paid), 0) as revenue
       FROM custom_orders
       WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'`,
      [from, to]
    );
    customRevenue = parseFloat(customResult[0]?.revenue || '0');
  } catch (error) {
    // Custom orders table might not exist
  }

  const regularRevenue = parseFloat(regularResult[0]?.revenue || '0');
  const totalRevenue = regularRevenue + customRevenue;

  // Order count (matches UI)
  const orderCountResult = await query<{ count: string }>(
    `SELECT COUNT(DISTINCT o.id) as count
     FROM orders o
     INNER JOIN order_items oi ON oi.order_id = o.id
     INNER JOIN stores s ON s.id = o.store_id
     WHERE o.placed_at >= $1 AND o.placed_at <= $2
       AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
    [from, to]
  );

  // Custom order count
  let customOrderCount = 0;
  try {
    const customCountResult = await query<{ count: string }>(
      `SELECT COUNT(*) as count
       FROM custom_orders
       WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'`,
      [from, to]
    );
    customOrderCount = parseInt(customCountResult[0]?.count || '0', 10);
  } catch (error) {
    // Custom orders table might not exist
  }

  // Units sold
  const unitsResult = await query<{ units: string }>(
    `SELECT COALESCE(SUM(oi.quantity), 0) as units
     FROM orders o
     INNER JOIN order_items oi ON oi.order_id = o.id
     INNER JOIN stores s ON s.id = o.store_id
     WHERE o.placed_at >= $1 AND o.placed_at <= $2
       AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
    [from, to]
  );

  return {
    revenue: regularRevenue,
    totalRevenue: totalRevenue,
    customOrdersRevenue: customRevenue,
    orderCount: parseInt(orderCountResult[0]?.count || '0', 10),
    customOrderCount: customOrderCount,
    unitsSold: parseFloat(unitsResult[0]?.units || '0'),
  };
}

async function compareMetrics(): Promise<void> {
  console.log('🔍 Comparing Email Metrics vs UI Metrics\n');
  console.log('='.repeat(60));
  
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    const dateRange = priorWeek();
    console.log('\n📅 Date Range:');
    console.log(`  From: ${dateRange.from.toISOString()}`);
    console.log(`  To: ${dateRange.to.toISOString()}`);
    
    console.log('\n📊 Fetching Email Metrics...');
    const emailMetrics = await getEmailMetrics(dateRange);
    
    console.log('📊 Fetching UI Metrics...');
    const uiMetrics = await getUIMetrics(dateRange);
    
    console.log('\n' + '='.repeat(60));
    console.log('\n📈 Comparison Results:\n');
    
    const comparisons = [
      { label: 'Revenue (Regular Orders)', email: emailMetrics.revenue, ui: uiMetrics.revenue },
      { label: 'Custom Orders Revenue', email: emailMetrics.customOrdersRevenue, ui: uiMetrics.customOrdersRevenue },
      { label: 'Total Revenue', email: emailMetrics.totalRevenue, ui: uiMetrics.totalRevenue },
      { label: 'Order Count', email: emailMetrics.orderCount, ui: uiMetrics.orderCount },
      { label: 'Custom Order Count', email: emailMetrics.customOrderCount, ui: uiMetrics.customOrderCount },
      { label: 'Units Sold', email: emailMetrics.unitsSold, ui: uiMetrics.unitsSold },
    ];
    
    let allMatch = true;
    for (const comp of comparisons) {
      const emailVal = typeof comp.email === 'number' ? comp.email : parseFloat(String(comp.email));
      const uiVal = typeof comp.ui === 'number' ? comp.ui : parseFloat(String(comp.ui));
      const diff = Math.abs(emailVal - uiVal);
      const match = diff < 0.01; // Allow small floating point differences
      
      if (!match) allMatch = false;
      
      const icon = match ? '✅' : '❌';
      const diffStr = match ? '' : ` (Diff: ${diff.toFixed(2)})`;
      console.log(`${icon} ${comp.label}:`);
      console.log(`   Email: ${emailVal.toFixed(2)}`);
      console.log(`   UI:    ${uiVal.toFixed(2)}${diffStr}`);
      console.log('');
    }
    
    if (allMatch) {
      console.log('✅ All metrics match! Email and UI are using the same calculations.');
    } else {
      console.log('❌ WARNING: Some metrics do not match!');
      console.log('   This could indicate:');
      console.log('   1. Different query logic between email and UI');
      console.log('   2. Timezone handling differences');
      console.log('   3. Status filter differences');
      console.log('   4. Date range calculation differences');
    }
    
  } catch (error) {
    console.error('Error comparing metrics:', error);
    log.error('Failed to compare metrics', error as Error);
  }
}

compareMetrics().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});








