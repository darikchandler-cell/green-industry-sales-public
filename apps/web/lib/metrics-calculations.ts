/**
 * Standardized Metrics Calculations
 * 
 * Single source of truth for all metric calculations across all APIs.
 * Ensures consistency and accuracy across Summary, Profitability, Comparison, and other APIs.
 * All queries are filtered by organization_id for multi-tenant data isolation.
 */

import { query } from './db';

export interface RevenueMetrics {
  regularRevenue: number;
  customRevenue: number;
  totalRevenue: number;
}

export interface COGSMetrics {
  cogs: number;
  grossProfit: number;
}

export interface ExpenseMetrics {
  shippingCost: number;
  shippingRevenue: number;
  shippingProfit: number;
  tax: number;
  discount: number;
  platformFees: number;
  paymentProcessingFees: number;
  monthlyOperationalCosts: number;
  returnCost: number;
  infrastructureCosts: number;
}

/**
 * Calculate revenue for a date range
 * Uses consistent method: SUM(oi.line_total) from order_items
 * Includes custom orders revenue
 * Filtered by organization_id for multi-tenant isolation
 */
export async function calculateRevenue(
  fromDate: Date,
  toDate: Date,
  organizationId?: number | null
): Promise<RevenueMetrics> {
  // Build org filter
  const orgFilter = organizationId ? 'AND s.organization_id = $3' : '';
  const params: unknown[] = [fromDate, toDate];
  if (organizationId) params.push(organizationId);

  // Regular orders revenue - use line_total from order_items (consistent across all APIs)
  const regularResult = await query<{ revenue: string }>(
    `SELECT
      COALESCE(SUM(oi.line_total), 0) as revenue
    FROM orders o
    INNER JOIN order_items oi ON oi.order_id = o.id
    INNER JOIN stores s ON s.id = o.store_id
    WHERE o.placed_at >= $1 AND o.placed_at <= $2
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ${orgFilter}`,
    params
  );

  // Custom orders revenue (optional table)
  let customRevenue = 0;
  try {
    const customResult = await query<{ revenue: string }>(
      `SELECT COALESCE(SUM(total_customer_paid), 0) as revenue
       FROM custom_orders
       WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'
       ${organizationId ? 'AND organization_id = $3' : ''}`,
      params
    );
    customRevenue = parseFloat(customResult[0]?.revenue || '0');
  } catch (error) {
    // Custom orders table might not exist - that's okay
    console.warn('Custom orders table not available:', error);
  }

  const regularRevenue = parseFloat(regularResult[0]?.revenue || '0');
  const totalRevenue = regularRevenue + customRevenue;

  return {
    regularRevenue,
    customRevenue,
    totalRevenue,
  };
}

/**
 * Calculate COGS and Gross Profit for a date range
 * Uses get_lowest_cogs_from_history() function for consistency
 * Filtered by organization_id for multi-tenant isolation
 */
export async function calculateCOGSAndGrossProfit(
  fromDate: Date,
  toDate: Date,
  organizationId?: number | null
): Promise<COGSMetrics> {
  const orgFilter = organizationId ? 'AND s.organization_id = $3' : '';
  const params: unknown[] = [fromDate, toDate];
  if (organizationId) params.push(organizationId);

  const result = await query<{
    revenue: string;
    cogs: string;
    gross_profit: string;
  }>(
    `SELECT
      COALESCE(SUM(oi.line_total), 0) as revenue,
      COALESCE(SUM(
        get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity
      ), 0) as cogs,
      COALESCE(SUM(oi.line_total) - SUM(
        get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity
      ), 0) as gross_profit
    FROM orders o
    INNER JOIN order_items oi ON oi.order_id = o.id
    INNER JOIN stores s ON s.id = o.store_id
    WHERE o.placed_at >= $1 AND o.placed_at <= $2
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ${orgFilter}`,
    params
  );

  const row = result[0] || { revenue: '0', cogs: '0', gross_profit: '0' };
  const cogs = parseFloat(row.cogs || '0');
  const grossProfit = parseFloat(row.gross_profit || '0');

  // Verify calculation: grossProfit should equal revenue - cogs
  const revenue = parseFloat(row.revenue || '0');
  const expectedGrossProfit = revenue - cogs;
  if (Math.abs(grossProfit - expectedGrossProfit) > 0.01) {
    console.warn(
      `COGS calculation mismatch: SQL says ${grossProfit}, but revenue (${revenue}) - cogs (${cogs}) = ${expectedGrossProfit}`
    );
  }

  return {
    cogs,
    grossProfit,
  };
}

/**
 * Calculate all expenses for a date range
 * Filtered by organization_id for multi-tenant isolation
 */
export async function calculateExpenses(
  fromDate: Date,
  toDate: Date,
  organizationId?: number | null
): Promise<ExpenseMetrics> {
  const orgFilter = organizationId ? 'AND s.organization_id = $3' : '';
  const params: unknown[] = [fromDate, toDate];
  if (organizationId) params.push(organizationId);

  // Shipping costs (with org filter)
  const shippingResult = await query<{
    shipping_cost: string;
    shipping_revenue: string;
    shipping_profit: string;
  }>(
    `SELECT
      COALESCE(SUM(COALESCE(o.shipping_cost_actual, 0)), 0) as shipping_cost,
      COALESCE(SUM(COALESCE(o.total_shipping, 0)), 0) as shipping_revenue,
      COALESCE(SUM(COALESCE(o.shipping_profit, 0)), 0) as shipping_profit
    FROM orders o
    INNER JOIN stores s ON s.id = o.store_id
    WHERE o.placed_at >= $1 AND o.placed_at <= $2
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ${orgFilter}`,
    params
  );

  // Tax and discount (with org filter)
  const taxDiscountResult = await query<{
    tax: string;
    discount: string;
  }>(
    `SELECT
      COALESCE(SUM(COALESCE(o.total_tax, 0)), 0) as tax,
      COALESCE(SUM(COALESCE(o.total_discount, 0)), 0) as discount
    FROM orders o
    INNER JOIN stores s ON s.id = o.store_id
    WHERE o.placed_at >= $1 AND o.placed_at <= $2
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ${orgFilter}`,
    params
  );

  // Platform fees (15% for Walmart/Amazon) - already joins stores
  const platformFeesResult = await query<{ platform_fees: string }>(
    `SELECT
      COALESCE(SUM(
        CASE 
          WHEN s.platform IN ('walmart', 'amazon') THEN oi.line_total * 0.15
          ELSE 0
        END
      ), 0) as platform_fees
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    JOIN stores s ON s.id = o.store_id
    WHERE o.placed_at >= $1 AND o.placed_at <= $2
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ${orgFilter}`,
    params
  );

  // Payment processing fees (with org filter)
  const paymentFeesResult = await query<{ payment_processing_fees: string }>(
    `SELECT
      COALESCE(SUM(COALESCE(o.payment_processing_fee, 0)), 0) as payment_processing_fees
    FROM orders o
    INNER JOIN stores s ON s.id = o.store_id
    WHERE o.placed_at >= $1 AND o.placed_at <= $2
      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ${orgFilter}`,
    params
  );

  // Monthly operational costs (with org filter via store)
  let monthlyOperationalCosts = 0;
  try {
    const monthlyCostsResult = await query<{ monthly_operational_costs: string }>(
      `SELECT COALESCE(SUM(moc.amount), 0) as monthly_operational_costs
       FROM monthly_operational_costs moc
       INNER JOIN stores s ON s.id = moc.store_id
       WHERE moc.month >= DATE_TRUNC('month', $1::date) 
         AND moc.month <= DATE_TRUNC('month', $2::date) + INTERVAL '1 month' - INTERVAL '1 day'
         ${orgFilter}`,
      params
    );
    monthlyOperationalCosts = parseFloat(monthlyCostsResult[0]?.monthly_operational_costs || '0');
  } catch (error) {
    // Table might not exist
    console.warn('Monthly operational costs table not available:', error);
  }

  // Return costs (with org filter)
  let returnCost = 0;
  try {
    const returnCostResult = await query<{ return_cost: string }>(
      `SELECT COALESCE(SUM(COALESCE(o.return_cost, 0)), 0) as return_cost
       FROM orders o
       INNER JOIN stores s ON s.id = o.store_id
       WHERE o.placed_at >= $1 AND o.placed_at <= $2
         AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
         ${orgFilter}`,
      params
    );
    returnCost = parseFloat(returnCostResult[0]?.return_cost || '0');
  } catch (error) {
    // Column might not exist
    console.warn('Return cost column not available:', error);
  }

  // Infrastructure costs (Hetzner servers, etc.) - with org filter
  let infrastructureCosts = 0;
  try {
    const infraResult = await query<{ total_usd: string }>(
      `SELECT COALESCE(SUM(ic.amount_usd), 0) as total_usd
       FROM infrastructure_costs ic
       INNER JOIN stores s ON s.id = ic.store_id
       WHERE ic.month >= DATE_TRUNC('month', $1::date)
         AND ic.month <= DATE_TRUNC('month', $2::date) + INTERVAL '1 month' - INTERVAL '1 day'
         ${orgFilter}`,
      params
    );
    const totalInfraCosts = parseFloat(infraResult[0]?.total_usd || '0');
    
    // Allocate infrastructure costs proportionally by date range duration
    // Same logic as email reports
    const daysDiff = Math.ceil((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24));
    
    if (daysDiff === 1) {
      // Daily: allocate daily portion of monthly costs
      const daysInMonth = new Date(fromDate.getFullYear(), fromDate.getMonth() + 1, 0).getDate();
      infrastructureCosts = totalInfraCosts / daysInMonth;
    } else {
      // Weekly/monthly/yearly: allocate costs proportionally by days
      const startMonth = new Date(fromDate.getFullYear(), fromDate.getMonth(), 1);
      const endMonth = new Date(toDate.getFullYear(), toDate.getMonth() + 1, 0);
      const totalDaysInMonths = Math.ceil((endMonth.getTime() - startMonth.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      infrastructureCosts = (totalInfraCosts / totalDaysInMonths) * daysDiff;
    }
  } catch (error) {
    // Table might not exist
    console.warn('Infrastructure costs table not available:', error);
  }

  const shipping = shippingResult[0] || { shipping_cost: '0', shipping_revenue: '0', shipping_profit: '0' };
  const taxDiscount = taxDiscountResult[0] || { tax: '0', discount: '0' };
  const platformFees = parseFloat(platformFeesResult[0]?.platform_fees || '0');
  const paymentProcessingFees = parseFloat(paymentFeesResult[0]?.payment_processing_fees || '0');

  return {
    shippingCost: parseFloat(shipping.shipping_cost || '0'),
    shippingRevenue: parseFloat(shipping.shipping_revenue || '0'),
    shippingProfit: parseFloat(shipping.shipping_profit || '0'),
    tax: parseFloat(taxDiscount.tax || '0'),
    discount: parseFloat(taxDiscount.discount || '0'),
    platformFees,
    paymentProcessingFees,
    monthlyOperationalCosts,
    returnCost,
    infrastructureCosts,
  };
}

/**
 * Calculate margin from gross profit and expenses
 * Margin = Gross Profit + Shipping Profit - Return Costs - Platform Fees - Payment Processing Fees - Monthly Operational Costs - Infrastructure Costs
 * Note: Custom orders revenue should be added to grossProfit before calling this function
 */
export function calculateMargin(
  grossProfit: number,
  shippingProfit: number,
  expenses: ExpenseMetrics
): number {
  return (
    grossProfit +
    shippingProfit -
    expenses.returnCost -
    expenses.platformFees -
    expenses.paymentProcessingFees -
    expenses.monthlyOperationalCosts -
    expenses.infrastructureCosts
  );
}

/**
 * Calculate net profit from margin and ad spend
 * Net Profit = Margin - Ad Spend
 */
export function calculateNetProfit(margin: number, adSpend: number): number {
  return margin - adSpend;
}

/**
 * Get ad spend for a date range (optional)
 * Filtered by organization_id for multi-tenant isolation
 */
export async function getAdSpend(
  fromDate: Date,
  toDate: Date,
  organizationId?: number | null
): Promise<number> {
  try {
    const orgFilter = organizationId ? 'AND s.organization_id = $3' : '';
    const params: unknown[] = [fromDate, toDate];
    if (organizationId) params.push(organizationId);

    const adSpendResult = await query<{ ad_spend: string }>(
      `SELECT COALESCE(SUM(gas.spend), 0) as ad_spend
       FROM google_ads_spend gas
       INNER JOIN stores s ON s.id = gas.store_id
       WHERE gas.date >= $1::date AND gas.date <= $2::date
       ${orgFilter}`,
      params
    );
    return parseFloat(adSpendResult[0]?.ad_spend || '0');
  } catch (error) {
    // Table might not exist
    console.warn('Google ads spend table not available:', error);
    return 0;
  }
}

/**
 * Get order count for a date range
 * Filtered by organization_id for multi-tenant isolation
 */
export async function getOrderCount(
  fromDate: Date,
  toDate: Date,
  organizationId?: number | null
): Promise<{ regularOrders: number; customOrders: number; totalOrders: number }> {
  const orgFilter = organizationId ? 'AND s.organization_id = $3' : '';
  const params: unknown[] = [fromDate, toDate];
  if (organizationId) params.push(organizationId);

  // Regular orders
  const regularResult = await query<{ orders: string }>(
    `SELECT COUNT(DISTINCT o.id) as orders
     FROM orders o
     INNER JOIN order_items oi ON oi.order_id = o.id
     INNER JOIN stores s ON s.id = o.store_id
     WHERE o.placed_at >= $1 AND o.placed_at <= $2
       AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
       ${orgFilter}`,
    params
  );

  // Custom orders
  let customOrders = 0;
  try {
    const customResult = await query<{ orders: string }>(
      `SELECT COUNT(*) as orders
       FROM custom_orders
       WHERE placed_at >= $1 AND placed_at <= $2 AND status = 'paid'
       ${organizationId ? 'AND organization_id = $3' : ''}`,
      params
    );
    customOrders = parseInt(customResult[0]?.orders || '0', 10);
  } catch (error) {
    console.warn('Custom orders table not available:', error);
  }

  const regularOrders = parseInt(regularResult[0]?.orders || '0', 10);
  const totalOrders = regularOrders + customOrders;

  return {
    regularOrders,
    customOrders,
    totalOrders,
  };
}

/**
 * Get units sold for a date range
 * Filtered by organization_id for multi-tenant isolation
 */
export async function getUnitsSold(
  fromDate: Date,
  toDate: Date,
  organizationId?: number | null
): Promise<number> {
  const orgFilter = organizationId ? 'AND s.organization_id = $3' : '';
  const params: unknown[] = [fromDate, toDate];
  if (organizationId) params.push(organizationId);

  const result = await query<{ units: string }>(
    `SELECT COALESCE(SUM(oi.quantity), 0) as units
     FROM orders o
     INNER JOIN order_items oi ON oi.order_id = o.id
     INNER JOIN stores s ON s.id = o.store_id
     WHERE o.placed_at >= $1 AND o.placed_at <= $2
       AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
       ${orgFilter}`,
    params
  );

  return parseInt(result[0]?.units || '0', 10);
}

