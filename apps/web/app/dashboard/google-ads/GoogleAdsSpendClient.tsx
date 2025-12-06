'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp, Calendar, DollarSign, MousePointerClick, Eye, Target } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import type { GoogleAdsSpend, Store } from '@/lib/types';
import { format, parseISO } from 'date-fns';
import { 
  ComposedChart, 
  Line, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer 
} from 'recharts';

interface APIResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

async function fetchAdSpend(params: {
  credentialId?: number;
  storeId?: number;
  from?: string;
  to?: string;
}): Promise<GoogleAdsSpend[]> {
  const searchParams = new URLSearchParams();
  if (params.credentialId) searchParams.set('credentialId', params.credentialId.toString());
  if (params.storeId) searchParams.set('storeId', params.storeId.toString());
  if (params.from) searchParams.set('from', params.from);
  if (params.to) searchParams.set('to', params.to);

  const response = await fetch(`/api/google-ads/spend?${searchParams.toString()}`);
  const result: APIResponse<GoogleAdsSpend[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch ad spend data');
  }
  return result.data;
}

async function fetchSalesTrends(params: {
  from: string;
  to: string;
  storeId?: number;
}): Promise<Array<{ period: string; revenue: number; orders: number }>> {
  const searchParams = new URLSearchParams();
  searchParams.set('from', params.from);
  searchParams.set('to', params.to);
  searchParams.set('granularity', 'day');
  if (params.storeId) searchParams.set('storeId', params.storeId.toString());

  const response = await fetch(`/api/metrics/trends?${searchParams.toString()}`);
  const result: APIResponse<Array<{ period: string; revenue: number; orders: number }>> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch sales trends');
  }
  return result.data;
}

async function fetchCredentials(): Promise<Array<{ id: number; name: string; code: string }>> {
  const response = await fetch('/api/credentials?providerType=google-ads');
  const result: APIResponse<Array<{ id: number; name: string; code: string }>> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch credentials');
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

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

export function GoogleAdsSpendClient() {
  const [selectedCredentialId, setSelectedCredentialId] = useState<number | ''>('');
  const [selectedStoreId, setSelectedStoreId] = useState<number | ''>('');
  const [dateRange, setDateRange] = useState<{ from: string; to: string }>({
    from: format(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
    to: format(new Date(), 'yyyy-MM-dd'),
  });

  const { data: credentials, isLoading: credentialsLoading } = useQuery({
    queryKey: ['google-ads-credentials'],
    queryFn: fetchCredentials,
  });

  const { data: stores, isLoading: storesLoading } = useQuery({
    queryKey: ['stores'],
    queryFn: fetchStores,
  });

  const { data: spendData, isLoading: spendLoading } = useQuery({
    queryKey: [
      'google-ads-spend',
      selectedCredentialId,
      selectedStoreId,
      dateRange.from,
      dateRange.to,
    ],
    queryFn: () =>
      fetchAdSpend({
        credentialId: selectedCredentialId ? Number(selectedCredentialId) : undefined,
        storeId: selectedStoreId ? Number(selectedStoreId) : undefined,
        from: dateRange.from,
        to: dateRange.to,
      }),
    enabled: true,
  });

  // Fetch sales trends to compare
  const { data: salesData, isLoading: salesLoading } = useQuery({
    queryKey: [
      'sales-trends',
      selectedStoreId,
      dateRange.from,
      dateRange.to,
    ],
    queryFn: () =>
      fetchSalesTrends({
        from: dateRange.from,
        to: dateRange.to,
        storeId: selectedStoreId ? Number(selectedStoreId) : undefined,
      }),
    enabled: true,
  });

  // Calculate totals
  const totals = spendData?.reduce(
    (acc, item) => ({
      spend: acc.spend + item.spend,
      impressions: acc.impressions + item.impressions,
      clicks: acc.clicks + item.clicks,
      conversions: acc.conversions + item.conversions,
    }),
    { spend: 0, impressions: 0, clicks: 0, conversions: 0 }
  ) || { spend: 0, impressions: 0, clicks: 0, conversions: 0 };

  const avgCostPerClick =
    totals.clicks > 0 ? totals.spend / totals.clicks : 0;
  const avgClickThroughRate =
    totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : 0;
  const avgConversionRate =
    totals.clicks > 0 ? (totals.conversions / totals.clicks) * 100 : 0;

  // Merge data for chart
  const chartData = (() => {
    const dataMap = new Map<string, { date: string; spend: number; revenue: number }>();
    
    // Initialize map with all dates in range? 
    // For simplicity, we'll just use the dates returned from APIs.
    
    spendData?.forEach(item => {
      const date = format(parseISO(item.date), 'yyyy-MM-dd');
      if (!dataMap.has(date)) {
        dataMap.set(date, { date, spend: 0, revenue: 0 });
      }
      dataMap.get(date)!.spend += item.spend;
    });

    salesData?.forEach(item => {
      const date = format(parseISO(item.period), 'yyyy-MM-dd');
      if (!dataMap.has(date)) {
        dataMap.set(date, { date, spend: 0, revenue: 0 });
      }
      dataMap.get(date)!.revenue += item.revenue;
    });

    return Array.from(dataMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  })();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[24px] font-bold flex items-center gap-2">
            <TrendingUp className="h-8 w-8" />
            Google Ads Spend Tracking
          </h1>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-lg p-4">
        <div className="grid gap-4 md:grid-cols-4">
          <div>
            <label className="block text-sm font-medium mb-1">Google Ads Account</label>
            <select
              value={selectedCredentialId}
              onChange={(e) => setSelectedCredentialId(e.target.value ? parseInt(e.target.value) : '')}
              className="w-full px-3 py-2 border rounded-md bg-background"
              disabled={credentialsLoading}
            >
              <option value="">All Accounts</option>
              {credentials?.map((cred) => (
                <option key={cred.id} value={cred.id}>
                  {cred.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Store</label>
            <select
              value={selectedStoreId}
              onChange={(e) => setSelectedStoreId(e.target.value ? parseInt(e.target.value) : '')}
              className="w-full px-3 py-2 border rounded-md bg-background"
              disabled={storesLoading}
            >
              <option value="">All Stores</option>
              {stores?.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name} ({store.platform})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">From Date</label>
            <input
              type="date"
              value={dateRange.from}
              onChange={(e) => setDateRange({ ...dateRange, from: e.target.value })}
              className="w-full px-3 py-2 border rounded-md bg-background"
              disabled={spendLoading || salesLoading}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">To Date</label>
            <input
              type="date"
              value={dateRange.to}
              onChange={(e) => setDateRange({ ...dateRange, to: e.target.value })}
              className="w-full px-3 py-2 border rounded-md bg-background"
              disabled={spendLoading || salesLoading}
            />
          </div>
        </div>
      </div>

      {/* Spend vs Revenue Chart */}
      <div className="bg-card border border-border rounded-lg p-6">
        <h2 className="text-lg font-semibold mb-4">Ad Spend vs. Revenue</h2>
        <div className="h-[400px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis 
                dataKey="date" 
                tickFormatter={(str) => format(parseISO(str), 'MMM dd')}
                className="text-xs"
              />
              <YAxis yAxisId="left" orientation="left" stroke="#8884d8" />
              <YAxis yAxisId="right" orientation="right" stroke="#82ca9d" />
              <Tooltip 
                formatter={(value: number) => formatCurrency(value)}
                labelFormatter={(label) => format(parseISO(label), 'MMM dd, yyyy')}
                contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
              />
              <Legend />
              <Bar yAxisId="left" dataKey="revenue" name="Revenue" fill="#82ca9d" radius={[4, 4, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="spend" name="Ad Spend" stroke="#8884d8" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium text-muted-foreground">Total Spend</div>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">{formatCurrency(totals.spend)}</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium text-muted-foreground">Impressions</div>
            <Eye className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">{formatNumber(totals.impressions)}</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium text-muted-foreground">Clicks</div>
            <MousePointerClick className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">{formatNumber(totals.clicks)}</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium text-muted-foreground">Conversions</div>
            <Target className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">{formatNumber(totals.conversions)}</div>
        </div>
      </div>

      {/* Average Metrics */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-sm font-medium text-muted-foreground mb-1">Avg. Cost Per Click</div>
          <div className="text-xl font-semibold">
            {avgCostPerClick > 0 ? formatCurrency(avgCostPerClick) : 'N/A'}
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-sm font-medium text-muted-foreground mb-1">Avg. Click-Through Rate</div>
          <div className="text-xl font-semibold">
            {avgClickThroughRate > 0 ? `${avgClickThroughRate.toFixed(2)}%` : 'N/A'}
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-sm font-medium text-muted-foreground mb-1">Avg. Conversion Rate</div>
          <div className="text-xl font-semibold">
            {avgConversionRate > 0 ? `${avgConversionRate.toFixed(2)}%` : 'N/A'}
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-card border border-border rounded-lg">
        <div className="p-4 border-b border-border">
          <h2 className="text-lg font-semibold">Daily Ad Spend</h2>
        </div>
        <div className="overflow-x-auto">
          {spendLoading ? (
            <LoadingSpinner centered={false} className="p-8" text="Loading data..." />
          ) : spendData && spendData.length > 0 ? (
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="p-3 text-left text-sm font-medium">Date</th>
                  <th className="p-3 text-left text-sm font-medium">Account</th>
                  <th className="p-3 text-left text-sm font-medium">Store</th>
                  <th className="p-3 text-left text-sm font-medium">Spend</th>
                  <th className="p-3 text-left text-sm font-medium">Impressions</th>
                  <th className="p-3 text-left text-sm font-medium">Clicks</th>
                  <th className="p-3 text-left text-sm font-medium">Conversions</th>
                  <th className="p-3 text-left text-sm font-medium">CPC</th>
                  <th className="p-3 text-left text-sm font-medium">CTR</th>
                  <th className="p-3 text-left text-sm font-medium">Conv. Rate</th>
                </tr>
              </thead>
              <tbody>
                {spendData.map((item) => (
                  <tr key={item.id} className="border-b border-border hover:bg-muted/50">
                    <td className="p-3 text-sm">
                      {format(new Date(item.date), 'MMM dd, yyyy')}
                    </td>
                    <td className="p-3 text-sm">{item.credentialName || 'N/A'}</td>
                    <td className="p-3 text-sm">{item.storeName || 'N/A'}</td>
                    <td className="p-3 text-sm text-left font-medium">
                      {formatCurrency(item.spend)}
                    </td>
                    <td className="p-3 text-sm text-left">{formatNumber(item.impressions)}</td>
                    <td className="p-3 text-sm text-left">{formatNumber(item.clicks)}</td>
                    <td className="p-3 text-sm text-left">{formatNumber(item.conversions)}</td>
                    <td className="p-3 text-sm text-left">
                      {item.costPerClick ? formatCurrency(item.costPerClick) : 'N/A'}
                    </td>
                    <td className="p-3 text-sm text-left">
                      {item.clickThroughRate ? `${item.clickThroughRate.toFixed(2)}%` : 'N/A'}
                    </td>
                    <td className="p-3 text-sm text-left">
                      {item.conversionRate ? `${item.conversionRate.toFixed(2)}%` : 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-8 text-center text-muted-foreground">
              No ad spend data found for the selected filters.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
