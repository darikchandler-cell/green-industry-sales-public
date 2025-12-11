'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePolling } from '@/lib/hooks/usePolling';
import { PollingToggle } from '@/components/dashboard/PollingToggle';
import { HeroStats } from '@/components/dashboard/HeroStats';
import { DateRangePicker } from '@/components/dashboard/DateRangePicker';
import { RevenueChart } from '@/components/dashboard/RevenueChart';
import { ProfitabilityChart } from '@/components/dashboard/ProfitabilityChart';
import { PlatformComparisonChart } from '@/components/dashboard/PlatformComparisonChart';
import { ExpenseBreakdownChart } from '@/components/dashboard/ExpenseBreakdownChart';
import { QuickInsights } from '@/components/dashboard/QuickInsights';
import { AISummaryPanel } from '@/components/dashboard/AISummaryPanel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { format, subDays, startOfToday, subWeeks, subMonths, subYears } from 'date-fns';
import { TrendingUp, TrendingDown, DollarSign, Package, ShoppingCart, Percent, Truck, Receipt, Target, Megaphone, Building, BarChart3, AlertTriangle, ExternalLink, Sparkles, ArrowUp, ArrowDown, ChevronDown, ChevronUp } from 'lucide-react';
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
  paymentProcessingFees?: number;
  monthlyOperationalCosts?: number;
  infrastructureCosts?: number;
  adSpend: number;
  netProfit: number;
  netProfitPercent: number;
  roi: number;
  roas: number;
  // Warning flag
  cogsDataMissing?: boolean;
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
  try {
    const response = await fetch(`/api/metrics/summary?from=${from}&to=${to}`);
    if (!response.ok) {
      throw new Error(`Summary API error: ${response.status} ${response.statusText}`);
    }
    const result: APIResponse<SummaryData> = await response.json();
    if (!result.success || !result.data) {
      throw new Error(result.error || 'Failed to fetch summary');
    }
    return result.data;
  } catch (error) {
    console.error('Error fetching summary:', error);
    throw error;
  }
}

async function fetchProfitability(from: string, to: string): Promise<ProfitabilityData> {
  try {
    const response = await fetch(`/api/metrics/profitability?from=${from}&to=${to}`);
    if (!response.ok) {
      throw new Error(`Profitability API error: ${response.status} ${response.statusText}`);
    }
    const result: APIResponse<ProfitabilityData> = await response.json();
    if (!result.success || !result.data) {
      throw new Error(result.error || 'Failed to fetch profitability');
    }
    return result.data;
  } catch (error) {
    console.error('Error fetching profitability:', error);
    throw error;
  }
}

async function fetchTrends(from: string, to: string) {
  try {
    const response = await fetch(`/api/metrics/trends?from=${from}&to=${to}&granularity=day`);
    if (!response.ok) {
      console.error('Trends API error:', response.status, response.statusText);
      return [];
    }
    const result: APIResponse<TrendData[]> = await response.json();
    if (!result.success || !result.data) {
      console.warn('Trends API returned no data:', result.error);
      return [];
    }
    return result.data.map(t => ({
      date: t.period,
      revenue: t.revenue,
      regularRevenue: t.revenue - (t.grossProfit || 0),
      customRevenue: 0, // Will be added if available
      grossProfit: t.grossProfit,
    }));
  } catch (error) {
    console.error('Error fetching trends:', error);
    return [];
  }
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

async function fetchNegativeMargins(from: string, to: string): Promise<NegativeMarginData | null> {
  try {
    const response = await fetch(`/api/metrics/negative-margins?from=${from}&to=${to}`);
    const result: APIResponse<NegativeMarginData> = await response.json();
    if (!result.success || !result.data) {
      return null;
    }
    return result.data;
  } catch {
    return null;
  }
}

interface PlatformComparisonData {
  byPlatform: Array<{
    platform: string;
    revenue: number;
    orders: number;
    grossProfit?: number;
    marginPercent?: number;
  }>;
}

async function fetchPlatformComparison(from: string, to: string): Promise<PlatformComparisonData | null> {
  try {
    const response = await fetch(`/api/metrics/platform-comparison?from=${from}&to=${to}`);
    const result: APIResponse<PlatformComparisonData> = await response.json();
    if (!result.success || !result.data) {
      return null;
    }
    return result.data;
  } catch {
    return null;
  }
}

interface CustomerRetentionData {
  metrics: {
    totalCustomers: number;
    repeatCustomers: number;
    newCustomers: number;
    retentionRate: number;
  };
}

async function fetchCustomerRetention(from: string, to: string): Promise<CustomerRetentionData | null> {
  try {
    const response = await fetch(`/api/metrics/customer-retention?from=${from}&to=${to}`);
    const result: APIResponse<CustomerRetentionData> = await response.json();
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

// YoY Trend Indicator component
function TrendIndicator({ value, inverse = false }: { value?: number; inverse?: boolean }) {
  if (value === undefined || value === null || isNaN(value)) return null;
  
  const isPositive = inverse ? value < 0 : value > 0;
  const isNeutral = Math.abs(value) < 0.1;
  
  if (isNeutral) return null;
  
  const Icon = value > 0 ? ArrowUp : ArrowDown;
  const colorClass = isPositive ? 'text-emerald-500' : 'text-rose-500';
  const bgClass = isPositive ? 'bg-emerald-500/10' : 'bg-rose-500/10';
  
  return (
    <div 
      className={`flex items-center gap-0.5 text-[10px] font-semibold ${colorClass} ${bgClass} px-1.5 py-0.5 rounded-full`}
      title="vs. same period last year"
    >
      <Icon className="h-2.5 w-2.5" strokeWidth={3} />
      <span>{Math.abs(value).toFixed(1)}%</span>
    </div>
  );
}

export function DashboardClient() {
  const today = startOfToday();
  const defaultFrom = format(subDays(today, 30), 'yyyy-MM-dd');
  const defaultTo = format(today, 'yyyy-MM-dd');

  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);
  const [pollingEnabled, setPollingEnabled] = useState(true);
  const [showDetailedBreakdown, setShowDetailedBreakdown] = useState(false);
  
  // AI Summary state
  const [showAISummary, setShowAISummary] = useState(false);
  const [aiSummaryLoading, setAISummaryLoading] = useState(false);
  const [aiSummaryError, setAISummaryError] = useState<string | null>(null);
  const [aiSummaryData, setAISummaryData] = useState<{
    period: { from: string; to: string };
    whatHappened: string;
    keyChanges: string;
    opportunities: string;
    recommendations: string;
  } | null>(null);

  // Calculate comparison period (previous period)
  const fromDate = new Date(dateFrom);
  const toDate = new Date(dateTo);
  
  // Validate dates
  const isValidDateRange = !isNaN(fromDate.getTime()) && !isNaN(toDate.getTime()) && toDate >= fromDate;
  const daysDiff = isValidDateRange 
    ? Math.max(1, Math.ceil((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24)))
    : 1;
  
  const compareToDate = isValidDateRange ? subDays(fromDate, 1) : subDays(today, 1);
  const compareFromDate = isValidDateRange ? subDays(compareToDate, daysDiff - 1) : subDays(compareToDate, daysDiff);
  const compareFrom = format(compareFromDate, 'yyyy-MM-dd');
  const compareTo = format(compareToDate, 'yyyy-MM-dd');

  // Year-over-year comparison dates (same date range from last year)
  const yoyFromDate = isValidDateRange ? subYears(fromDate, 1) : subYears(today, 1);
  const yoyToDate = isValidDateRange ? subYears(toDate, 1) : subYears(today, 1);
  const yoyFrom = format(yoyFromDate, 'yyyy-MM-dd');
  const yoyTo = format(yoyToDate, 'yyyy-MM-dd');

  // Always fetch fresh data from database (no caching to ensure accuracy)
  const { data: summary, isLoading: summaryLoading, error: summaryError } = useQuery({
    queryKey: ['summary', dateFrom, dateTo],
    queryFn: () => fetchSummary(dateFrom, dateTo),
    enabled: isValidDateRange && !!dateFrom && !!dateTo,
    staleTime: 0, // Always consider data stale
    gcTime: 0,    // Don't cache data
    retry: 2,
    retryDelay: 1000,
  });

  const { data: profitability, isLoading: profitabilityLoading, error: profitabilityError } = useQuery({
    queryKey: ['profitability', dateFrom, dateTo],
    queryFn: () => fetchProfitability(dateFrom, dateTo),
    enabled: isValidDateRange && !!dateFrom && !!dateTo,
    staleTime: 0, // Always consider data stale
    gcTime: 0,    // Don't cache data
    retry: 2,
    retryDelay: 1000,
  });

  const { data: trends, isLoading: trendsLoading, error: trendsError } = useQuery({
    queryKey: ['trends', dateFrom, dateTo],
    queryFn: () => fetchTrends(dateFrom, dateTo),
    enabled: isValidDateRange && !!dateFrom && !!dateTo,
    staleTime: 0, // Always consider data stale
    gcTime: 0,    // Don't cache data
    retry: 2,
    retryDelay: 1000,
  });

  const { data: comparison, error: comparisonError } = useQuery({
    queryKey: ['comparison', dateFrom, dateTo, compareFrom, compareTo],
    queryFn: () => fetchComparison(dateFrom, dateTo, compareFrom, compareTo),
    enabled: isValidDateRange && !!dateFrom && !!dateTo && !!compareFrom && !!compareTo && daysDiff > 0,
    staleTime: 0, // Always consider data stale
    gcTime: 0,    // Don't cache data
    retry: 1,
    retryDelay: 1000,
  });

  const { data: negativeMargins, error: negativeMarginsError } = useQuery({
    queryKey: ['negative-margins', dateFrom, dateTo],
    queryFn: () => fetchNegativeMargins(dateFrom, dateTo),
    enabled: isValidDateRange && !!dateFrom && !!dateTo,
    staleTime: 0, // Always consider data stale
    gcTime: 0,    // Don't cache data
    retry: 1,
    retryDelay: 1000,
  });

  const { data: platformComparison, isLoading: platformComparisonLoading, error: platformComparisonError } = useQuery({
    queryKey: ['platform-comparison', dateFrom, dateTo],
    queryFn: () => fetchPlatformComparison(dateFrom, dateTo),
    enabled: isValidDateRange && !!dateFrom && !!dateTo,
    staleTime: 0, // Always consider data stale
    gcTime: 0,    // Don't cache data
    retry: 1,
    retryDelay: 1000,
  });

  const { data: customerRetention, isLoading: customerRetentionLoading, error: customerRetentionError } = useQuery({
    queryKey: ['customer-retention', dateFrom, dateTo],
    queryFn: () => fetchCustomerRetention(dateFrom, dateTo),
    enabled: isValidDateRange && !!dateFrom && !!dateTo,
    staleTime: 0, // Always consider data stale
    gcTime: 0,    // Don't cache data
    retry: 1,
    retryDelay: 1000,
  });

  const { data: comparisonTrends, isLoading: comparisonTrendsLoading, error: comparisonTrendsError } = useQuery({
    queryKey: ['trends', compareFrom, compareTo],
    queryFn: () => fetchTrends(compareFrom, compareTo),
    enabled: isValidDateRange && !!compareFrom && !!compareTo && daysDiff > 0,
    staleTime: 0, // Always consider data stale
    gcTime: 0,    // Don't cache data
    retry: 1,
    retryDelay: 1000,
  });

  // Year-over-year data for trend indicators
  const { data: yoySummary } = useQuery({
    queryKey: ['summary-yoy', yoyFrom, yoyTo],
    queryFn: () => fetchSummary(yoyFrom, yoyTo),
    enabled: isValidDateRange && !!yoyFrom && !!yoyTo,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
    retryDelay: 1000,
  });

  const { data: yoyProfitability } = useQuery({
    queryKey: ['profitability-yoy', yoyFrom, yoyTo],
    queryFn: () => fetchProfitability(yoyFrom, yoyTo),
    enabled: isValidDateRange && !!yoyFrom && !!yoyTo,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
    retryDelay: 1000,
  });

  const { data: yoyCustomerRetention } = useQuery({
    queryKey: ['customer-retention-yoy', yoyFrom, yoyTo],
    queryFn: () => fetchCustomerRetention(yoyFrom, yoyTo),
    enabled: isValidDateRange && !!yoyFrom && !!yoyTo,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
    retryDelay: 1000,
  });

  // Optimized polling: Only poll if data is stale (60 seconds)
  // This reduces unnecessary API calls while still keeping data fresh
  usePolling({
    enabled: pollingEnabled,
    interval: 60000, // 60 seconds (reduced from 30s to match staleTime)
    queryKeys: [
      ['summary', dateFrom, dateTo],
      ['profitability', dateFrom, dateTo],
      ['trends', dateFrom, dateTo],
      ['comparison', dateFrom, dateTo, compareFrom, compareTo],
      ['negative-margins', dateFrom, dateTo],
      ['platform-comparison', dateFrom, dateTo],
      ['customer-retention', dateFrom, dateTo],
      ['trends', compareFrom, compareTo],
    ],
  });

  // Fetch AI Summary
  const fetchAISummary = async () => {
    setAISummaryLoading(true);
    setAISummaryError(null);
    try {
      const response = await fetch(`/api/ai/summary?from=${dateFrom}&to=${dateTo}`);
      const result = await response.json();
      if (!result.success) {
        throw new Error(result.error || 'Failed to generate summary');
      }
      setAISummaryData(result.data);
    } catch (error) {
      setAISummaryError(error instanceof Error ? error.message : 'Failed to generate summary');
    } finally {
      setAISummaryLoading(false);
    }
  };

  const handleAISummaryClick = () => {
    if (!showAISummary) {
      setShowAISummary(true);
      fetchAISummary();
    } else {
      setShowAISummary(false);
    }
  };

  const handleAISummaryClose = () => {
    setShowAISummary(false);
    setAISummaryData(null);
    setAISummaryError(null);
  };

  // Calculate executive insights
  const revenueGrowth = comparison?.changes?.revenue?.percent;
  const profitGrowth = comparison?.changes?.grossProfit?.percent;
  const orderGrowth = comparison?.changes?.orders?.percent;
  const businessHealthScore = profitability && summary ? 
    Math.min(100, Math.max(0, 
      (profitability.netProfitPercent > 0 ? 30 : 0) +
      (revenueGrowth && revenueGrowth > 0 ? 30 : revenueGrowth && revenueGrowth > -10 ? 15 : 0) +
      (orderGrowth && orderGrowth > 0 ? 20 : orderGrowth && orderGrowth > -5 ? 10 : 0) +
      (profitability.marginPercent > 20 ? 20 : profitability.marginPercent > 10 ? 10 : 0)
    )) : undefined;
  // Calculate revenue per order using same API for both numerator and denominator
  // Use profitability API for both to ensure consistency
  const revenuePerOrder = profitability && summary && summary.orders > 0 ? 
    profitability.totalRevenue / summary.orders : undefined;
  
  const totalExpenses = profitability ? 
    profitability.cogs + profitability.shippingCost + profitability.platformFees + 
    (profitability.paymentProcessingFees ?? 0) + (profitability.monthlyOperationalCosts ?? 0) + profitability.adSpend : undefined;
  const expenseRatio = profitability && profitability.totalRevenue > 0 && totalExpenses ?
    (totalExpenses / profitability.totalRevenue) * 100 : undefined;
  
  const daysInPeriod = daysDiff || 1;
  const ordersPerDay = summary && summary.orders ? summary.orders / daysInPeriod : undefined;
  
  // Return rate = (Return Cost / Total Revenue) * 100
  // If returnCost is 0 or undefined, return rate is 0, not undefined
  const returnRate = profitability && summary && summary.orders > 0 && profitability.totalRevenue > 0 ?
    ((profitability.returnCost ?? 0) / profitability.totalRevenue) * 100 : 0;
  
  const customerAcquisitionCost = profitability && customerRetention && customerRetention.metrics.newCustomers > 0 ?
    profitability.adSpend / customerRetention.metrics.newCustomers : undefined;

  // Calculate year-over-year trends (percentage change)
  const calcYoYChange = (current?: number, prior?: number): number | undefined => {
    if (current === undefined || prior === undefined) return undefined;
    if (prior === 0) return current > 0 ? 100 : 0;
    return ((current - prior) / Math.abs(prior)) * 100;
  };

  const currentRevenue = profitability?.totalRevenue || summary?.revenue;
  const priorRevenue = yoyProfitability?.totalRevenue || yoySummary?.revenue;
  
  const currentProfit = profitability?.grossProfit || summary?.grossProfit;
  const priorProfit = yoyProfitability?.grossProfit || yoySummary?.grossProfit;
  
  const yoyRevenuePerOrder = yoyProfitability && yoySummary && yoySummary.orders > 0 
    ? yoyProfitability.totalRevenue / yoySummary.orders 
    : undefined;

  const yoyTrends = {
    revenue: calcYoYChange(currentRevenue, priorRevenue),
    profit: calcYoYChange(currentProfit, priorProfit),
    netProfit: calcYoYChange(profitability?.netProfit, yoyProfitability?.netProfit),
    unitsSold: calcYoYChange(summary?.unitsSold, yoySummary?.unitsSold),
    orders: calcYoYChange(summary?.orders, yoySummary?.orders),
    avgOrderValue: calcYoYChange(revenuePerOrder, yoyRevenuePerOrder),
    marginPercent: calcYoYChange(profitability?.marginPercent, yoyProfitability?.marginPercent),
    customerCount: calcYoYChange(customerRetention?.metrics.totalCustomers, yoyCustomerRetention?.metrics.totalCustomers),
    // Extended metrics for other dashboard cards
    grossMarginPercent: calcYoYChange(profitability?.grossProfitPercent, yoyProfitability?.grossProfitPercent),
    netMarginPercent: calcYoYChange(profitability?.marginPercent, yoyProfitability?.marginPercent),
    cogs: calcYoYChange(profitability?.cogs, yoyProfitability?.cogs),
    shippingProfit: calcYoYChange(profitability?.shippingProfit, yoyProfitability?.shippingProfit),
    shippingProfitPercent: calcYoYChange(profitability?.shippingProfitPercent, yoyProfitability?.shippingProfitPercent),
    adSpend: calcYoYChange(profitability?.adSpend, yoyProfitability?.adSpend),
    platformFees: calcYoYChange(profitability?.platformFees, yoyProfitability?.platformFees),
    roi: calcYoYChange(profitability?.roi, yoyProfitability?.roi),
    roas: calcYoYChange(profitability?.roas, yoyProfitability?.roas),
    netProfitPercent: calcYoYChange(profitability?.netProfitPercent, yoyProfitability?.netProfitPercent),
  };

  // Collect all errors
  const allErrors = [
    summaryError,
    profitabilityError,
    trendsError,
    comparisonError,
    negativeMarginsError,
    platformComparisonError,
    customerRetentionError,
    comparisonTrendsError,
  ].filter(Boolean) as Error[];

  return (
    <div className="space-y-6">
      {allErrors.length > 0 && (
        <Card className="border-red-200 bg-red-50 dark:bg-red-950/20">
          <CardHeader>
            <CardTitle className="text-red-800 dark:text-red-200 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Dashboard Data Loading Issues
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc list-inside space-y-1 text-sm text-red-700 dark:text-red-300">
              {allErrors.map((error, idx) => (
                <li key={idx}>{error.message || 'An unknown error occurred'}</li>
              ))}
            </ul>
            <p className="text-xs text-red-600 dark:text-red-400 mt-2">
              Some data may not be available. Please check your database connection and ensure all required tables and columns exist.
            </p>
          </CardContent>
        </Card>
      )}
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-[24px] font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            Insights
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={showAISummary ? 'default' : 'outline'}
            size="sm"
            onClick={handleAISummaryClick}
            className={`${showAISummary ? 'bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 border-0' : ''}`}
            disabled={aiSummaryLoading}
          >
            <Sparkles className={`h-4 w-4 ${aiSummaryLoading ? 'animate-pulse' : ''}`} />
          </Button>
          <PollingToggle
            enabled={pollingEnabled}
            onToggle={setPollingEnabled}
            interval={60}
          />
        </div>
      </div>

      <DateRangePicker
        from={dateFrom}
        to={dateTo}
        onChange={(from, to) => {
          setDateFrom(from);
          setDateTo(to);
        }}
      />

      {/* AI Summary Panel */}
      {showAISummary && (
        <AISummaryPanel
          data={aiSummaryData}
          loading={aiSummaryLoading}
          error={aiSummaryError}
          onClose={handleAISummaryClose}
          onRetry={fetchAISummary}
        />
      )}

      {/* Error Messages */}
      {(summaryError || profitabilityError || trendsError) && (
        <Card className="border-0 shadow-lg bg-gradient-to-br from-red-50 to-orange-50 dark:from-red-950/20 dark:to-orange-950/20 border-l-4 border-l-red-500">
          <CardContent className="py-4">
            <div className="flex items-center gap-4">
              <AlertTriangle className="h-6 w-6 text-red-600 dark:text-red-400" />
              <div>
                <h3 className="text-lg font-semibold text-red-800 dark:text-red-200">
                  Error Loading Data
                </h3>
                <p className="text-sm text-red-600 dark:text-red-400">
                  {summaryError && `Summary: ${(summaryError as Error).message} `}
                  {profitabilityError && `Profitability: ${(profitabilityError as Error).message} `}
                  {trendsError && `Trends: ${(trendsError as Error).message}`}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Please check your connection and try refreshing the page.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* COGS Data Missing Warning */}
      {profitability?.cogsDataMissing && (
        <Card className="border-amber-500/50 bg-amber-50 dark:bg-amber-950/30">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <div>
                <h3 className="font-semibold text-amber-800 dark:text-amber-200">
                  COGS Data Missing
                </h3>
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  Margin calculations may be inaccurate because no Cost of Goods Sold (COGS) data was found.
                  Upload COGS data to the SKU Catalog for accurate margin reporting.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Key Metrics - Hero Stats with Expandable Details */}
      <HeroStats
        revenue={profitability?.totalRevenue || summary?.revenue}
        grossProfit={profitability?.grossProfit || summary?.grossProfit}
        netProfit={profitability?.netProfit}
        netProfitPercent={profitability?.netProfitPercent}
        orders={summary?.orders}
        avgOrderValue={revenuePerOrder}
        unitsSold={summary?.unitsSold}
        marginPercent={profitability?.marginPercent}
        customerCount={customerRetention?.metrics.totalCustomers}
        returnRate={returnRate}
        negativeMargins={negativeMargins || undefined}
        cogs={profitability?.cogs}
        shippingProfit={profitability?.shippingProfit}
        adSpend={profitability?.adSpend}
        platformFees={profitability?.platformFees}
        roas={profitability?.roas}
        loading={summaryLoading || profitabilityLoading}
        yoyTrends={yoyTrends}
        priorPeriod={comparison?.prior}
      />

      {/* Revenue Trends */}
      <div className="space-y-4">
        <RevenueChart 
          data={trends || []} 
          comparisonData={comparisonTrends || []}
          loading={trendsLoading} 
        />
        
      </div>

      {/* Profitability & Platform Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        <ProfitabilityChart 
          data={trends && trends.length > 0 ? trends.map(t => {
            // Calculate net profit per period (approximate)
            const periodGrossProfit = t.grossProfit ?? 0;
            const periodNetProfit = profitability && profitability.totalRevenue > 0 && trends.length > 0
              ? (periodGrossProfit * ((profitability.netProfit ?? 0) / profitability.totalRevenue))
              : periodGrossProfit;
            
            // Use the aggregate margin % from profitability API directly
            // This is the correct margin that accounts for all expenses
            // (trends API doesn't have expense data, so we can't calculate per-period margin)
            const periodMarginPercent = profitability?.marginPercent ?? 0;
            
            return {
              date: t.date,
              revenue: t.revenue ?? 0,
              grossProfit: periodGrossProfit,
              netProfit: periodNetProfit,
              marginPercent: periodMarginPercent,
            };
          }) : []} 
          loading={trendsLoading || profitabilityLoading} 
        />
        {platformComparison && platformComparison.byPlatform && platformComparison.byPlatform.length > 0 && (
          <PlatformComparisonChart 
            data={platformComparison.byPlatform.map(p => ({
              platform: p.platform || 'unknown',
              revenue: p.revenue ?? 0,
              profit: p.grossProfit ?? 0,
              orders: p.orders ?? 0,
              marginPercent: p.marginPercent ?? 0,
            }))}
            loading={false}
          />
        )}
      </div>

      {/* Expense Breakdown */}
      {profitability && (
        <ExpenseBreakdownChart
          cogs={profitability.cogs}
          shippingCost={profitability.shippingCost}
          platformFees={profitability.platformFees}
          paymentProcessingFees={profitability.paymentProcessingFees ?? 0}
          adSpend={profitability.adSpend}
          operationalCosts={profitability.monthlyOperationalCosts ?? 0}
          infrastructureCosts={profitability.infrastructureCosts ?? 0}
          loading={profitabilityLoading}
        />
      )}

      {/* Quick Insights - Only unique metrics not shown elsewhere */}
      <QuickInsights
        businessHealthScore={businessHealthScore}
        ordersPerDay={ordersPerDay}
        totalExpenses={totalExpenses}
        expenseRatio={expenseRatio}
        customerAcquisitionCost={customerAcquisitionCost}
        newCustomers={customerRetention?.metrics.newCustomers}
        returningCustomers={customerRetention?.metrics.repeatCustomers}
        loading={summaryLoading || profitabilityLoading}
      />

      {/* Detailed Financial Breakdown - Collapsible */}
      <div className="space-y-4">
        <Button
          variant="ghost"
          onClick={() => setShowDetailedBreakdown(!showDetailedBreakdown)}
          className="w-full flex items-center justify-center gap-2 text-muted-foreground hover:text-foreground py-2 border border-dashed border-muted-foreground/30 hover:border-muted-foreground/50 rounded-lg"
        >
          {showDetailedBreakdown ? (
            <>
              <ChevronUp className="h-4 w-4" />
              Hide Detailed Breakdown
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4" />
              Show Detailed Breakdown
            </>
          )}
        </Button>

        {showDetailedBreakdown && (
          <div className="grid gap-4 md:grid-cols-2 animate-in fade-in slide-in-from-top-2 duration-300">
              <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
                <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-emerald-500/5 opacity-30 pointer-events-none" />
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Receipt className="h-4 w-4" />
                    Revenue Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent>
                {profitability ? (
                  <div className="space-y-2 text-sm">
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
                    <div className="pt-2 border-t mt-2">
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

            <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
              <div className="absolute inset-0 bg-gradient-to-br from-teal-500/5 to-cyan-500/5 opacity-30 pointer-events-none" />
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Truck className="h-4 w-4" />
                  Shipping Analysis
                </CardTitle>
              </CardHeader>
              <CardContent>
                {profitability ? (
                  <div className="space-y-2 text-sm">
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
                    <div className="pt-2 border-t mt-2">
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
                      <div className="text-xs text-muted-foreground mt-1">
                        {(profitability.shippingProfitPercent ?? 0).toFixed(1)}% margin
                      </div>
                    </div>
                  </div>
                ) : (
                  <Skeleton className="h-32 w-full" />
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
