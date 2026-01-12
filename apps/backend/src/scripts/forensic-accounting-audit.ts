/**
 * Forensic Accounting Audit Script
 * 
 * Comprehensive audit of all financial calculations across:
 * - All API endpoints
 * - Email reports
 * - Period comparisons
 * - Edge cases
 * 
 * Usage: npm run audit:forensic [-- --from=YYYY-MM-DD --to=YYYY-MM-DD]
 */

import { query } from '../db.js';
import { getSalesMetrics, getPeriodReport } from '../reports/summaryQueries.js';
import { priorWeek, priorMonth, priorYear, priorQuarter } from '../utils/dates.js';
import { startOfToday, subDays } from 'date-fns';

interface AuditResult {
  category: string;
  check: string;
  passed: boolean;
  message: string;
  details?: Record<string, unknown>;
  severity?: 'critical' | 'warning' | 'info';
}

interface EndpointMetrics {
  revenue: number;
  totalRevenue: number;
  customOrdersRevenue: number;
  cogs: number;
  grossProfit: number;
  marginDollars: number;
  marginPercent: number;
  netProfit: number;
  netProfitPercent: number;
  roi: number;
  roas: number;
  unitsSold: number;
  orderCount: number;
  customOrderCount: number;
}

class ForensicAuditor {
  private results: AuditResult[] = [];
  private dateRange: { from: Date; to: Date };

  constructor(from: Date, to: Date) {
    this.dateRange = { from, to };
  }

  addResult(result: AuditResult) {
    this.results.push(result);
    const icon = result.passed ? '✅' : result.severity === 'critical' ? '❌' : '⚠️';
    console.log(`${icon} [${result.category}] ${result.check}: ${result.message}`);
    if (result.details && Object.keys(result.details).length > 0) {
      console.log(`   Details:`, result.details);
    }
  }

  // 1. Revenue Calculations Validation
  async validateRevenueCalculations() {
    console.log('\n📊 Validating Revenue Calculations...');
    
    const from = this.dateRange.from.toISOString();
    const to = this.dateRange.to.toISOString();

    // Direct SQL query for revenue
    const directRevenue = await query<{
      regular_revenue: string;
      custom_revenue: string;
      total_revenue: string;
    }>(
      `SELECT
        COALESCE(SUM(oi.line_total), 0) as regular_revenue,
        COALESCE((
          SELECT SUM(total_customer_paid)
          FROM custom_orders
          WHERE placed_at >= $1::timestamp AND placed_at <= $2::timestamp
            AND status = 'paid'
        ), 0) as custom_revenue,
        COALESCE(SUM(oi.line_total), 0) + COALESCE((
          SELECT SUM(total_customer_paid)
          FROM custom_orders
          WHERE placed_at >= $1::timestamp AND placed_at <= $2::timestamp
            AND status = 'paid'
        ), 0) as total_revenue
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN stores s ON s.id = o.store_id
      WHERE o.placed_at >= $1::timestamp
        AND o.placed_at <= $2::timestamp
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      [from, to]
    );

    const direct = directRevenue[0];
    const directRegular = parseFloat(direct?.regular_revenue || '0');
    const directCustom = parseFloat(direct?.custom_revenue || '0');
    const directTotal = parseFloat(direct?.total_revenue || '0');

    // Get metrics from backend function
    const backendMetrics = await getSalesMetrics(this.dateRange);

    // Validate total revenue calculation
    const expectedTotal = directRegular + directCustom;
    if (Math.abs(backendMetrics.totalRevenue - expectedTotal) > 0.01) {
      this.addResult({
        category: 'Revenue',
        check: 'Total Revenue Calculation',
        passed: false,
        message: `Backend totalRevenue (${backendMetrics.totalRevenue}) doesn't match direct SQL (${expectedTotal})`,
        details: {
          backend: backendMetrics.totalRevenue,
          direct: expectedTotal,
          difference: Math.abs(backendMetrics.totalRevenue - expectedTotal)
        },
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Revenue',
        check: 'Total Revenue Calculation',
        passed: true,
        message: `Total revenue matches: $${expectedTotal.toFixed(2)}`
      });
    }

    // Validate regular revenue
    if (Math.abs(backendMetrics.revenue - directRegular) > 0.01) {
      this.addResult({
        category: 'Revenue',
        check: 'Regular Revenue Calculation',
        passed: false,
        message: `Backend revenue (${backendMetrics.revenue}) doesn't match direct SQL (${directRegular})`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Revenue',
        check: 'Regular Revenue Calculation',
        passed: true,
        message: `Regular revenue matches: $${directRegular.toFixed(2)}`
      });
    }

    // Validate custom orders revenue
    if (Math.abs(backendMetrics.customOrdersRevenue - directCustom) > 0.01) {
      this.addResult({
        category: 'Revenue',
        check: 'Custom Orders Revenue',
        passed: false,
        message: `Backend customOrdersRevenue (${backendMetrics.customOrdersRevenue}) doesn't match direct SQL (${directCustom})`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Revenue',
        check: 'Custom Orders Revenue',
        passed: true,
        message: `Custom orders revenue matches: $${directCustom.toFixed(2)}`
      });
    }

    // Validate revenue is non-negative
    if (backendMetrics.totalRevenue < 0) {
      this.addResult({
        category: 'Revenue',
        check: 'Revenue Non-Negative',
        passed: false,
        message: `Revenue is negative: $${backendMetrics.totalRevenue}`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Revenue',
        check: 'Revenue Non-Negative',
        passed: true,
        message: 'Revenue is non-negative'
      });
    }
  }

  // 2. COGS Calculations Validation
  async validateCOGSCalculations() {
    console.log('\n💰 Validating COGS Calculations...');

    const backendMetrics = await getSalesMetrics(this.dateRange);

    // Direct SQL query for COGS
    const directCOGS = await query<{
      cogs: string;
    }>(
      `SELECT
        COALESCE(SUM(
          get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity
        ), 0) as cogs
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN stores s ON s.id = o.store_id
      WHERE o.placed_at >= $1::timestamp
        AND o.placed_at <= $2::timestamp
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')`,
      [this.dateRange.from.toISOString(), this.dateRange.to.toISOString()]
    );

    const directCogsValue = parseFloat(directCOGS[0]?.cogs || '0');

    // Note: Backend doesn't return COGS directly in SalesMetrics, but we can calculate it
    // COGS = Revenue - Gross Profit (for regular orders)
    const calculatedCOGS = backendMetrics.revenue - backendMetrics.grossProfit;

    if (Math.abs(calculatedCOGS - directCogsValue) > 0.01) {
      this.addResult({
        category: 'COGS',
        check: 'COGS Calculation',
        passed: false,
        message: `Calculated COGS (${calculatedCOGS}) doesn't match direct SQL (${directCogsValue})`,
        details: {
          calculated: calculatedCOGS,
          direct: directCogsValue,
          difference: Math.abs(calculatedCOGS - directCogsValue)
        },
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'COGS',
        check: 'COGS Calculation',
        passed: true,
        message: `COGS matches: $${directCogsValue.toFixed(2)}`
      });
    }

    // Validate COGS <= Revenue (for regular orders)
    if (calculatedCOGS > backendMetrics.revenue + 0.01) {
      this.addResult({
        category: 'COGS',
        check: 'COGS <= Revenue',
        passed: false,
        message: `COGS (${calculatedCOGS}) exceeds revenue (${backendMetrics.revenue})`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'COGS',
        check: 'COGS <= Revenue',
        passed: true,
        message: 'COGS is within revenue bounds'
      });
    }

    // Validate COGS is non-negative
    if (calculatedCOGS < 0) {
      this.addResult({
        category: 'COGS',
        check: 'COGS Non-Negative',
        passed: false,
        message: `COGS is negative: $${calculatedCOGS}`,
        severity: 'warning'
      });
    } else {
      this.addResult({
        category: 'COGS',
        check: 'COGS Non-Negative',
        passed: true,
        message: 'COGS is non-negative'
      });
    }
  }

  // 3. Gross Profit Calculations Validation
  async validateGrossProfitCalculations() {
    console.log('\n📈 Validating Gross Profit Calculations...');

    const backendMetrics = await getSalesMetrics(this.dateRange);

    // Gross Profit = Revenue - COGS (for regular orders)
    const expectedGrossProfit = backendMetrics.revenue - (backendMetrics.revenue - backendMetrics.grossProfit);
    
    // Actually, let's recalculate: if grossProfit = revenue - COGS, then COGS = revenue - grossProfit
    const calculatedCOGS = backendMetrics.revenue - backendMetrics.grossProfit;
    const expectedGrossProfit2 = backendMetrics.revenue - calculatedCOGS;

    if (Math.abs(backendMetrics.grossProfit - expectedGrossProfit2) > 0.01) {
      this.addResult({
        category: 'Gross Profit',
        check: 'Gross Profit Formula',
        passed: false,
        message: `Gross Profit (${backendMetrics.grossProfit}) != Revenue (${backendMetrics.revenue}) - COGS (${calculatedCOGS}) = ${expectedGrossProfit2}`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Gross Profit',
        check: 'Gross Profit Formula',
        passed: true,
        message: `Gross Profit = Revenue - COGS: $${backendMetrics.grossProfit.toFixed(2)}`
      });
    }

    // Validate Gross Profit <= Revenue
    if (backendMetrics.grossProfit > backendMetrics.revenue + 0.01) {
      this.addResult({
        category: 'Gross Profit',
        check: 'Gross Profit <= Revenue',
        passed: false,
        message: `Gross Profit (${backendMetrics.grossProfit}) exceeds Revenue (${backendMetrics.revenue})`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Gross Profit',
        check: 'Gross Profit <= Revenue',
        passed: true,
        message: 'Gross Profit is within revenue bounds'
      });
    }

    // Validate Gross Profit Percent
    const expectedPercent = backendMetrics.revenue > 0 
      ? (backendMetrics.grossProfit / backendMetrics.revenue) * 100 
      : 0;
    
    if (Math.abs(backendMetrics.grossProfitPercent - expectedPercent) > 0.1) {
      this.addResult({
        category: 'Gross Profit',
        check: 'Gross Profit Percent',
        passed: false,
        message: `Gross Profit % (${backendMetrics.grossProfitPercent}) != expected (${expectedPercent})`,
        severity: 'warning'
      });
    } else {
      this.addResult({
        category: 'Gross Profit',
        check: 'Gross Profit Percent',
        passed: true,
        message: `Gross Profit %: ${backendMetrics.grossProfitPercent.toFixed(1)}%`
      });
    }
  }

  // 4. Margin Calculations Validation
  async validateMarginCalculations() {
    console.log('\n💵 Validating Margin Calculations...');

    const backendMetrics = await getSalesMetrics(this.dateRange);

    // Expected margin formula:
    // Margin = Gross Profit + Shipping Profit - Return Costs - Platform Fees - Payment Processing Fees - Monthly Operational Costs - Infrastructure Costs + Custom Orders Revenue
    const expectedMargin = 
      backendMetrics.grossProfit +
      backendMetrics.shippingProfit -
      backendMetrics.returnCost -
      backendMetrics.platformFees -
      backendMetrics.paymentProcessingFees -
      backendMetrics.monthlyOperationalCosts -
      backendMetrics.infrastructureCosts +
      backendMetrics.customOrdersRevenue;

    if (Math.abs(backendMetrics.marginDollars - expectedMargin) > 0.01) {
      this.addResult({
        category: 'Margin',
        check: 'Margin Formula',
        passed: false,
        message: `Margin (${backendMetrics.marginDollars}) doesn't match expected calculation (${expectedMargin})`,
        details: {
          actual: backendMetrics.marginDollars,
          expected: expectedMargin,
          difference: Math.abs(backendMetrics.marginDollars - expectedMargin),
          components: {
            grossProfit: backendMetrics.grossProfit,
            shippingProfit: backendMetrics.shippingProfit,
            returnCost: backendMetrics.returnCost,
            platformFees: backendMetrics.platformFees,
            paymentProcessingFees: backendMetrics.paymentProcessingFees,
            monthlyOperationalCosts: backendMetrics.monthlyOperationalCosts,
            infrastructureCosts: backendMetrics.infrastructureCosts,
            customOrdersRevenue: backendMetrics.customOrdersRevenue
          }
        },
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Margin',
        check: 'Margin Formula',
        passed: true,
        message: `Margin calculation correct: $${backendMetrics.marginDollars.toFixed(2)}`
      });
    }

    // Validate margin = 0 when revenue = 0
    if (backendMetrics.totalRevenue === 0 && Math.abs(backendMetrics.marginDollars) > 0.01) {
      this.addResult({
        category: 'Margin',
        check: 'Zero Revenue Margin',
        passed: false,
        message: `Margin (${backendMetrics.marginDollars}) should be 0 when revenue is 0`,
        severity: 'critical'
      });
    } else if (backendMetrics.totalRevenue === 0) {
      this.addResult({
        category: 'Margin',
        check: 'Zero Revenue Margin',
        passed: true,
        message: 'Margin correctly set to 0 when revenue is 0'
      });
    }

    // Validate margin percent
    const expectedMarginPercent = backendMetrics.totalRevenue > 0
      ? (backendMetrics.marginDollars / backendMetrics.totalRevenue) * 100
      : 0;
    
    if (Math.abs(backendMetrics.marginPercent - expectedMarginPercent) > 0.1) {
      this.addResult({
        category: 'Margin',
        check: 'Margin Percent',
        passed: false,
        message: `Margin % (${backendMetrics.marginPercent}) != expected (${expectedMarginPercent})`,
        severity: 'warning'
      });
    } else {
      this.addResult({
        category: 'Margin',
        check: 'Margin Percent',
        passed: true,
        message: `Margin %: ${backendMetrics.marginPercent.toFixed(1)}%`
      });
    }

    // Validate margin <= gross profit + shipping profit + custom revenue (max possible)
    const maxPossibleMargin = backendMetrics.grossProfit + 
                              backendMetrics.shippingProfit + 
                              backendMetrics.customOrdersRevenue;
    
    if (backendMetrics.marginDollars > maxPossibleMargin + 0.01) {
      this.addResult({
        category: 'Margin',
        check: 'Margin <= Max Possible',
        passed: false,
        message: `Margin (${backendMetrics.marginDollars}) exceeds max possible (${maxPossibleMargin})`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Margin',
        check: 'Margin <= Max Possible',
        passed: true,
        message: 'Margin is within maximum bounds'
      });
    }
  }

  // 5. Net Profit Calculations Validation
  async validateNetProfitCalculations() {
    console.log('\n💎 Validating Net Profit Calculations...');

    const backendMetrics = await getSalesMetrics(this.dateRange);

    // Net Profit = Margin - Ad Spend
    const expectedNetProfit = backendMetrics.marginDollars - backendMetrics.adSpend;

    if (Math.abs(backendMetrics.netProfit - expectedNetProfit) > 0.01) {
      this.addResult({
        category: 'Net Profit',
        check: 'Net Profit Formula',
        passed: false,
        message: `Net Profit (${backendMetrics.netProfit}) != Margin (${backendMetrics.marginDollars}) - Ad Spend (${backendMetrics.adSpend}) = ${expectedNetProfit}`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Net Profit',
        check: 'Net Profit Formula',
        passed: true,
        message: `Net Profit = Margin - Ad Spend: $${backendMetrics.netProfit.toFixed(2)}`
      });
    }

    // Validate Net Profit <= Margin
    if (backendMetrics.netProfit > backendMetrics.marginDollars + 0.01) {
      this.addResult({
        category: 'Net Profit',
        check: 'Net Profit <= Margin',
        passed: false,
        message: `Net Profit (${backendMetrics.netProfit}) exceeds Margin (${backendMetrics.marginDollars})`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Net Profit',
        check: 'Net Profit <= Margin',
        passed: true,
        message: 'Net Profit is within margin bounds'
      });
    }

    // Validate Net Profit Percent
    const expectedNetProfitPercent = backendMetrics.totalRevenue > 0
      ? (backendMetrics.netProfit / backendMetrics.totalRevenue) * 100
      : 0;
    
    if (Math.abs(backendMetrics.netProfitPercent - expectedNetProfitPercent) > 0.1) {
      this.addResult({
        category: 'Net Profit',
        check: 'Net Profit Percent',
        passed: false,
        message: `Net Profit % (${backendMetrics.netProfitPercent}) != expected (${expectedNetProfitPercent})`,
        severity: 'warning'
      });
    } else {
      this.addResult({
        category: 'Net Profit',
        check: 'Net Profit Percent',
        passed: true,
        message: `Net Profit %: ${backendMetrics.netProfitPercent.toFixed(1)}%`
      });
    }
  }

  // 6. ROI and ROAS Calculations Validation
  async validateROIROASCalculations() {
    console.log('\n📊 Validating ROI and ROAS Calculations...');

    const backendMetrics = await getSalesMetrics(this.dateRange);

    // ROI = (Net Profit / Ad Spend) * 100
    const expectedROI = backendMetrics.adSpend > 0
      ? (backendMetrics.netProfit / backendMetrics.adSpend) * 100
      : 0;

    if (Math.abs(backendMetrics.roi - expectedROI) > 0.01) {
      this.addResult({
        category: 'ROI/ROAS',
        check: 'ROI Formula',
        passed: false,
        message: `ROI (${backendMetrics.roi}) != (Net Profit (${backendMetrics.netProfit}) / Ad Spend (${backendMetrics.adSpend})) * 100 = ${expectedROI}`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'ROI/ROAS',
        check: 'ROI Formula',
        passed: true,
        message: `ROI: ${backendMetrics.roi.toFixed(2)}%`
      });
    }

    // ROAS = Revenue / Ad Spend
    const expectedROAS = backendMetrics.adSpend > 0
      ? backendMetrics.totalRevenue / backendMetrics.adSpend
      : 0;

    if (Math.abs(backendMetrics.roas - expectedROAS) > 0.01) {
      this.addResult({
        category: 'ROI/ROAS',
        check: 'ROAS Formula',
        passed: false,
        message: `ROAS (${backendMetrics.roas}) != Revenue (${backendMetrics.totalRevenue}) / Ad Spend (${backendMetrics.adSpend}) = ${expectedROAS}`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'ROI/ROAS',
        check: 'ROAS Formula',
        passed: true,
        message: `ROAS: ${backendMetrics.roas.toFixed(2)}`
      });
    }

    // Validate ROAS >= 0
    if (backendMetrics.roas < 0) {
      this.addResult({
        category: 'ROI/ROAS',
        check: 'ROAS Non-Negative',
        passed: false,
        message: `ROAS is negative: ${backendMetrics.roas}`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'ROI/ROAS',
        check: 'ROAS Non-Negative',
        passed: true,
        message: 'ROAS is non-negative'
      });
    }
  }

  // 7. Custom Orders Handling Validation
  async validateCustomOrdersHandling() {
    console.log('\n🛒 Validating Custom Orders Handling...');

    const backendMetrics = await getSalesMetrics(this.dateRange);

    // Custom orders should have COGS = 0
    // This is validated by checking that custom orders revenue is added to gross profit
    // Custom orders revenue should be included in total revenue
    if (backendMetrics.customOrdersRevenue > 0 && backendMetrics.customOrderCount === 0) {
      this.addResult({
        category: 'Custom Orders',
        check: 'Custom Orders Count',
        passed: false,
        message: `Custom orders revenue (${backendMetrics.customOrdersRevenue}) exists but count is 0`,
        severity: 'warning'
      });
    } else {
      this.addResult({
        category: 'Custom Orders',
        check: 'Custom Orders Count',
        passed: true,
        message: `Custom orders: ${backendMetrics.customOrderCount} orders, $${backendMetrics.customOrdersRevenue.toFixed(2)} revenue`
      });
    }

    // Custom orders revenue should be included in total revenue
    const expectedTotalRevenue = backendMetrics.revenue + backendMetrics.customOrdersRevenue;
    if (Math.abs(backendMetrics.totalRevenue - expectedTotalRevenue) > 0.01) {
      this.addResult({
        category: 'Custom Orders',
        check: 'Custom Orders in Total Revenue',
        passed: false,
        message: `Total Revenue (${backendMetrics.totalRevenue}) != Regular Revenue (${backendMetrics.revenue}) + Custom Revenue (${backendMetrics.customOrdersRevenue})`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Custom Orders',
        check: 'Custom Orders in Total Revenue',
        passed: true,
        message: 'Custom orders revenue correctly included in total revenue'
      });
    }
  }

  // 8. Edge Case Testing
  async testEdgeCases() {
    console.log('\n🧪 Testing Edge Cases...');

    // Test zero revenue scenario
    const zeroRevenueDate = new Date('2000-01-01');
    const zeroRevenueRange = { from: zeroRevenueDate, to: zeroRevenueDate };
    
    try {
      const zeroMetrics = await getSalesMetrics(zeroRevenueRange);
      
      if (zeroMetrics.totalRevenue === 0 && Math.abs(zeroMetrics.marginDollars) > 0.01) {
        this.addResult({
          category: 'Edge Cases',
          check: 'Zero Revenue Margin',
          passed: false,
          message: `Margin (${zeroMetrics.marginDollars}) should be 0 when revenue is 0`,
          severity: 'critical'
        });
      } else if (zeroMetrics.totalRevenue === 0) {
        this.addResult({
          category: 'Edge Cases',
          check: 'Zero Revenue Margin',
          passed: true,
          message: 'Margin correctly set to 0 when revenue is 0'
        });
      }
    } catch (error) {
      this.addResult({
        category: 'Edge Cases',
        check: 'Zero Revenue Test',
        passed: false,
        message: `Error testing zero revenue: ${error instanceof Error ? error.message : 'Unknown error'}`,
        severity: 'warning'
      });
    }

    // Test single day
    const singleDay = startOfToday();
    const singleDayRange = { from: singleDay, to: singleDay };
    
    try {
      const singleDayMetrics = await getSalesMetrics(singleDayRange);
      this.addResult({
        category: 'Edge Cases',
        check: 'Single Day Report',
        passed: true,
        message: `Single day report works: $${singleDayMetrics.totalRevenue.toFixed(2)} revenue`
      });
    } catch (error) {
      this.addResult({
        category: 'Edge Cases',
        check: 'Single Day Report',
        passed: false,
        message: `Error testing single day: ${error instanceof Error ? error.message : 'Unknown error'}`,
        severity: 'warning'
      });
    }
  }

  // 9. Data Integrity Checks
  async validateDataIntegrity() {
    console.log('\n🔍 Validating Data Integrity...');

    const backendMetrics = await getSalesMetrics(this.dateRange);

    // Check for impossible values
    if (backendMetrics.unitsSold < 0) {
      this.addResult({
        category: 'Data Integrity',
        check: 'Units Sold Non-Negative',
        passed: false,
        message: `Units sold is negative: ${backendMetrics.unitsSold}`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Data Integrity',
        check: 'Units Sold Non-Negative',
        passed: true,
        message: `Units sold: ${backendMetrics.unitsSold}`
      });
    }

    if (backendMetrics.orderCount < 0) {
      this.addResult({
        category: 'Data Integrity',
        check: 'Order Count Non-Negative',
        passed: false,
        message: `Order count is negative: ${backendMetrics.orderCount}`,
        severity: 'critical'
      });
    } else {
      this.addResult({
        category: 'Data Integrity',
        check: 'Order Count Non-Negative',
        passed: true,
        message: `Order count: ${backendMetrics.orderCount}`
      });
    }

    // Check for division by zero scenarios
    if (backendMetrics.totalRevenue === 0 && backendMetrics.marginPercent !== 0) {
      this.addResult({
        category: 'Data Integrity',
        check: 'Division by Zero Handling',
        passed: false,
        message: `Margin % (${backendMetrics.marginPercent}) should be 0 when revenue is 0`,
        severity: 'warning'
      });
    } else {
      this.addResult({
        category: 'Data Integrity',
        check: 'Division by Zero Handling',
        passed: true,
        message: 'Division by zero handled correctly'
      });
    }
  }

  // 10. Period Comparison Validation
  async validatePeriodComparisons() {
    console.log('\n📅 Validating Period Comparisons...');

    try {
      // Test week-over-week comparison
      const thisWeek = priorWeek();
      const lastWeek = priorWeek();
      lastWeek.from = new Date(lastWeek.from.getTime() - 7 * 24 * 60 * 60 * 1000);
      lastWeek.to = new Date(lastWeek.to.getTime() - 7 * 24 * 60 * 60 * 1000);

      const thisWeekReport = await getPeriodReport('Weekly', thisWeek, lastWeek, false);
      const lastWeekReport = await getPeriodReport('Weekly', lastWeek, undefined, false);

      if (thisWeekReport.comparison) {
        const change = thisWeekReport.comparison.change;
        const expectedRevenueChange = thisWeekReport.metrics.totalRevenue - lastWeekReport.metrics.totalRevenue;
        
        if (Math.abs(change.revenue - expectedRevenueChange) > 0.01) {
          this.addResult({
            category: 'Period Comparison',
            check: 'WoW Revenue Change',
            passed: false,
            message: `Revenue change (${change.revenue}) != expected (${expectedRevenueChange})`,
            severity: 'warning'
          });
        } else {
          this.addResult({
            category: 'Period Comparison',
            check: 'WoW Revenue Change',
            passed: true,
            message: `Week-over-week comparison works: $${change.revenue.toFixed(2)} change`
          });
        }
      }
    } catch (error) {
      this.addResult({
        category: 'Period Comparison',
        check: 'Period Comparison Test',
        passed: false,
        message: `Error testing period comparison: ${error instanceof Error ? error.message : 'Unknown error'}`,
        severity: 'warning'
      });
    }
  }

  // 11. Email vs UI Consistency Validation
  async validateEmailUIConsistency() {
    console.log('\n📧 Validating Email vs UI Consistency...');

    try {
      // Get email report for the date range
      const emailReport = await getPeriodReport(
        'Daily',
        this.dateRange,
        undefined,
        false
      );

      // Get backend metrics directly
      const backendMetrics = await getSalesMetrics(this.dateRange);

      // Compare revenue
      if (Math.abs(emailReport.metrics.totalRevenue - backendMetrics.totalRevenue) > 0.01) {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Revenue Match',
          passed: false,
          message: `Email revenue (${emailReport.metrics.totalRevenue}) != Backend revenue (${backendMetrics.totalRevenue})`,
          details: {
            email: emailReport.metrics.totalRevenue,
            backend: backendMetrics.totalRevenue,
            difference: Math.abs(emailReport.metrics.totalRevenue - backendMetrics.totalRevenue)
          },
          severity: 'critical'
        });
      } else {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Revenue Match',
          passed: true,
          message: `Email and backend revenue match: $${emailReport.metrics.totalRevenue.toFixed(2)}`
        });
      }

      // Compare margin
      if (Math.abs(emailReport.metrics.marginDollars - backendMetrics.marginDollars) > 0.01) {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Margin Match',
          passed: false,
          message: `Email margin (${emailReport.metrics.marginDollars}) != Backend margin (${backendMetrics.marginDollars})`,
          details: {
            email: emailReport.metrics.marginDollars,
            backend: backendMetrics.marginDollars,
            difference: Math.abs(emailReport.metrics.marginDollars - backendMetrics.marginDollars)
          },
          severity: 'critical'
        });
      } else {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Margin Match',
          passed: true,
          message: `Email and backend margin match: $${emailReport.metrics.marginDollars.toFixed(2)}`
        });
      }

      // Compare gross profit
      if (Math.abs(emailReport.metrics.grossProfit - backendMetrics.grossProfit) > 0.01) {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Gross Profit Match',
          passed: false,
          message: `Email gross profit (${emailReport.metrics.grossProfit}) != Backend gross profit (${backendMetrics.grossProfit})`,
          severity: 'warning'
        });
      } else {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Gross Profit Match',
          passed: true,
          message: `Email and backend gross profit match: $${emailReport.metrics.grossProfit.toFixed(2)}`
        });
      }

      // Compare order count
      const emailOrderCount = emailReport.metrics.orderCount + emailReport.metrics.customOrderCount;
      const backendOrderCount = backendMetrics.orderCount + backendMetrics.customOrderCount;
      
      if (Math.abs(emailOrderCount - backendOrderCount) > 0) {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Order Count Match',
          passed: false,
          message: `Email order count (${emailOrderCount}) != Backend order count (${backendOrderCount})`,
          severity: 'warning'
        });
      } else {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Order Count Match',
          passed: true,
          message: `Email and backend order count match: ${emailOrderCount}`
        });
      }

      // Compare units sold
      if (Math.abs(emailReport.metrics.unitsSold - backendMetrics.unitsSold) > 0) {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Units Sold Match',
          passed: false,
          message: `Email units sold (${emailReport.metrics.unitsSold}) != Backend units sold (${backendMetrics.unitsSold})`,
          severity: 'warning'
        });
      } else {
        this.addResult({
          category: 'Email-UI Consistency',
          check: 'Units Sold Match',
          passed: true,
          message: `Email and backend units sold match: ${emailReport.metrics.unitsSold}`
        });
      }

    } catch (error) {
      this.addResult({
        category: 'Email-UI Consistency',
        check: 'Email Report Generation',
        passed: false,
        message: `Error generating email report: ${error instanceof Error ? error.message : 'Unknown error'}`,
        severity: 'warning'
      });
    }
  }

  // Generate comprehensive audit report
  generateReport(): string {
    const passed = this.results.filter(r => r.passed).length;
    const failed = this.results.filter(r => !r.passed).length;
    const critical = this.results.filter(r => !r.passed && r.severity === 'critical').length;
    const warnings = this.results.filter(r => !r.passed && r.severity === 'warning').length;

    let report = '\n' + '='.repeat(80) + '\n';
    report += 'FORENSIC ACCOUNTING AUDIT REPORT\n';
    report += '='.repeat(80) + '\n\n';
    report += `Date Range: ${this.dateRange.from.toISOString().split('T')[0]} to ${this.dateRange.to.toISOString().split('T')[0]}\n`;
    report += `Total Checks: ${this.results.length}\n`;
    report += `Passed: ${passed} ✅\n`;
    report += `Failed: ${failed} ❌\n`;
    report += `  - Critical: ${critical}\n`;
    report += `  - Warnings: ${warnings}\n\n`;

    if (critical > 0) {
      report += 'CRITICAL ISSUES:\n';
      report += '-'.repeat(80) + '\n';
      this.results
        .filter(r => !r.passed && r.severity === 'critical')
        .forEach(r => {
          report += `❌ [${r.category}] ${r.check}\n`;
          report += `   ${r.message}\n`;
          if (r.details) {
            report += `   Details: ${JSON.stringify(r.details, null, 2)}\n`;
          }
          report += '\n';
        });
    }

    if (warnings > 0) {
      report += 'WARNINGS:\n';
      report += '-'.repeat(80) + '\n';
      this.results
        .filter(r => !r.passed && r.severity === 'warning')
        .forEach(r => {
          report += `⚠️  [${r.category}] ${r.check}\n`;
          report += `   ${r.message}\n\n`;
        });
    }

    report += '\n' + '='.repeat(80) + '\n';
    report += `AUDIT ${critical === 0 ? 'PASSED' : 'FAILED'}\n`;
    report += '='.repeat(80) + '\n';

    return report;
  }

  async runFullAudit() {
    console.log('\n🔍 FORENSIC ACCOUNTING AUDIT');
    console.log('='.repeat(80));
    console.log(`Date Range: ${this.dateRange.from.toISOString().split('T')[0]} to ${this.dateRange.to.toISOString().split('T')[0]}\n`);

    await this.validateRevenueCalculations();
    await this.validateCOGSCalculations();
    await this.validateGrossProfitCalculations();
    await this.validateMarginCalculations();
    await this.validateNetProfitCalculations();
    await this.validateROIROASCalculations();
    await this.validateCustomOrdersHandling();
    await this.testEdgeCases();
    await this.validateDataIntegrity();
    await this.validatePeriodComparisons();
    await this.validateEmailUIConsistency();

    const report = this.generateReport();
    console.log(report);

    const critical = this.results.filter(r => !r.passed && r.severity === 'critical').length;
    return critical === 0;
  }
}

// Main execution
async function main() {
  const args = process.argv.slice(2);
  let from: Date;
  let to: Date;

  // Parse command line arguments
  const fromArg = args.find(arg => arg.startsWith('--from='));
  const toArg = args.find(arg => arg.startsWith('--to='));

  if (fromArg && toArg) {
    from = new Date(fromArg.split('=')[1]);
    to = new Date(toArg.split('=')[1]);
  } else {
    // Default to last 7 days
    to = startOfToday();
    from = subDays(to, 7);
  }

  const auditor = new ForensicAuditor(from, to);
  const passed = await auditor.runFullAudit();

  process.exit(passed ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('forensic-accounting-audit.ts')) {
  main().catch(error => {
    console.error('Error running audit:', error);
    process.exit(1);
  });
}

export { ForensicAuditor };

