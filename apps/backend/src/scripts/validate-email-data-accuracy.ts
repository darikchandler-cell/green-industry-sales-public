/**
 * Validate Email Data Accuracy
 * 
 * Compares email report data with direct database queries to ensure accuracy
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
import { 
  yesterday, 
  priorWeek, 
  priorMonth, 
  priorYear
} from '../utils/dates.js';
import { 
  getSalesMetrics, 
  getTopSKUs, 
  getTopStores,
  getPeriodReport
} from '../reports/summaryQueries.js';

const log = logger.child({ operation: 'validate_email_data_accuracy' });

interface ValidationResult {
  metric: string;
  emailValue: number;
  directQueryValue: number;
  match: boolean;
  difference?: number;
  differencePercent?: number;
}

async function validateEmailDataAccuracy() {
  log.info('Starting email data accuracy validation...');

  console.log('\n' + '='.repeat(80));
  console.log('🔍 EMAIL DATA ACCURACY VALIDATION');
  console.log('='.repeat(80) + '\n');

  const config = loadConfig();
  initDatabase(config.databaseUrl);

  const results: ValidationResult[] = [];
  let allAccurate = true;

  // Test Daily Report
  console.log('📅 VALIDATING DAILY REPORT');
  console.log('-'.repeat(80));
  const dailyRange = yesterday();
  console.log(`Date Range: ${dailyRange.from.toISOString()} to ${dailyRange.to.toISOString()}\n`);

  const dailyReport = await getPeriodReport('Daily', dailyRange, undefined, false);
  const dailyDirect = await getSalesMetrics(dailyRange);
  const dailyTopSKUs = await getTopSKUs(dailyRange, 10);

  // Validate Revenue
  const revenueMatch = Math.abs(dailyReport.metrics.totalRevenue - dailyDirect.totalRevenue) < 0.01;
  results.push({
    metric: 'Daily Revenue',
    emailValue: dailyReport.metrics.totalRevenue,
    directQueryValue: dailyDirect.totalRevenue,
    match: revenueMatch,
    difference: Math.abs(dailyReport.metrics.totalRevenue - dailyDirect.totalRevenue),
    differencePercent: dailyDirect.totalRevenue > 0 
      ? (Math.abs(dailyReport.metrics.totalRevenue - dailyDirect.totalRevenue) / dailyDirect.totalRevenue) * 100 
      : 0,
  });

  // Validate Orders
  const ordersMatch = dailyReport.metrics.orderCount === dailyDirect.orderCount;
  results.push({
    metric: 'Daily Orders',
    emailValue: dailyReport.metrics.orderCount,
    directQueryValue: dailyDirect.orderCount,
    match: ordersMatch,
    difference: Math.abs(dailyReport.metrics.orderCount - dailyDirect.orderCount),
  });

  // Validate Units
  const unitsMatch = dailyReport.metrics.unitsSold === dailyDirect.unitsSold;
  results.push({
    metric: 'Daily Units Sold',
    emailValue: dailyReport.metrics.unitsSold,
    directQueryValue: dailyDirect.unitsSold,
    match: unitsMatch,
    difference: Math.abs(dailyReport.metrics.unitsSold - dailyDirect.unitsSold),
  });

  // Validate Margin
  const marginMatch = Math.abs(dailyReport.metrics.marginDollars - dailyDirect.marginDollars) < 0.01;
  results.push({
    metric: 'Daily Margin',
    emailValue: dailyReport.metrics.marginDollars,
    directQueryValue: dailyDirect.marginDollars,
    match: marginMatch,
    difference: Math.abs(dailyReport.metrics.marginDollars - dailyDirect.marginDollars),
    differencePercent: dailyDirect.marginDollars !== 0 
      ? (Math.abs(dailyReport.metrics.marginDollars - dailyDirect.marginDollars) / Math.abs(dailyDirect.marginDollars)) * 100 
      : 0,
  });

  // Validate Top SKUs count and ordering
  console.log(`Top SKUs Count: ${dailyTopSKUs.length}`);
  console.log(`Top SKUs in Report: ${dailyReport.topSkus.length}`);
  
  let skuOrderingCorrect = true;
  for (let i = 0; i < dailyReport.topSkus.length - 1; i++) {
    if (dailyReport.topSkus[i].unitsSold < dailyReport.topSkus[i + 1].unitsSold) {
      skuOrderingCorrect = false;
      console.log(`❌ SKU ordering incorrect: ${dailyReport.topSkus[i].normalizedSku} (${dailyReport.topSkus[i].unitsSold}) < ${dailyReport.topSkus[i + 1].normalizedSku} (${dailyReport.topSkus[i + 1].unitsSold})`);
    }
  }

  // Compare Top SKU data
  if (dailyTopSKUs.length > 0 && dailyReport.topSkus.length > 0) {
    const topSkuMatch = dailyTopSKUs[0].normalizedSku === dailyReport.topSkus[0].normalizedSku &&
                       dailyTopSKUs[0].unitsSold === dailyReport.topSkus[0].unitsSold;
    results.push({
      metric: 'Top SKU (by units)',
      emailValue: dailyReport.topSkus[0]?.unitsSold || 0,
      directQueryValue: dailyTopSKUs[0]?.unitsSold || 0,
      match: topSkuMatch,
    });
  }

  // Test Monthly Report
  console.log('\n\n📅 VALIDATING MONTHLY REPORT');
  console.log('-'.repeat(80));
  const monthlyRange = priorMonth();
  console.log(`Date Range: ${monthlyRange.from.toISOString()} to ${monthlyRange.to.toISOString()}\n`);

  const monthlyReport = await getPeriodReport('Monthly', monthlyRange, undefined, true);
  const monthlyDirect = await getSalesMetrics(monthlyRange);

  const monthlyRevenueMatch = Math.abs(monthlyReport.metrics.totalRevenue - monthlyDirect.totalRevenue) < 0.01;
  results.push({
    metric: 'Monthly Revenue',
    emailValue: monthlyReport.metrics.totalRevenue,
    directQueryValue: monthlyDirect.totalRevenue,
    match: monthlyRevenueMatch,
    difference: Math.abs(monthlyReport.metrics.totalRevenue - monthlyDirect.totalRevenue),
  });

  const monthlyOrdersMatch = monthlyReport.metrics.orderCount === monthlyDirect.orderCount;
  results.push({
    metric: 'Monthly Orders',
    emailValue: monthlyReport.metrics.orderCount,
    directQueryValue: monthlyDirect.orderCount,
    match: monthlyOrdersMatch,
    difference: Math.abs(monthlyReport.metrics.orderCount - monthlyDirect.orderCount),
  });

  // Direct database query to verify calculations
  console.log('\n\n🔍 DIRECT DATABASE VERIFICATION');
  console.log('-'.repeat(80));
  
  const directRevenueQuery = await query<{ revenue: string; orders: string; units: string }>(
    `SELECT
      COALESCE(SUM(oi.line_total), 0) as revenue,
      COUNT(DISTINCT o.id) as orders,
      COALESCE(SUM(oi.quantity), 0) as units
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.placed_at >= $1::timestamp
      AND o.placed_at <= $2::timestamp
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
    [monthlyRange.from.toISOString(), monthlyRange.to.toISOString()]
  );

  const directRevenue = parseFloat(directRevenueQuery[0]?.revenue || '0');
  const directOrders = parseInt(directRevenueQuery[0]?.orders || '0');
  const directUnits = parseInt(directRevenueQuery[0]?.units || '0');

  console.log(`Direct Query Results for Monthly:`);
  console.log(`  Revenue: $${directRevenue.toFixed(2)}`);
  console.log(`  Orders: ${directOrders}`);
  console.log(`  Units: ${directUnits}`);

  console.log(`\nEmail Report Results for Monthly:`);
  console.log(`  Revenue: $${monthlyReport.metrics.totalRevenue.toFixed(2)}`);
  console.log(`  Orders: ${monthlyReport.metrics.orderCount}`);
  console.log(`  Units: ${monthlyReport.metrics.unitsSold}`);

  const revenueMatchesDirect = Math.abs(monthlyReport.metrics.totalRevenue - directRevenue) < 0.01;
  const ordersMatchesDirect = monthlyReport.metrics.orderCount === directOrders;
  const unitsMatchesDirect = monthlyReport.metrics.unitsSold === directUnits;

  console.log(`\n✅ Revenue matches direct query: ${revenueMatchesDirect ? 'YES' : 'NO'}`);
  if (!revenueMatchesDirect) {
    console.log(`   Difference: $${Math.abs(monthlyReport.metrics.totalRevenue - directRevenue).toFixed(2)}`);
    allAccurate = false;
  }

  console.log(`✅ Orders match direct query: ${ordersMatchesDirect ? 'YES' : 'NO'}`);
  if (!ordersMatchesDirect) {
    console.log(`   Difference: ${Math.abs(monthlyReport.metrics.orderCount - directOrders)}`);
    allAccurate = false;
  }

  console.log(`✅ Units match direct query: ${unitsMatchesDirect ? 'YES' : 'NO'}`);
  if (!unitsMatchesDirect) {
    console.log(`   Difference: ${Math.abs(monthlyReport.metrics.unitsSold - directUnits)}`);
    allAccurate = false;
  }

  // Summary
  console.log('\n\n' + '='.repeat(80));
  console.log('📊 VALIDATION SUMMARY');
  console.log('='.repeat(80) + '\n');

  const passed = results.filter(r => r.match).length;
  const failed = results.filter(r => !r.match).length;

  console.log(`Total Validations: ${results.length}`);
  console.log(`✅ Passed: ${passed}`);
  console.log(`❌ Failed: ${failed}\n`);

  if (failed > 0) {
    console.log('Failed Validations:');
    results.filter(r => !r.match).forEach(r => {
      console.log(`\n❌ ${r.metric}:`);
      console.log(`   Email Value: ${r.emailValue}`);
      console.log(`   Direct Query: ${r.directQueryValue}`);
      if (r.difference !== undefined) {
        console.log(`   Difference: ${r.difference}`);
      }
      if (r.differencePercent !== undefined) {
        console.log(`   Difference: ${r.differencePercent.toFixed(2)}%`);
      }
    });
    allAccurate = false;
  }

  console.log(`\n✅ SKU Ordering (by units_sold DESC): ${skuOrderingCorrect ? 'CORRECT' : 'INCORRECT'}`);
  if (!skuOrderingCorrect) {
    allAccurate = false;
  }

  if (allAccurate && skuOrderingCorrect) {
    console.log('\n✅ ALL DATA IS ACCURATE! Email reports match database queries.\n');
  } else {
    console.log('\n❌ DATA ACCURACY ISSUES FOUND. Please review the discrepancies above.\n');
  }

  log.info('Validation completed', { 
    total: results.length, 
    passed, 
    failed,
    allAccurate 
  });

  return { allAccurate, results };
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('validate-email-data-accuracy.ts')) {
  validateEmailDataAccuracy()
    .then(({ allAccurate }) => {
      process.exit(allAccurate ? 0 : 1);
    })
    .catch((error) => {
      console.error('\n❌ Validation failed:', error);
      log.error('Validation failed', error);
      process.exit(1);
    });
}

export { validateEmailDataAccuracy };

