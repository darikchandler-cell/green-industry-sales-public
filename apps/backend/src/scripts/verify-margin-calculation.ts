/**
 * Verify Margin Calculation Formula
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

import { initDatabase } from '../db.js';
import { loadConfig } from '../config.js';
import { priorMonth } from '../utils/dates.js';
import { getSalesMetrics } from '../reports/summaryQueries.js';

async function verifyMarginCalculation() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  const range = priorMonth();
  const metrics = await getSalesMetrics(range);

  console.log('\n📊 MARGIN CALCULATION VERIFICATION');
  console.log('='.repeat(60));
  console.log(`Revenue:           $${metrics.revenue.toFixed(2)}`);
  console.log(`Custom Orders:     $${metrics.customOrdersRevenue.toFixed(2)}`);
  console.log(`Total Revenue:     $${metrics.totalRevenue.toFixed(2)}`);
  console.log(`Gross Profit:      $${metrics.grossProfit.toFixed(2)}`);
  console.log(`Shipping Profit:   $${metrics.shippingProfit.toFixed(2)}`);
  console.log(`Platform Fees:     $${metrics.platformFees.toFixed(2)}`);
  console.log(`Payment Fees:      $${metrics.paymentProcessingFees.toFixed(2)}`);
  console.log(`Monthly Costs:     $${metrics.monthlyOperationalCosts.toFixed(2)}`);
  console.log(`Infrastructure:    $${metrics.infrastructureCosts.toFixed(2)}`);
  console.log(`Return Costs:      $${metrics.returnCost.toFixed(2)}`);
  console.log(`Ad Spend:          $${metrics.adSpend.toFixed(2)}`);
  console.log('-'.repeat(60));
  console.log(`Margin (actual):   $${metrics.marginDollars.toFixed(2)}`);
  console.log(`Margin %:          ${metrics.marginPercent.toFixed(1)}%`);
  console.log(`Net Profit:        $${metrics.netProfit.toFixed(2)}`);
  console.log(`Net Profit %:       ${metrics.netProfitPercent.toFixed(1)}%`);
  console.log('');
  console.log('Formula Verification:');
  console.log(`  Gross Profit:        $${metrics.grossProfit.toFixed(2)}`);
  console.log(`  + Shipping Profit:   $${metrics.shippingProfit.toFixed(2)}`);
  console.log(`  - Return Cost:       -$${metrics.returnCost.toFixed(2)}`);
  console.log(`  - Platform Fees:     -$${metrics.platformFees.toFixed(2)}`);
  console.log(`  - Payment Fees:      -$${metrics.paymentProcessingFees.toFixed(2)}`);
  console.log(`  - Monthly Costs:     -$${metrics.monthlyOperationalCosts.toFixed(2)}`);
  console.log(`  - Infrastructure:    -$${metrics.infrastructureCosts.toFixed(2)}`);
  console.log(`  + Custom Orders:     +$${metrics.customOrdersRevenue.toFixed(2)}`);
  
  const calculated = metrics.grossProfit + metrics.shippingProfit - metrics.returnCost - metrics.platformFees - metrics.paymentProcessingFees - metrics.monthlyOperationalCosts - metrics.infrastructureCosts + metrics.customOrdersRevenue;
  
  console.log(`  = Calculated:        $${calculated.toFixed(2)}`);
  console.log(`  Actual Margin:      $${metrics.marginDollars.toFixed(2)}`);
  console.log(`  Match: ${Math.abs(calculated - metrics.marginDollars) < 0.01 ? '✅ YES' : '❌ NO'}`);
  
  if (Math.abs(calculated - metrics.marginDollars) < 0.01) {
    console.log('\n✅ Margin calculation formula is CORRECT\n');
  } else {
    console.log(`\n❌ Margin calculation MISMATCH: Difference = $${Math.abs(calculated - metrics.marginDollars).toFixed(2)}\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('verify-margin-calculation.ts')) {
  verifyMarginCalculation()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('Error:', error);
      process.exit(1);
    });
}

export { verifyMarginCalculation };

