'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/dashboard/DateRangePicker';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { format, subDays, startOfToday } from 'date-fns';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingCart,
  Package,
  Truck,
  Target,
  BarChart3,
  AlertCircle,
  CheckCircle,
} from 'lucide-react';
import type { APIResponse, Store } from '@/lib/types';

interface BalanceSheetData {
  revenue: {
    productRevenue: number;
    customOrdersRevenue: number;
    totalRevenue: number;
    tax: number;
    discount: number;
    netRevenue: number;
  };
  costs: {
    cogs: number;
    shippingCost: number;
    adSpend: number;
    totalCosts: number;
  };
  profit: {
    grossProfit: number;
    grossProfitPercent: number;
    marginDollars: number;
    marginPercent: number;
    netProfit: number;
    netProfitPercent: number;
  };
  roi: {
    roi: number;
    roas: number;
    profitMarginAfterAds: number;
    breakEvenRevenue: number;
    revenueAboveBreakEven: number;
  };
  adSpendByStore: Array<{
    storeId: number;
    storeName: string;
    storeCode: string;
    spend: number;
    revenue: number;
  }>;
}

async function fetchBalanceSheet(
  from: string,
  to: string,
  storeId?: number
): Promise<BalanceSheetData> {
  const params = new URLSearchParams({ from, to });
  if (storeId) params.set('storeId', storeId.toString());

  const response = await fetch(`/api/metrics/balance-sheet?${params.toString()}`);
  const result: APIResponse<BalanceSheetData> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch balance sheet');
  }
  return result.data;
}

async function fetchStores(): Promise<Store[]> {
  const response = await fetch('/api/stores');
  const result: APIResponse<Store[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch stores');
  }
  return result.data;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(value);
}

function formatPercent(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

export function BalanceSheetClient() {
  const today = startOfToday();
  const [dateRange, setDateRange] = useState({
    from: subDays(today, 30),
    to: today,
  });
  const [selectedStoreId, setSelectedStoreId] = useState<number | ''>('');

  const { data: stores } = useQuery({
    queryKey: ['stores'],
    queryFn: fetchStores,
  });

  const { data: balanceSheet, isLoading } = useQuery({
    queryKey: [
      'balance-sheet',
      format(dateRange.from, 'yyyy-MM-dd'),
      format(dateRange.to, 'yyyy-MM-dd'),
      selectedStoreId,
    ],
    queryFn: () =>
      fetchBalanceSheet(
        format(dateRange.from, 'yyyy-MM-dd'),
        format(dateRange.to, 'yyyy-MM-dd'),
        selectedStoreId ? Number(selectedStoreId) : undefined
      ),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!balanceSheet) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">No data available</div>
      </div>
    );
  }

  const { revenue, costs, profit, roi, adSpendByStore } = balanceSheet;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <BarChart3 className="h-8 w-8" />
            Balance Sheet & ROI
          </h1>
          <p className="text-muted-foreground mt-1">
            Comprehensive financial overview with true ROI calculations
          </p>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="block text-sm font-medium mb-1">Store (Optional)</label>
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value ? parseInt(e.target.value) : '')}
                className="w-full px-3 py-2 border rounded-md bg-background"
              >
                <option value="">All Stores</option>
                {stores?.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name} ({store.platform})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1">Date Range</label>
              <DateRangePicker
                from={dateRange.from}
                to={dateRange.to}
                onFromChange={(from) => setDateRange({ ...dateRange, from })}
                onToChange={(to) => setDateRange({ ...dateRange, to })}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ROI Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Target className="h-4 w-4" />
              ROI
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatPercent(roi.roi)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Return on Investment
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              ROAS
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {roi.roas > 0 ? `${roi.roas.toFixed(2)}x` : 'N/A'}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Return on Ad Spend
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Net Profit
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${profit.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {formatCurrency(profit.netProfit)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {formatPercent(profit.netProfitPercent)} margin
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              Ad Spend
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(costs.adSpend)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {costs.adSpend > 0
                ? `${((costs.adSpend / revenue.totalRevenue) * 100).toFixed(1)}% of revenue`
                : 'No ad spend'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Revenue Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Product Revenue</span>
              <span className="font-medium">{formatCurrency(revenue.productRevenue)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Custom Orders Revenue</span>
              <span className="font-medium">{formatCurrency(revenue.customOrdersRevenue)}</span>
            </div>
            <div className="flex justify-between items-center border-t pt-2">
              <span className="font-medium">Total Revenue</span>
              <span className="text-lg font-bold">{formatCurrency(revenue.totalRevenue)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Tax</span>
              <span className="text-sm">-{formatCurrency(revenue.tax)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Discounts</span>
              <span className="text-sm">-{formatCurrency(revenue.discount)}</span>
            </div>
            <div className="flex justify-between items-center border-t pt-2">
              <span className="font-medium">Net Revenue</span>
              <span className="text-lg font-semibold">{formatCurrency(revenue.netRevenue)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Costs Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Costs Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground flex items-center gap-2">
                <Package className="h-4 w-4" />
                Cost of Goods Sold (COGS)
              </span>
              <span className="font-medium">{formatCurrency(costs.cogs)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground flex items-center gap-2">
                <Truck className="h-4 w-4" />
                Shipping Costs
              </span>
              <span className="font-medium">{formatCurrency(costs.shippingCost)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground flex items-center gap-2">
                <Target className="h-4 w-4" />
                Ad Spend
              </span>
              <span className="font-medium">{formatCurrency(costs.adSpend)}</span>
            </div>
            <div className="flex justify-between items-center border-t pt-2">
              <span className="font-medium">Total Costs</span>
              <span className="text-lg font-bold">{formatCurrency(costs.totalCosts)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Profit & Loss */}
      <Card>
        <CardHeader>
          <CardTitle>Profit & Loss Statement</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Gross Profit</span>
              <div className="text-right">
                <div className="font-medium">{formatCurrency(profit.grossProfit)}</div>
                <div className="text-xs text-muted-foreground">
                  {formatPercent(profit.grossProfitPercent)} margin
                </div>
              </div>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Margin (incl. shipping profit)</span>
              <div className="text-right">
                <div className="font-medium">{formatCurrency(profit.marginDollars)}</div>
                <div className="text-xs text-muted-foreground">
                  {formatPercent(profit.marginPercent)} margin
                </div>
              </div>
            </div>
            <div className="flex justify-between items-center border-t pt-2">
              <span className="text-sm text-muted-foreground">Less: Ad Spend</span>
              <span className="text-sm">-{formatCurrency(costs.adSpend)}</span>
            </div>
            <div className="flex justify-between items-center border-t pt-2">
              <span className="font-semibold">Net Profit (After Ad Spend)</span>
              <div className="text-right">
                <div
                  className={`text-lg font-bold ${profit.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}
                >
                  {formatCurrency(profit.netProfit)}
                </div>
                <div className="text-xs text-muted-foreground">
                  {formatPercent(profit.netProfitPercent)} margin
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ROI Analysis */}
      <Card>
        <CardHeader>
          <CardTitle>ROI Analysis</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Return on Investment (ROI)</span>
              <Badge variant={roi.roi >= 0 ? 'default' : 'destructive'}>
                {formatPercent(roi.roi)}
              </Badge>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Return on Ad Spend (ROAS)</span>
              <Badge variant={roi.roas >= 1 ? 'default' : 'destructive'}>
                {roi.roas > 0 ? `${roi.roas.toFixed(2)}x` : 'N/A'}
              </Badge>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Profit Margin After Ads</span>
              <Badge variant={roi.profitMarginAfterAds >= 0 ? 'default' : 'destructive'}>
                {formatPercent(roi.profitMarginAfterAds)}
              </Badge>
            </div>
            {costs.adSpend > 0 && (
              <>
                <div className="border-t pt-4 mt-4">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-medium">Break-Even Analysis</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">Break-Even Revenue</span>
                    <span className="text-sm">{formatCurrency(roi.breakEvenRevenue)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">Revenue Above Break-Even</span>
                    <span
                      className={`text-sm font-medium ${roi.revenueAboveBreakEven >= 0 ? 'text-green-600' : 'text-red-600'}`}
                    >
                      {formatCurrency(roi.revenueAboveBreakEven)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-4 p-3 rounded-lg bg-muted">
                  {roi.revenueAboveBreakEven >= 0 ? (
                    <CheckCircle className="h-5 w-5 text-green-600" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-red-600" />
                  )}
                  <span className="text-sm">
                    {roi.revenueAboveBreakEven >= 0
                      ? 'Revenue exceeds break-even point'
                      : 'Revenue below break-even point'}
                  </span>
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Ad Spend by Store */}
      {adSpendByStore && adSpendByStore.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Ad Spend by Store</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {adSpendByStore.map((store) => {
                const storeROAS = store.spend > 0 ? store.revenue / store.spend : 0;
                return (
                  <div
                    key={store.storeId}
                    className="flex items-center justify-between p-3 border rounded-lg"
                  >
                    <div>
                      <div className="font-medium">{store.storeName}</div>
                      <div className="text-xs text-muted-foreground">{store.storeCode}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-medium">{formatCurrency(store.spend)}</div>
                      <div className="text-xs text-muted-foreground">
                        Revenue: {formatCurrency(store.revenue)}
                      </div>
                      <div className="text-xs">
                        ROAS:{' '}
                        <Badge variant={storeROAS >= 1 ? 'default' : 'destructive'} className="ml-1">
                          {storeROAS > 0 ? `${storeROAS.toFixed(2)}x` : 'N/A'}
                        </Badge>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

