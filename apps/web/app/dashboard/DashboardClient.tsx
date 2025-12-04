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
import { TrendingUp, TrendingDown, DollarSign, Package, ShoppingCart, Percent, Truck, Receipt } from 'lucide-react';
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
  shippingRevenue: number;
  shippingProfit: number;
  shippingProfitPercent: number;
  tax: number;
  discount: number;
  netRevenue: number;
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

  // Enable polling for real-time updates
  usePolling({
    enabled: pollingEnabled,
    interval: 30000, // 30 seconds
    queryKeys: [
      ['summary', dateFrom, dateTo],
      ['profitability', dateFrom, dateTo],
      ['trends', dateFrom, dateTo],
      ['comparison', dateFrom, dateTo, compareFrom, compareTo],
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
                  <span className="text-muted-foreground">Actual Cost</span>
                  <span className="text-red-600">{formatCurrency(profitability.shippingCost)}</span>
                </div>
                <div className="pt-2 border-t">
                  <div className="flex justify-between font-semibold">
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
