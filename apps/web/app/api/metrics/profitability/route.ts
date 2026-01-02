/**
 * Profitability Metrics API Route
 * GET /api/metrics/profitability - Get comprehensive profit and margin analysis
 * 
 * Performance: Cached for 30 seconds, optimized query with reduced subqueries
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../../middleware';
import { z } from 'zod';
import {
  calculateRevenue,
  calculateCOGSAndGrossProfit,
  calculateExpenses,
  calculateMargin,
  calculateNetProfit,
  getAdSpend,
} from '@/lib/metrics-calculations';

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
});

// Helper to safely query optional tables
async function safeQuery<T>(sql: string, params: unknown[]): Promise<T[]> {
  try {
    return await query<T>(sql, params);
  } catch (error) {
    // Log but don't fail - table might not exist
    console.warn('Optional query failed (table may not exist):', error);
    return [];
  }
}

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Get session with organization
    const session = await getSessionWithOrg();
    if (!session?.user?.organizationId) {
      return NextResponse.json(
        { success: false, error: 'No organization found for user' },
        { status: 403 }
      );
    }
    const organizationId = session.user.organizationId;

    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    const fromDate = new Date(params.from);
    const toDate = new Date(params.to);
    toDate.setUTCHours(23, 59, 59, 999);

    // Use standardized calculation functions for consistency (with org filtering)
    const [revenueMetrics, cogsMetrics, expenses, adSpend] = await Promise.all([
      calculateRevenue(fromDate, toDate, organizationId),
      calculateCOGSAndGrossProfit(fromDate, toDate, organizationId),
      calculateExpenses(fromDate, toDate, organizationId),
      getAdSpend(fromDate, toDate, organizationId),
    ]);

    // Calculate values using standardized functions
    const revenue = revenueMetrics.regularRevenue;
    const totalRevenue = revenueMetrics.totalRevenue;
    const cogs = cogsMetrics.cogs;
    // Gross profit from regular orders only (revenue - COGS)
    const grossProfit = cogsMetrics.grossProfit;
    // Add custom orders revenue to gross profit (they have no COGS, so 100% margin)
    const totalGrossProfit = grossProfit + revenueMetrics.customRevenue;
    
    // Calculate margin using standardized function
    const marginDollars = calculateMargin(totalGrossProfit, expenses.shippingProfit, expenses);
    const marginPercent = totalRevenue > 0 ? (marginDollars / totalRevenue) * 100 : 0;
    const grossProfitPercent = totalRevenue > 0 ? (totalGrossProfit / totalRevenue) * 100 : 0;
    
    // Calculate net profit using standardized function
    const netProfit = calculateNetProfit(marginDollars, adSpend);
    const netProfitPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
    
    // ROI calculations
    // ROI = (Net Profit / Ad Spend) * 100 - Standard ROI formula measuring return on advertising investment
    const roi = adSpend > 0 ? (netProfit / adSpend) * 100 : 0;
    // ROAS = Revenue / Ad Spend - Return on Ad Spend (how much revenue per dollar spent)
    const roas = adSpend > 0 ? totalRevenue / adSpend : 0;

    // Validation checks - ensure calculations are mathematically correct
    const validationErrors: string[] = [];
    
    // Revenue must be >= gross profit (gross profit = revenue - COGS, so it's always <= revenue)
    if (totalRevenue < totalGrossProfit - 0.01) {
      validationErrors.push(
        `Invalid calculation: totalRevenue (${totalRevenue}) < totalGrossProfit (${totalGrossProfit}). Revenue must always be >= gross profit.`
      );
    }
    
    // Gross profit should equal revenue - COGS (for regular orders)
    const expectedGrossProfit = revenue - cogs;
    if (Math.abs(grossProfit - expectedGrossProfit) > 0.01) {
      validationErrors.push(
        `Invalid calculation: grossProfit (${grossProfit}) != revenue (${revenue}) - cogs (${cogs}) = ${expectedGrossProfit}. Difference: ${Math.abs(grossProfit - expectedGrossProfit)}`
      );
    }
    
    // Margin should be <= gross profit + shipping profit (unless expenses are negative, which shouldn't happen)
    const maxPossibleMargin = totalGrossProfit + expenses.shippingProfit;
    if (marginDollars > maxPossibleMargin + 0.01) {
      validationErrors.push(
        `Invalid calculation: marginDollars (${marginDollars}) > maxPossibleMargin (${maxPossibleMargin}). Margin cannot exceed gross profit + shipping profit.`
      );
    }
    
    // Net profit should be <= margin (ad spend reduces margin)
    if (netProfit > marginDollars + 0.01) {
      validationErrors.push(
        `Invalid calculation: netProfit (${netProfit}) > marginDollars (${marginDollars}). Net profit cannot exceed margin.`
      );
    }
    
    // If validation errors exist, log them but don't fail the request
    // This helps identify calculation issues in production
    if (validationErrors.length > 0) {
      console.error('Profitability calculation validation errors:', validationErrors);
      // Still return data, but log the errors for debugging
    }

    // Check if COGS data might be missing (COGS = 0 when there's revenue = suspicious)
    const cogsDataMissing = totalRevenue > 0 && cogs === 0;
    if (cogsDataMissing) {
      console.warn('COGS data appears to be missing: revenue exists but COGS is 0. Margin calculations may be inaccurate.');
    }

    return NextResponse.json({
      success: true,
      data: {
        revenue,
        customOrdersRevenue: revenueMetrics.customRevenue,
        totalRevenue,
        cogs,
        grossProfit: totalGrossProfit,
        grossProfitPercent,
        platformFees: expenses.platformFees,
        paymentProcessingFees: expenses.paymentProcessingFees,
        monthlyOperationalCosts: expenses.monthlyOperationalCosts,
        infrastructureCosts: expenses.infrastructureCosts,
        marginDollars,
        marginPercent,
        shippingCost: expenses.shippingCost,
        returnCost: expenses.returnCost,
        totalShippingCosts: expenses.shippingCost + expenses.returnCost,
        shippingRevenue: expenses.shippingRevenue,
        shippingProfit: expenses.shippingProfit,
        shippingProfitPercent: expenses.shippingRevenue > 0 ? (expenses.shippingProfit / expenses.shippingRevenue) * 100 : 0,
        tax: expenses.tax,
        discount: expenses.discount,
        netRevenue: totalRevenue - expenses.tax - expenses.discount,
        adSpend,
        netProfit,
        netProfitPercent,
        roi,
        roas,
        // Flag to indicate COGS data is missing
        cogsDataMissing,
        // Include validation warnings in development
        ...(process.env.NODE_ENV === 'development' && validationErrors.length > 0
          ? { _validationWarnings: validationErrors }
          : {}),
      },
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch (error) {
    console.error('Error fetching profitability metrics:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch profitability metrics',
      },
      { status: 500 }
    );
  }
}

