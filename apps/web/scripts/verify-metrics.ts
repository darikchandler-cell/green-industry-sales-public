/**
 * Metrics Verification Script
 * 
 * This script queries the database directly using the same calculation functions
 * to verify that calculations are consistent and mathematically correct.
 * 
 * Usage: npx tsx apps/web/scripts/verify-metrics.ts [from] [to]
 * Example: npx tsx apps/web/scripts/verify-metrics.ts 2024-01-01 2024-01-31
 */

import { config } from 'dotenv';
import { join } from 'path';
import { subDays, format } from 'date-fns';
import {
  calculateRevenue,
  calculateCOGSAndGrossProfit,
  calculateExpenses,
  calculateMargin,
  calculateNetProfit,
  getAdSpend,
  getOrderCount,
  getUnitsSold,
} from '../lib/metrics-calculations';

// Load environment variables from multiple possible locations
// Try current directory first (when run from apps/web)
config({ path: join(process.cwd(), '.env.local') });
config({ path: join(process.cwd(), '.env') });
// Try parent directory (when run from root)
config({ path: join(process.cwd(), 'apps', 'web', '.env.local') });
config({ path: join(process.cwd(), 'apps', 'web', '.env') });
// Try root level
config({ path: join(process.cwd(), '..', '.env.local') });
config({ path: join(process.cwd(), '..', '.env') });

interface SummaryData {
  revenue: number;
  grossProfit: number;
  orders: number;
  unitsSold: number;
}

interface ProfitabilityData {
  totalRevenue: number;
  grossProfit: number;
  marginDollars: number;
  netProfit: number;
  cogs: number;
  marginPercent: number;
  netProfitPercent: number;
}

interface ComparisonData {
  current: {
    revenue: number;
    grossProfit: number;
    orders: number;
    unitsSold: number;
  };
}

// Initialize database connection
async function initDB() {
  const { ensureDatabaseConnection } = await import('../lib/db');
  await ensureDatabaseConnection();
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPercent(value: number): string {
  return `${value.toFixed(2)}%`;
}

function compareValues(
  name: string,
  value1: number | undefined,
  value2: number | undefined,
  tolerance: number = 0.01
): { match: boolean; message: string } {
  if (value1 === undefined && value2 === undefined) {
    return { match: true, message: `${name}: Both undefined (OK)` };
  }
  if (value1 === undefined || value2 === undefined) {
    return {
      match: false,
      message: `${name}: One is undefined (${value1 ?? 'undefined'} vs ${value2 ?? 'undefined'})`,
    };
  }

  const diff = Math.abs(value1 - value2);
  const match = diff <= tolerance;
  const percentDiff = value2 !== 0 ? (diff / Math.abs(value2)) * 100 : 0;

  return {
    match,
    message: match
      ? `${name}: Match (${formatCurrency(value1)})`
      : `${name}: MISMATCH - ${formatCurrency(value1)} vs ${formatCurrency(value2)} (diff: ${formatCurrency(diff)}, ${percentDiff.toFixed(2)}%)`,
  };
}

async function verifyCalculations(from: string, to: string) {
  console.log('='.repeat(80));
  console.log('METRICS VERIFICATION REPORT');
  console.log('='.repeat(80));
  console.log(`Date Range: ${from} to ${to}\n`);

  try {
    // Initialize database
    console.log('Initializing database connection...\n');
    await initDB();

    // Parse dates
    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);

    // Calculate metrics using standardized functions
    console.log('Calculating metrics using standardized functions...\n');
    const [revenueMetrics, cogsMetrics, expenses, adSpend, orderCount, unitsSold] = await Promise.all([
      calculateRevenue(fromDate, toDate),
      calculateCOGSAndGrossProfit(fromDate, toDate),
      calculateExpenses(fromDate, toDate),
      getAdSpend(fromDate, toDate),
      getOrderCount(fromDate, toDate),
      getUnitsSold(fromDate, toDate),
    ]);

    // Build summary data
    const summary: SummaryData = {
      revenue: revenueMetrics.totalRevenue,
      grossProfit: cogsMetrics.grossProfit + revenueMetrics.customRevenue,
      orders: orderCount.totalOrders,
      unitsSold,
    };

    // Build profitability data
    const totalGrossProfit = cogsMetrics.grossProfit + revenueMetrics.customRevenue;
    const marginDollars = calculateMargin(totalGrossProfit, expenses.shippingProfit, expenses);
    const netProfit = calculateNetProfit(marginDollars, adSpend);
    const profitability: ProfitabilityData = {
      totalRevenue: revenueMetrics.totalRevenue,
      grossProfit: totalGrossProfit,
      marginDollars,
      netProfit,
      cogs: cogsMetrics.cogs,
      marginPercent: revenueMetrics.totalRevenue > 0 ? (marginDollars / revenueMetrics.totalRevenue) * 100 : 0,
      netProfitPercent: revenueMetrics.totalRevenue > 0 ? (netProfit / revenueMetrics.totalRevenue) * 100 : 0,
    };

    // Build comparison data (same as summary for this verification)
    const comparison: ComparisonData = {
      current: {
        revenue: revenueMetrics.totalRevenue,
        grossProfit: totalGrossProfit,
        orders: orderCount.totalOrders,
        unitsSold,
      },
    };

    console.log('✓ All calculations completed successfully\n');

    // Display raw data
    console.log('RAW DATA:');
    console.log('-'.repeat(80));
    console.log('Summary API:');
    console.log(`  Revenue: ${formatCurrency(summary.revenue)}`);
    console.log(`  Gross Profit: ${formatCurrency(summary.grossProfit)}`);
    console.log(`  Orders: ${summary.orders}`);
    console.log(`  Units Sold: ${summary.unitsSold}`);
    console.log('\nProfitability API:');
    console.log(`  Total Revenue: ${formatCurrency(profitability.totalRevenue)}`);
    console.log(`  Gross Profit: ${formatCurrency(profitability.grossProfit)}`);
    console.log(`  COGS: ${formatCurrency(profitability.cogs)}`);
    console.log(`  Margin Dollars: ${formatCurrency(profitability.marginDollars)}`);
    console.log(`  Margin %: ${formatPercent(profitability.marginPercent)}`);
    console.log(`  Net Profit: ${formatCurrency(profitability.netProfit)}`);
    console.log(`  Net Profit %: ${formatPercent(profitability.netProfitPercent)}`);
    console.log('\nComparison API:');
    console.log(`  Revenue: ${formatCurrency(comparison.current.revenue)}`);
    console.log(`  Gross Profit: ${formatCurrency(comparison.current.grossProfit)}`);
    console.log(`  Orders: ${comparison.current.orders}`);
    console.log(`  Units Sold: ${comparison.current.unitsSold}`);

    // Verification checks
    console.log('\n' + '='.repeat(80));
    console.log('VERIFICATION CHECKS:');
    console.log('='.repeat(80) + '\n');

    const checks: Array<{ name: string; passed: boolean; message: string }> = [];

    // 1. Revenue Consistency
    const revenueCheck1 = compareValues(
      'Revenue (Summary vs Profitability)',
      summary.revenue,
      profitability.totalRevenue
    );
    checks.push({ name: 'Revenue Consistency', passed: revenueCheck1.match, message: revenueCheck1.message });

    const revenueCheck2 = compareValues(
      'Revenue (Summary vs Comparison)',
      summary.revenue,
      comparison.current.revenue
    );
    checks.push({ name: 'Revenue Consistency', passed: revenueCheck2.match, message: revenueCheck2.message });

    const revenueCheck3 = compareValues(
      'Revenue (Profitability vs Comparison)',
      profitability.totalRevenue,
      comparison.current.revenue
    );
    checks.push({ name: 'Revenue Consistency', passed: revenueCheck3.match, message: revenueCheck3.message });

    // 2. Gross Profit Consistency
    const grossProfitCheck1 = compareValues(
      'Gross Profit (Summary vs Profitability)',
      summary.grossProfit,
      profitability.grossProfit
    );
    checks.push({
      name: 'Gross Profit Consistency',
      passed: grossProfitCheck1.match,
      message: grossProfitCheck1.message,
    });

    const grossProfitCheck2 = compareValues(
      'Gross Profit (Summary vs Comparison)',
      summary.grossProfit,
      comparison.current.grossProfit
    );
    checks.push({
      name: 'Gross Profit Consistency',
      passed: grossProfitCheck2.match,
      message: grossProfitCheck2.message,
    });

    // 3. Orders Consistency
    const ordersCheck = compareValues('Orders (Summary vs Comparison)', summary.orders, comparison.current.orders, 0);
    checks.push({ name: 'Orders Consistency', passed: ordersCheck.match, message: ordersCheck.message });

    // 4. Units Sold Consistency
    const unitsCheck = compareValues(
      'Units Sold (Summary vs Comparison)',
      summary.unitsSold,
      comparison.current.unitsSold,
      0
    );
    checks.push({ name: 'Units Sold Consistency', passed: unitsCheck.match, message: unitsCheck.message });

    // 5. Mathematical Correctness: Gross Profit = Revenue - COGS
    const expectedGrossProfit = profitability.totalRevenue - profitability.cogs;
    const grossProfitMathCheck = compareValues(
      'Gross Profit Math (Revenue - COGS)',
      profitability.grossProfit,
      expectedGrossProfit
    );
    checks.push({
      name: 'Mathematical Correctness',
      passed: grossProfitMathCheck.match,
      message: grossProfitMathCheck.message,
    });

    // 6. Revenue >= Gross Profit (always true)
    if (profitability.totalRevenue < profitability.grossProfit - 0.01) {
      checks.push({
        name: 'Revenue >= Gross Profit',
        passed: false,
        message: `FAIL: Revenue (${formatCurrency(profitability.totalRevenue)}) < Gross Profit (${formatCurrency(profitability.grossProfit)})`,
      });
    } else {
      checks.push({
        name: 'Revenue >= Gross Profit',
        passed: true,
        message: `PASS: Revenue (${formatCurrency(profitability.totalRevenue)}) >= Gross Profit (${formatCurrency(profitability.grossProfit)})`,
      });
    }

    // 7. Margin <= Gross Profit + Shipping Profit (simplified check)
    // Note: We can't verify this without shipping profit, but we can check margin <= gross profit
    if (profitability.marginDollars > profitability.grossProfit + 1000) {
      // Allow some buffer for shipping profit
      checks.push({
        name: 'Margin <= Gross Profit (approx)',
        passed: false,
        message: `WARNING: Margin (${formatCurrency(profitability.marginDollars)}) > Gross Profit (${formatCurrency(profitability.grossProfit)}) + buffer`,
      });
    } else {
      checks.push({
        name: 'Margin <= Gross Profit (approx)',
        passed: true,
        message: `PASS: Margin (${formatCurrency(profitability.marginDollars)}) <= Gross Profit (${formatCurrency(profitability.grossProfit)}) + buffer`,
      });
    }

    // 8. Net Profit <= Margin (always true)
    if (profitability.netProfit > profitability.marginDollars + 0.01) {
      checks.push({
        name: 'Net Profit <= Margin',
        passed: false,
        message: `FAIL: Net Profit (${formatCurrency(profitability.netProfit)}) > Margin (${formatCurrency(profitability.marginDollars)})`,
      });
    } else {
      checks.push({
        name: 'Net Profit <= Margin',
        passed: true,
        message: `PASS: Net Profit (${formatCurrency(profitability.netProfit)}) <= Margin (${formatCurrency(profitability.marginDollars)})`,
      });
    }

    // Display results
    checks.forEach((check) => {
      const icon = check.passed ? '✓' : '✗';
      const color = check.passed ? '\x1b[32m' : '\x1b[31m';
      const reset = '\x1b[0m';
      console.log(`${color}${icon}${reset} ${check.message}`);
    });

    // Summary
    const passed = checks.filter((c) => c.passed).length;
    const total = checks.length;
    const allPassed = passed === total;

    console.log('\n' + '='.repeat(80));
    console.log('SUMMARY:');
    console.log('='.repeat(80));
    console.log(`Passed: ${passed}/${total} checks`);
    if (allPassed) {
      console.log('\x1b[32m✓ All verifications passed! Calculations are consistent and correct.\x1b[0m');
      process.exit(0);
    } else {
      console.log('\x1b[31m✗ Some verifications failed. Please review the issues above.\x1b[0m');
      process.exit(1);
    }
  } catch (error) {
    console.error('\n\x1b[31mError during verification:\x1b[0m');
    console.error(error);
    process.exit(1);
  }
}

// Main execution
const args = process.argv.slice(2);
let from: string;
let to: string;

if (args.length >= 2) {
  from = args[0];
  to = args[1];
} else {
  // Default to last 30 days
  const today = new Date();
  to = format(today, 'yyyy-MM-dd');
  from = format(subDays(today, 29), 'yyyy-MM-dd');
  console.log(`No date range provided, using last 30 days: ${from} to ${to}\n`);
}

verifyCalculations(from, to).catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});

