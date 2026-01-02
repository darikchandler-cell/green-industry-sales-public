/**
 * Validation Script: UI-Email Data Consistency
 * 
 * Compares data from UI API routes with email report functions
 * to ensure they show identical metrics.
 * 
 * Usage: npx tsx src/scripts/validate-ui-email-consistency.ts [date]
 * Example: npx tsx src/scripts/validate-ui-email-consistency.ts 2026-01-01
 */

import 'dotenv/config';
import { initDatabase, query } from '../db';
import { getSalesMetrics, getTopSKUs, getTopStores } from '../reports/summaryQueries';
import { yesterday, startOfDay, endOfDay } from '../utils/dates';
import { logger } from '../utils/logger';

interface ValidationResult {
  metric: string;
  emailValue: number | string;
  uiValue: number | string;
  match: boolean;
  difference?: number | string;
}

interface TopSKUComparison {
  sku: string;
  emailRank: number;
  uiRank: number;
  emailUnits: number;
  uiUnits: number;
  emailRevenue: number;
  uiRevenue: number;
  match: boolean;
}

interface TopStoreComparison {
  storeCode: string;
  emailRank: number;
  uiRank: number;
  emailRevenue: number;
  uiRevenue: number;
  emailUnits: number;
  uiUnits: number;
  match: boolean;
}

/**
 * Simulate UI API route: Top SKUs
 */
async function getUITopSKUs(from: Date, to: Date, limit: number = 10) {
  const result = await query<{
    sku: string;
    units_sold: string;
    revenue: string;
    orders: string;
  }>(
    `SELECT
      oi.normalized_sku as sku,
      SUM(oi.quantity) as units_sold,
      SUM(oi.line_total) as revenue,
      COUNT(DISTINCT o.id) as orders
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      AND oi.normalized_sku IS NOT NULL
      AND oi.normalized_sku != ''
      AND o.placed_at >= $1
      AND o.placed_at <= $2
    GROUP BY oi.normalized_sku
    ORDER BY units_sold DESC
    LIMIT $3`,
    [from, to, limit]
  );

  return result.map(row => ({
    sku: row.sku,
    unitsSold: parseInt(row.units_sold || '0'),
    revenue: parseFloat(row.revenue || '0'),
    orders: parseInt(row.orders || '0'),
  }));
}

/**
 * Simulate UI API route: Top Stores
 */
async function getUITopStores(from: Date, to: Date, limit: number = 10) {
  const result = await query<{
    storeCode: string;
    storeName: string;
    revenue: string;
    units: string;
  }>(
    `SELECT
      s.code as "storeCode",
      s.name as "storeName",
      SUM(oi.line_total) as revenue,
      SUM(oi.quantity) as units
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    JOIN order_items oi ON oi.order_id = o.id
    WHERE s.is_active = TRUE
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      AND o.placed_at >= $1
      AND o.placed_at <= $2
    GROUP BY s.id, s.code, s.name, s.platform
    HAVING SUM(oi.line_total) > 0
    ORDER BY revenue DESC
    LIMIT $3`,
    [from, to, limit]
  );

  return result.map(row => ({
    storeCode: row.storeCode,
    storeName: row.storeName,
    revenue: parseFloat(row.revenue || '0'),
    unitsSold: parseInt(row.units || '0'),
  }));
}

/**
 * Simulate UI API route: Summary Metrics
 */
async function getUISummaryMetrics(from: Date, to: Date) {
  // Revenue
  const revenueResult = await query<{ revenue: string }>(
    `SELECT
      COALESCE(SUM(oi.line_total), 0) as revenue
    FROM orders o
    INNER JOIN order_items oi ON oi.order_id = o.id
    WHERE o.placed_at >= $1 AND o.placed_at <= $2
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
    [from, to]
  );

  // Orders
  const ordersResult = await query<{ orders: string }>(
    `SELECT COUNT(DISTINCT o.id) as orders
     FROM orders o
     INNER JOIN order_items oi ON oi.order_id = o.id
     WHERE o.placed_at >= $1 AND o.placed_at <= $2
       AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
    [from, to]
  );

  // Units
  const unitsResult = await query<{ units: string }>(
    `SELECT COALESCE(SUM(oi.quantity), 0) as units
     FROM orders o
     INNER JOIN order_items oi ON oi.order_id = o.id
     WHERE o.placed_at >= $1 AND o.placed_at <= $2
       AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
    [from, to]
  );

  return {
    revenue: parseFloat(revenueResult[0]?.revenue || '0'),
    orders: parseInt(ordersResult[0]?.orders || '0', 10),
    unitsSold: parseInt(unitsResult[0]?.units || '0', 10),
  };
}

async function validateDateRange(dateStr?: string) {
  let from: Date;
  let to: Date;

  if (dateStr) {
    const targetDate = new Date(dateStr);
    if (isNaN(targetDate.getTime())) {
      throw new Error(`Invalid date: ${dateStr}. Use YYYY-MM-DD format.`);
    }
    from = startOfDay(targetDate);
    to = endOfDay(targetDate);
  } else {
    const yesterdayDate = yesterday();
    from = startOfDay(yesterdayDate);
    to = endOfDay(yesterdayDate);
  }

  logger.info(`Validating UI-Email consistency for date range: ${from.toISOString()} to ${to.toISOString()}`);

  // Get email report data
  const emailMetrics = await getSalesMetrics({ from, to }, 'daily');
  const emailTopSKUs = await getTopSKUs({ from, to }, 10);
  const emailTopStores = await getTopStores({ from, to }, 10);

  // Get UI API data
  const uiMetrics = await getUISummaryMetrics(from, to);
  const uiTopSKUs = await getUITopSKUs(from, to, 10);
  const uiTopStores = await getUITopStores(from, to, 10);

  // Compare metrics
  const metricResults: ValidationResult[] = [
    {
      metric: 'Revenue',
      emailValue: emailMetrics.totalRevenue,
      uiValue: uiMetrics.revenue,
      match: Math.abs(emailMetrics.totalRevenue - uiMetrics.revenue) < 0.01,
      difference: emailMetrics.totalRevenue - uiMetrics.revenue,
    },
    {
      metric: 'Orders',
      emailValue: emailMetrics.orderCount,
      uiValue: uiMetrics.orders,
      match: emailMetrics.orderCount === uiMetrics.orders,
      difference: emailMetrics.orderCount - uiMetrics.orders,
    },
    {
      metric: 'Units Sold',
      emailValue: emailMetrics.unitsSold,
      uiValue: uiMetrics.unitsSold,
      match: emailMetrics.unitsSold === uiMetrics.unitsSold,
      difference: emailMetrics.unitsSold - uiMetrics.unitsSold,
    },
  ];

  // Compare Top SKUs
  const skuComparisons: TopSKUComparison[] = [];
  const emailSkuMap = new Map(emailTopSKUs.map((sku, idx) => [sku.normalizedSku, { ...sku, rank: idx + 1 }]));
  const uiSkuMap = new Map(uiTopSKUs.map((sku, idx) => [sku.sku, { ...sku, rank: idx + 1 }]));

  // Check all email SKUs
  for (const [sku, emailData] of emailSkuMap) {
    const uiData = uiSkuMap.get(sku);
    skuComparisons.push({
      sku,
      emailRank: emailData.rank,
      uiRank: uiData?.rank || -1,
      emailUnits: emailData.unitsSold,
      uiUnits: uiData?.unitsSold || 0,
      emailRevenue: emailData.revenue,
      uiRevenue: uiData?.revenue || 0,
      match: uiData !== undefined && 
             emailData.rank === uiData.rank &&
             emailData.unitsSold === uiData.unitsSold &&
             Math.abs(emailData.revenue - uiData.revenue) < 0.01,
    });
  }

  // Check for SKUs in UI but not in email
  for (const [sku, uiData] of uiSkuMap) {
    if (!emailSkuMap.has(sku)) {
      skuComparisons.push({
        sku,
        emailRank: -1,
        uiRank: uiData.rank,
        emailUnits: 0,
        uiUnits: uiData.unitsSold,
        emailRevenue: 0,
        uiRevenue: uiData.revenue,
        match: false,
      });
    }
  }

  // Compare Top Stores
  const storeComparisons: TopStoreComparison[] = [];
  const emailStoreMap = new Map(emailTopStores.map((store, idx) => [store.storeCode, { ...store, rank: idx + 1 }]));
  const uiStoreMap = new Map(uiTopStores.map((store, idx) => [store.storeCode, { ...store, rank: idx + 1 }]));

  // Check all email stores
  for (const [storeCode, emailData] of emailStoreMap) {
    const uiData = uiStoreMap.get(storeCode);
    storeComparisons.push({
      storeCode,
      emailRank: emailData.rank,
      uiRank: uiData?.rank || -1,
      emailRevenue: emailData.revenue,
      uiRevenue: uiData?.revenue || 0,
      emailUnits: emailData.unitsSold,
      uiUnits: uiData?.unitsSold || 0,
      match: uiData !== undefined &&
             emailData.rank === uiData.rank &&
             Math.abs(emailData.revenue - uiData.revenue) < 0.01 &&
             emailData.unitsSold === uiData.unitsSold,
    });
  }

  // Check for stores in UI but not in email
  for (const [storeCode, uiData] of uiStoreMap) {
    if (!emailStoreMap.has(storeCode)) {
      storeComparisons.push({
        storeCode,
        emailRank: -1,
        uiRank: uiData.rank,
        emailRevenue: 0,
        uiRevenue: uiData.revenue,
        emailUnits: 0,
        uiUnits: uiData.unitsSold,
        match: false,
      });
    }
  }

  // Print results
  console.log('\n' + '='.repeat(80));
  console.log('UI-EMAIL DATA CONSISTENCY VALIDATION');
  console.log('='.repeat(80));
  console.log(`Date Range: ${from.toISOString().split('T')[0]} to ${to.toISOString().split('T')[0]}`);
  console.log('\n--- METRICS COMPARISON ---');
  
  let allMetricsMatch = true;
  for (const result of metricResults) {
    const status = result.match ? '✓' : '✗';
    console.log(`${status} ${result.metric}:`);
    console.log(`  Email: ${result.emailValue}`);
    console.log(`  UI:    ${result.uiValue}`);
    if (!result.match) {
      console.log(`  Difference: ${result.difference}`);
      allMetricsMatch = false;
    }
  }

  console.log('\n--- TOP SKUs COMPARISON ---');
  const skuMismatches = skuComparisons.filter(c => !c.match);
  if (skuMismatches.length === 0) {
    console.log('✓ All Top SKUs match');
  } else {
    allMetricsMatch = false;
    console.log(`✗ Found ${skuMismatches.length} SKU mismatches:`);
    for (const comp of skuMismatches) {
      console.log(`  SKU: ${comp.sku}`);
      console.log(`    Email Rank: ${comp.emailRank}, UI Rank: ${comp.uiRank}`);
      console.log(`    Email Units: ${comp.emailUnits}, UI Units: ${comp.uiUnits}`);
      console.log(`    Email Revenue: $${comp.emailRevenue.toFixed(2)}, UI Revenue: $${comp.uiRevenue.toFixed(2)}`);
    }
  }

  console.log('\n--- TOP STORES COMPARISON ---');
  const storeMismatches = storeComparisons.filter(c => !c.match);
  if (storeMismatches.length === 0) {
    console.log('✓ All Top Stores match');
  } else {
    allMetricsMatch = false;
    console.log(`✗ Found ${storeMismatches.length} store mismatches:`);
    for (const comp of storeMismatches) {
      console.log(`  Store: ${comp.storeCode}`);
      console.log(`    Email Rank: ${comp.emailRank}, UI Rank: ${comp.uiRank}`);
      console.log(`    Email Revenue: $${comp.emailRevenue.toFixed(2)}, UI Revenue: $${comp.uiRevenue.toFixed(2)}`);
      console.log(`    Email Units: ${comp.emailUnits}, UI Units: ${comp.uiUnits}`);
    }
  }

  console.log('\n' + '='.repeat(80));
  if (allMetricsMatch && skuMismatches.length === 0 && storeMismatches.length === 0) {
    console.log('✓ VALIDATION PASSED: UI and Email reports show identical data');
    process.exit(0);
  } else {
    console.log('✗ VALIDATION FAILED: Discrepancies found between UI and Email reports');
    process.exit(1);
  }
}

// Run validation
async function main() {
  try {
    // Initialize database
    const databaseUrl = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('DATABASE_URL or NEON_DATABASE_URL environment variable is required');
    }
    initDatabase(databaseUrl);
    
    const dateArg = process.argv[2];
    await validateDateRange(dateArg);
  } catch (error) {
    logger.error('Validation failed:', error);
    console.error('Error:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main();

