'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePolling } from '@/lib/hooks/usePolling';
import { PollingToggle } from '@/components/dashboard/PollingToggle';
import { StatsCards } from '@/components/dashboard/StatsCards';
import { DateRangePicker } from '@/components/dashboard/DateRangePicker';
import { RevenueChart } from '@/components/dashboard/RevenueChart';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { format, subDays, startOfToday, subWeeks, subMonths, subYears } from 'date-fns';
import { TrendingUp, TrendingDown, DollarSign, Package, ShoppingCart, Percent, Truck, Receipt, Target, Megaphone, Building, BarChart3, AlertTriangle, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import type { APIResponse } from '@/lib/types';

interface SummaryData {
  revenue: number;
  grossProfit: number;
  unitsSold: number;
  orders: number;
  regularOrders: number;
  customOrders: number;
  regularRevenue: number;
  customRevenue: number;
}

interface ProfitabilityData {
  revenue: number;
  customOrdersRevenue: number;
  totalRevenue: number;
  cogs: number;
  grossProfit: number;
  grossProfitPercent: number;
  marginDollars: number;
  marginPercent: number;
  shippingCost: number;
  returnCost?: number;
  totalShippingCosts?: number;
  shippingRevenue: number;
  shippingProfit: number;
  shippingProfitPercent: number;
  tax: number;
  discount: number;
  netRevenue: number;
  // Additional metrics
  platformFees: number;
  adSpend: number;
  netProfit: number;
  netProfitPercent: number;
  roi: number;
  roas: number;
}

interface TrendData {
  period: string;
  revenue: number;
  orders: number;
  unitsSold: number;
  grossProfit: number;
}

interface ComparisonData {
  current: {
    revenue: number;
    orders: number;
    unitsSold: number;
    grossProfit: number;
  };
  prior: {
    revenue: number;
    orders: number;
    unitsSold: number;
    grossProfit: number;
  };
  changes: {
    revenue: { change: number; percent: number };
    orders: { change: number; percent: number };
    unitsSold: { change: number; percent: number };
    grossProfit: { change: number; percent: number };
  };
}

interface NegativeMarginData {
  count: number;
  totalNegativeMargin: number;
  orders: Array<{
    id: number;
    orderNumber: string | null;
    platform: string;
    totalGross: number;
    netMargin: number;
    placedAt: Date;
  }>;
}

async function fetchSummary(from: string, to: string): Promise<SummaryData> {
  const response = await fetch(`/api/metrics/summary?from=${from}&to=${to}`);
  const result: APIResponse<SummaryData> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch summary');
  }
  return result.data;
}

async function fetchProfitability(from: string, to: string): Promise<ProfitabilityData> {
  const response = await fetch(`/api/metrics/profitability?from=${from}&to=${to}`);
  const result: APIResponse<ProfitabilityData> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch profitability');
  }
  return result.data;
}

async function fetchTrends(from: string, to: string) {
  const response = await fetch(`/api/metrics/trends?from=${from}&to=${to}&granularity=day`);
  const result: APIResponse<TrendData[]> = await response.json();
  if (!result.success || !result.data) {
    return [];
  }
  return result.data.map(t => ({
    date: t.period,
    revenue: t.revenue,
    regularRevenue: t.revenue - (t.grossProfit || 0),
    customRevenue: 0, // Will be added if available
  }));
}

async function fetchComparison(
  from: string,
  to: string,
  compareFrom: string,
  compareTo: string
): Promise<ComparisonData | null> {
  try {
    const response = await fetch(
      `/api/metrics/comparison?from=${from}&to=${to}&compareFrom=${compareFrom}&compareTo=${compareTo}`
    );
    const result: APIResponse<ComparisonData> = await response.json();
    if (!result.success || !result.data) {
      return null;
    }
    return result.data;
  } catch {
    return null;
  }
}

async function fetchNegativeMargins(): Promise<NegativeMarginData | null> {
  try {
    const response = await fetch('/api/metrics/negative-margins');
    const result: APIResponse<NegativeMarginData> = await response.json();
    if (!result.success || !result.data) {
      return null;
    }
    return result.data;
  } catch {
    return null;
  }
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

const formatNumber = (value: number) => {
  return new Intl.NumberFormat('en-US').format(value);
};

export function DashboardClient() {
  const today = startOfToday();
  const defaultFrom = format(subDays(today, 30), 'yyyy-MM-dd');
  const defaultTo = format(today, 'yyyy-MM-dd');

  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);
  const [pollingEnabled, setPollingEnabled] = useState(true);

  // Calculate comparison period (previous period)
  const fromDate = new Date(dateFrom);
  const toDate = new Date(dateTo);
  const daysDiff = Math.ceil((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24));
  const compareToDate = subDays(fromDate, 1);
  const compareFromDate = subDays(compareToDate, daysDiff);
  const compareFrom = format(compareFromDate, 'yyyy-MM-dd');
  const compareTo = format(compareToDate, 'yyyy-MM-dd');

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['summary', dateFrom, dateTo],
    queryFn: () => fetchSummary(dateFrom, dateTo),
  });

  const { data: profitability, isLoading: profitabilityLoading } = useQuery({
    queryKey: ['profitability', dateFrom, dateTo],
    queryFn: () => fetchProfitability(dateFrom, dateTo),
  });

  const { data: trends, isLoading: trendsLoading } = useQuery({
    queryKey: ['trends', dateFrom, dateTo],
    queryFn: () => fetchTrends(dateFrom, dateTo),
  });

  const { data: comparison } = useQuery({
    queryKey: ['comparison', dateFrom, dateTo, compareFrom, compareTo],
    queryFn: () => fetchComparison(dateFrom, dateTo, compareFrom, compareTo),
    enabled: !!dateFrom && !!dateTo,
  });

  const { data: negativeMargins } = useQuery({
    queryKey: ['negative-margins'],
    queryFn: fetchNegativeMargins,
  });

  // Enable polling for real-time updates
  usePolling({
    enabled: pollingEnabled,
    interval: 30000, // 30 seconds
    queryKeys: [
      ['summary', dateFrom, dateTo],
      ['profitability', dateFrom, dateTo],
      ['trends', dateFrom, dateTo],
      ['comparison', dateFrom, dateTo, compareFrom, compareTo],
      ['negative-margins'],
    ],
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            Business Intelligence Dashboard
          </h2>
          <p className="text-muted-foreground mt-1">
            Comprehensive sales, profit, and operational metrics
          </p>
        </div>
        <PollingToggle
          enabled={pollingEnabled}
          onToggle={setPollingEnabled}
          interval={30}
        />
      </div>

      <DateRangePicker
        from={dateFrom}
        to={dateTo}
        onChange={(from, to) => {
          setDateFrom(from);
          setDateTo(to);
        }}
      />

      {/* Key Metrics */}
      <StatsCards
        revenue={profitability?.totalRevenue || summary?.revenue}
        profit={profitability?.marginDollars || summary?.grossProfit}
        unitsSold={summary?.unitsSold}
        orders={summary?.orders}
        loading={summaryLoading || profitabilityLoading}
      />

      {/* Negative Margin Warning */}
      {negativeMargins && negativeMargins.count > 0 && (
        <Card className="border-0 shadow-lg bg-gradient-to-br from-red-50 to-orange-50 dark:from-red-950/20 dark:to-orange-950/20 border-l-4 border-l-red-500">
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-lg bg-red-100 dark:bg-red-900/30">
                  <AlertTriangle className="h-6 w-6 text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-red-800 dark:text-red-200">
                    {negativeMargins.count} Order{negativeMargins.count !== 1 ? 's' : ''} with Negative Margin
                  </h3>
                  <p className="text-sm text-red-600 dark:text-red-400">
                    Total loss: {formatCurrency(Math.abs(negativeMargins.totalNegativeMargin))}
                  </p>
                </div>
              </div>
              <Link href="/dashboard/orders?marginFilter=negative">
                <Button variant="outline" className="gap-2 border-red-300 text-red-700 hover:bg-red-100 dark:border-red-700 dark:text-red-300 dark:hover:bg-red-900/30">
                  View Orders
                  <ExternalLink className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Profitability Deep Dive */}
      {profitability && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="border-0 shadow-lg">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">Gross Margin</CardTitle>
              <div className="p-2 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500 bg-opacity-10">
                <Percent className="h-5 w-5 text-emerald-500" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">
                {profitability.grossProfitPercent.toFixed(1)}%
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {formatCurrency(profitability.grossProfit)} profit
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">Net Margin</CardTitle>
              <div className="p-2 rounded-lg bg-gradient-to-br from-green-500 to-emerald-500 bg-opacity-10">
                <TrendingUp className="h-5 w-5 text-green-500" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold bg-gradient-to-r from-green-500 to-emerald-500 bg-clip-text text-transparent">
                {profitability.marginPercent.toFixed(1)}%
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {formatCurrency(profitability.marginDollars)} after shipping
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">COGS</CardTitle>
              <div className="p-2 rounded-lg bg-gradient-to-br from-orange-500 to-red-500 bg-opacity-10">
                <Receipt className="h-5 w-5 text-orange-500" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold bg-gradient-to-r from-orange-500 to-red-500 bg-clip-text text-transparent">
                {formatCurrency(profitability.cogs)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                Cost of goods sold
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">Shipping Profit</CardTitle>
              <div className="p-2 rounded-lg bg-gradient-to-br from-teal-500 to-cyan-500 bg-opacity-10">
                <Truck className="h-5 w-5 text-teal-500" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold bg-gradient-to-r from-teal-500 to-cyan-500 bg-clip-text text-transparent">
                {formatCurrency(profitability.shippingProfit)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {profitability.shippingProfitPercent.toFixed(1)}% margin
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Net Profit & Performance Metrics */}
      {profitability && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="border-0 shadow-lg bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/20 dark:to-emerald-950/20">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">Net Profit</CardTitle>
              <div className="p-2 rounded-lg bg-gradient-to-br from-green-500 to-emerald-500">
                <DollarSign className="h-5 w-5 text-white" />
              </div>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${profitability.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {formatCurrency(profitability.netProfit)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {profitability.netProfitPercent.toFixed(1)}% of revenue (after all expenses)
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">Ad Spend</CardTitle>
              <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 bg-opacity-10">
                <Megaphone className="h-5 w-5 text-blue-500" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold bg-gradient-to-r from-blue-500 to-indigo-500 bg-clip-text text-transparent">
                {formatCurrency(profitability.adSpend)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {profitability.adSpend > 0 ? 'Google Ads spend' : 'No ad spend recorded'}
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">Platform Fees</CardTitle>
              <div className="p-2 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 bg-opacity-10">
                <Building className="h-5 w-5 text-purple-500" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold bg-gradient-to-r from-purple-500 to-pink-500 bg-clip-text text-transparent">
                {formatCurrency(profitability.platformFees)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                Walmart/Amazon fees (15%)
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">ROI / ROAS</CardTitle>
              <div className="p-2 rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 bg-opacity-10">
                <BarChart3 className="h-5 w-5 text-amber-500" />
              </div>
            </CardHeader>
            <CardContent>
              {profitability.adSpend > 0 ? (
                <>
                  <div className="text-2xl font-bold bg-gradient-to-r from-amber-500 to-orange-500 bg-clip-text text-transparent">
                    {profitability.roas.toFixed(2)}x ROAS
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {profitability.roi.toFixed(1)}% ROI
                  </div>
                </>
              ) : (
                <>
                  <div className="text-2xl font-bold text-muted-foreground">
                    N/A
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    No ad spend to calculate ROI
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Revenue Trends */}
      <div className="grid gap-4 md:grid-cols-2">
        <RevenueChart data={trends || []} loading={trendsLoading} />
        
        {/* Period Comparison */}
        <Card className="border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Period Comparison</CardTitle>
          </CardHeader>
          <CardContent>
            {comparison ? (
              <div className="space-y-4">
                {Object.entries(comparison.changes).map(([key, change]) => {
                  const isPositive = change.percent >= 0;
                  const Icon = isPositive ? TrendingUp : TrendingDown;
                  const label = key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1');
                  const isIntegerField = key === 'unitsSold' || key === 'orders';
                  const formatValue = isIntegerField ? formatNumber : formatCurrency;
                  
                  return (
                    <div key={key} className="flex justify-between items-center p-3 rounded-lg border">
                      <div>
                        <div className="font-medium">{label}</div>
                        <div className="text-sm text-muted-foreground">
                          {formatValue(comparison.current[key as keyof typeof comparison.current] as number)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`flex items-center gap-1 font-semibold ${isPositive ? 'text-emerald-600' : 'text-red-600'}`}>
                          <Icon className="h-4 w-4" />
                          {isPositive ? '+' : ''}{change.percent.toFixed(1)}%
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {isPositive ? '+' : ''}{formatValue(change.change)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">No comparison data available</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Financial Breakdown */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              Revenue Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            {profitability ? (
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Revenue</span>
                  <span className="font-semibold">{formatCurrency(profitability.totalRevenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Regular Orders</span>
                  <span>{formatCurrency(profitability.revenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Custom Orders</span>
                  <span>{formatCurrency(profitability.customOrdersRevenue)}</span>
                </div>
                <div className="pt-2 border-t">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Tax</span>
                    <span className="text-orange-600">{formatCurrency(profitability.tax)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Discounts</span>
                    <span className="text-red-600">{formatCurrency(profitability.discount)}</span>
                  </div>
                  <div className="flex justify-between mt-2 pt-2 border-t font-semibold">
                    <span>Net Revenue</span>
                    <span>{formatCurrency(profitability.netRevenue)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <Skeleton className="h-32 w-full" />
            )}
          </CardContent>
        </Card>

        <Card className="border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Truck className="h-5 w-5" />
              Shipping Analysis
            </CardTitle>
          </CardHeader>
          <CardContent>
            {profitability ? (
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Customer Paid</span>
                  <span className="font-semibold">{formatCurrency(profitability.shippingRevenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Outbound Cost</span>
                  <span className="text-red-600">{formatCurrency(profitability.shippingCost)}</span>
                </div>
                {profitability.returnCost && profitability.returnCost > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Return Cost</span>
                    <span className="text-red-600">{formatCurrency(profitability.returnCost)}</span>
                  </div>
                )}
                <div className="pt-2 border-t">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total Shipping Costs</span>
                    <span className="text-red-600 font-semibold">
                      {formatCurrency((profitability.shippingCost || 0) + (profitability.returnCost || 0))}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold mt-2">
                    <span>Shipping Profit</span>
                    <span className="text-emerald-600">{formatCurrency(profitability.shippingProfit)}</span>
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    {profitability.shippingProfitPercent.toFixed(1)}% margin
                  </div>
                </div>
              </div>
            ) : (
              <Skeleton className="h-32 w-full" />
            )}
          </CardContent>
        </Card>

        <Card className="border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Order Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {summary ? (
              <div className="space-y-4">
                <div className="flex justify-between items-center p-3 rounded-lg bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/20">
                  <span className="text-muted-foreground font-medium">Regular Orders</span>
                  <span className="font-bold text-lg bg-gradient-to-r from-green-500 to-emerald-500 bg-clip-text text-transparent">
                    {summary.regularOrders || 0}
                  </span>
                </div>
                <div className="flex justify-between items-center p-3 rounded-lg bg-gradient-to-r from-teal-500/10 to-cyan-500/10 border border-teal-500/20">
                  <span className="text-muted-foreground font-medium">Custom Orders</span>
                  <span className="font-bold text-lg bg-gradient-to-r from-teal-500 to-cyan-500 bg-clip-text text-transparent">
                    {summary.customOrders || 0}
                  </span>
                </div>
                <div className="pt-2 border-t">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total Orders</span>
                    <span className="font-semibold">{summary.orders || 0}</span>
                  </div>
                </div>
              </div>
            ) : (
              <Skeleton className="h-32 w-full" />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
