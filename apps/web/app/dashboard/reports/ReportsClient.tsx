'use client';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/dashboard/DateRangePicker';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Download, RefreshCw } from 'lucide-react';
import { format, subDays, startOfToday } from 'date-fns';
import { 
  TrendingDown, 
  TrendingUp, 
  CheckCircle, 
  XCircle, 
  Clock,
  Users,
  Store,
  Package,
  AlertCircle
} from 'lucide-react';
import type { APIResponse } from '@/lib/types';

interface RefundData {
  summary: {
    totalOrders: number;
    successfulOrders: number;
    successfulRevenue: number;
    refundedOrders: number;
    refundedRevenue: number;
    pendingOrders: number;
    pendingRevenue: number;
    refundRate: number;
    fulfillmentRate: number;
  };
  byStatus: Array<{
    status: string;
    orders: number;
    revenue: number;
  }>;
}

interface CustomerSegmentation {
  segments: Array<{
    segment: string;
    customerCount: number;
    totalRevenue: number;
    avgRevenue: number;
    totalOrders: number;
  }>;
  acquisition: Array<{
    month: string;
    newCustomers: number;
    firstOrderRevenue: number;
  }>;
  ltvDistribution: Array<{
    range: string;
    customerCount: number;
    totalRevenue: number;
  }>;
}

interface PlatformComparison {
  byPlatform: Array<{
    platform: string;
    stores: number;
    revenue: number;
    orders: number;
    unitsSold: number;
    avgOrderValue: number;
  }>;
  byStore: Array<{
    storeId: number;
    storeCode: string;
    storeName: string;
    platform: string;
    revenue: number;
    orders: number;
    unitsSold: number;
    grossProfit: number;
    marginPercent: number;
    avgOrderValue: number;
  }>;
}

interface CatalogData {
  catalog: Array<{
    sku: string;
    title: string | null;
    category: string | null;
    brand: string | null;
    totalRevenue: number;
    totalUnits: number;
    totalOrders: number;
    firstSale: Date | null;
    lastSale: Date | null;
    currentCogs: number | null;
    currentListPrice: number | null;
  }>;
  byCategory: Array<{
    category: string;
    skuCount: number;
    totalRevenue: number;
    totalUnits: number;
  }>;
  byBrand?: Array<{
    brand: string;
    skuCount: number;
    totalRevenue: number;
    totalUnits: number;
  }>;
  inactiveSkus: Array<{
    sku: string;
    title: string | null;
    category: string | null;
    brand: string | null;
  }>;
}

interface SyncStatus {
  health: {
    totalSyncs: number;
    successfulSyncs: number;
    failedSyncs: number;
    successRate: number;
    avgDurationSeconds: number;
  };
  recentSyncs: Array<{
    id: number;
    runType: string;
    startedAt: Date;
    finishedAt: Date | null;
    status: string;
    duration: number | null;
    details: any;
  }>;
  checkpoints: Array<{
    storeId: number;
    storeCode: string;
    storeName: string;
    platform: string;
    lastSyncedAt: Date;
    hoursSinceSync: number;
  }>;
}

async function fetchRefunds(from: string, to: string): Promise<RefundData> {
  const response = await fetch(`/api/metrics/refunds?from=${from}&to=${to}`);
  const result: APIResponse<RefundData> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch refund analysis');
  }
  return result.data;
}

async function fetchCustomerSegmentation(from?: string, to?: string): Promise<CustomerSegmentation> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const response = await fetch(`/api/metrics/customer-segmentation?${params}`);
  const result: APIResponse<CustomerSegmentation> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch customer segmentation');
  }
  return result.data;
}

async function fetchPlatformComparison(from: string, to: string): Promise<PlatformComparison> {
  const response = await fetch(`/api/metrics/platform-comparison?from=${from}&to=${to}`);
  const result: APIResponse<PlatformComparison> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch platform comparison');
  }
  return result.data;
}

async function fetchCatalog(): Promise<CatalogData> {
  const response = await fetch('/api/metrics/catalog?limit=50');
  const result: APIResponse<CatalogData> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch catalog');
  }
  return result.data;
}

async function fetchSyncStatus(): Promise<SyncStatus> {
  try {
    const response = await fetch('/api/metrics/sync-status');
    if (!response.ok) {
      // Don't throw for 5xx errors during polling - they're expected during active syncs
      if (response.status >= 500) {
        console.warn('Sync status API returned server error (this may be normal during active syncs)');
        // Return a minimal status object to prevent UI errors
        return {
          health: {
            totalSyncs: 0,
            successfulSyncs: 0,
            failedSyncs: 0,
            successRate: 0,
            avgDurationSeconds: 0,
          },
          recentSyncs: [],
          checkpoints: [],
        };
      }
      throw new Error(`HTTP ${response.status}: Failed to fetch sync status`);
    }
    const result: APIResponse<SyncStatus> = await response.json();
    if (!result.success || !result.data) {
      // For expected errors during sync, return empty status instead of throwing
      console.warn('Sync status fetch returned error (this may be normal during active syncs):', result.error);
      return {
        health: {
          totalSyncs: 0,
          successfulSyncs: 0,
          failedSyncs: 0,
          successRate: 0,
          avgDurationSeconds: 0,
        },
        recentSyncs: [],
        checkpoints: [],
      };
    }
    return result.data;
  } catch (error) {
    // For network errors or other unexpected issues, log but don't throw
    // This prevents error popups during polling
    console.warn('Sync status fetch failed (this may be normal during active syncs):', error);
    return {
      health: {
        totalSyncs: 0,
        successfulSyncs: 0,
        failedSyncs: 0,
        successRate: 0,
        avgDurationSeconds: 0,
      },
      recentSyncs: [],
      checkpoints: [],
    };
  }
}

async function fetchBrandSales(from: string, to: string): Promise<import('@/lib/types').BrandSalesMetrics[]> {
  const response = await fetch(`/api/metrics/brand?from=${from}&to=${to}`);
  const result: APIResponse<import('@/lib/types').BrandSalesMetrics[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch brand sales');
  }
  return result.data;
}

async function fetchCategorySales(from: string, to: string): Promise<import('@/lib/types').CategorySalesMetrics[]> {
  const response = await fetch(`/api/metrics/category?from=${from}&to=${to}`);
  const result: APIResponse<import('@/lib/types').CategorySalesMetrics[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch category sales');
  }
  return result.data;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

export function ReportsClient() {
  const today = startOfToday();
  const defaultFrom = format(subDays(today, 30), 'yyyy-MM-dd');
  const defaultTo = format(today, 'yyyy-MM-dd');

  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);

  const { data: refunds, isLoading: refundsLoading, refetch: refetchRefunds } = useQuery({
    queryKey: ['refunds', dateFrom, dateTo],
    queryFn: () => fetchRefunds(dateFrom, dateTo),
  });

  const { data: segmentation, isLoading: segmentationLoading, refetch: refetchSegmentation } = useQuery({
    queryKey: ['segmentation', dateFrom, dateTo],
    queryFn: () => fetchCustomerSegmentation(dateFrom, dateTo),
  });

  const { data: platformComparison, isLoading: platformLoading, refetch: refetchPlatform } = useQuery({
    queryKey: ['platformComparison', dateFrom, dateTo],
    queryFn: () => fetchPlatformComparison(dateFrom, dateTo),
  });

  const { data: catalog, isLoading: catalogLoading, refetch: refetchCatalog } = useQuery({
    queryKey: ['catalog'],
    queryFn: () => fetchCatalog(),
  });

  const { data: syncStatus, isLoading: syncLoading, refetch: refetchSyncStatus, error: syncError } = useQuery({
    queryKey: ['syncStatus'],
    queryFn: () => fetchSyncStatus(),
    refetchInterval: 30000, // Refresh every 30 seconds
    retry: 2, // Only retry twice on failure
    retryDelay: 5000, // Wait 5 seconds between retries
  });

  // Suppress error toasts for polling - errors are expected during sync
  useEffect(() => {
    if (syncError) {
      // Only log to console, don't show toast for polling errors
      console.warn('Sync status fetch failed (this is normal during active syncs):', syncError);
    }
  }, [syncError]);

  const { data: brandSales, isLoading: brandLoading } = useQuery({
    queryKey: ['brandSales', dateFrom, dateTo],
    queryFn: () => fetchBrandSales(dateFrom, dateTo),
  });

  const { data: categorySales, isLoading: categoryLoading } = useQuery({
    queryKey: ['categorySales', dateFrom, dateTo],
    queryFn: () => fetchCategorySales(dateFrom, dateTo),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[24px] font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
          Business Reports
        </h2>
      </div>

      <DateRangePicker
        from={dateFrom}
        to={dateTo}
        onChange={(from, to) => {
          setDateFrom(from);
          setDateTo(to);
        }}
      />

      {/* Refund & Fulfillment Analysis */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <TrendingDown className="h-5 w-5" />
              Refund & Order Fulfillment Analysis
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button 
                onClick={() => refetchRefunds()} 
                variant="outline" 
                size="sm"
                title="Refresh data"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const response = await fetch(`/api/export/reports?type=refunds&from=${dateFrom}&to=${dateTo}`);
                    if (!response.ok) throw new Error('Export failed');
                    const blob = await response.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `refunds-report-${dateFrom}-${dateTo}.csv`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                  } catch (error) {
                    console.error('Export failed:', error);
                    alert('Failed to export. Please try again.');
                  }
                }}
                title="Export CSV"
              >
                <Download className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {refundsLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : refunds ? (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-4">
                <div className="p-4 rounded-lg border bg-emerald-500/10 border-emerald-500/20">
                  <div className="text-sm text-muted-foreground">Fulfillment Rate</div>
                  <div className="text-2xl font-bold text-emerald-600">
                    {refunds.summary.fulfillmentRate.toFixed(1)}%
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {refunds.summary.successfulOrders} / {refunds.summary.totalOrders} orders
                  </div>
                </div>
                <div className="p-4 rounded-lg border bg-red-500/10 border-red-500/20">
                  <div className="text-sm text-muted-foreground">Refund Rate</div>
                  <div className="text-2xl font-bold text-red-600">
                    {refunds.summary.refundRate.toFixed(1)}%
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {refunds.summary.refundedOrders} refunded
                  </div>
                </div>
                <div className="p-4 rounded-lg border bg-green-500/10 border-green-500/20">
                  <div className="text-sm text-muted-foreground">Successful Revenue</div>
                  <div className="text-xl font-bold">{formatCurrency(refunds.summary.successfulRevenue)}</div>
                </div>
                <div className="p-4 rounded-lg border bg-orange-500/10 border-orange-500/20">
                  <div className="text-sm text-muted-foreground">Refunded Revenue</div>
                  <div className="text-xl font-bold text-red-600">
                    {formatCurrency(refunds.summary.refundedRevenue)}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-3">Status Breakdown</h4>
                <div className="space-y-2">
                  {refunds.byStatus.map((status) => {
                    const statusLower = status.status.toLowerCase();
                    const getStatusStyle = () => {
                      if (statusLower.includes('paid') || statusLower.includes('completed') || statusLower.includes('complete') || statusLower.includes('success')) {
                        return { badge: 'bg-emerald-500 text-white border-emerald-500', border: 'border-emerald-500/30 bg-emerald-500/5' };
                      }
                      if (statusLower.includes('pending') || statusLower.includes('on-hold') || statusLower.includes('hold')) {
                        return { badge: 'bg-amber-500 text-white border-amber-500', border: 'border-amber-500/30 bg-amber-500/5' };
                      }
                      if (statusLower.includes('processing') || statusLower.includes('shipped') || statusLower.includes('in progress')) {
                        return { badge: 'bg-blue-500 text-white border-blue-500', border: 'border-blue-500/30 bg-blue-500/5' };
                      }
                      if (statusLower.includes('failed') || statusLower.includes('cancelled') || statusLower.includes('canceled') || statusLower.includes('refund')) {
                        return { badge: 'bg-red-500 text-white border-red-500', border: 'border-red-500/30 bg-red-500/5' };
                      }
                      return { badge: '', border: '' };
                    };
                    const styles = getStatusStyle();
                    return (
                      <div
                        key={status.status}
                        className={`flex justify-between items-center p-3 rounded-lg border ${styles.border}`}
                      >
                        <div>
                          <Badge variant="outline" className={`mb-1 ${styles.badge}`}>
                            {status.status}
                          </Badge>
                          <div className="text-sm text-muted-foreground">{status.orders} orders</div>
                        </div>
                        <div className="text-right font-semibold">
                          {formatCurrency(status.revenue)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No refund data available</p>
          )}
        </CardContent>
      </Card>

      {/* Customer Segmentation */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Customer Segmentation
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button 
                onClick={() => refetchSegmentation()} 
                variant="outline" 
                size="sm"
                title="Refresh data"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const response = await fetch(`/api/export/reports?type=segmentation&from=${dateFrom}&to=${dateTo}`);
                    if (!response.ok) throw new Error('Export failed');
                    const blob = await response.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `customer-segmentation-${dateFrom}-${dateTo}.csv`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                  } catch (error) {
                    console.error('Export failed:', error);
                    alert('Failed to export. Please try again.');
                  }
                }}
                title="Export CSV"
              >
                <Download className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {segmentationLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : segmentation ? (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-4">
                {segmentation.segments.map((segment) => (
                  <div key={segment.segment} className="p-4 rounded-lg border">
                    <div className="text-sm font-medium mb-2">{segment.segment}</div>
                    <div className="text-2xl font-bold">{segment.customerCount}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {formatCurrency(segment.avgRevenue)} avg LTV
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatCurrency(segment.totalRevenue)} total
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <h4 className="font-semibold mb-3">LTV Distribution</h4>
                <div className="grid gap-2 md:grid-cols-3">
                  {segmentation.ltvDistribution.map((ltv) => (
                    <div key={ltv.range} className="p-3 rounded-lg border">
                      <div className="font-medium">{ltv.range}</div>
                      <div className="text-sm text-muted-foreground">
                        {ltv.customerCount} customers
                      </div>
                      <div className="text-sm font-semibold mt-1">
                        {formatCurrency(ltv.totalRevenue)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No segmentation data available</p>
          )}
        </CardContent>
      </Card>

      {/* Platform Comparison */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Store className="h-5 w-5" />
              Platform & Store Performance
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button 
                onClick={() => refetchPlatform()} 
                variant="outline" 
                size="sm"
                title="Refresh data"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const response = await fetch(`/api/export/reports?type=platform&from=${dateFrom}&to=${dateTo}`);
                    if (!response.ok) throw new Error('Export failed');
                    const blob = await response.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `platform-comparison-${dateFrom}-${dateTo}.csv`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                  } catch (error) {
                    console.error('Export failed:', error);
                    alert('Failed to export. Please try again.');
                  }
                }}
                title="Export CSV"
              >
                <Download className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {platformLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : platformComparison ? (
            <div className="space-y-6">
              <div>
                <h4 className="font-semibold mb-3">By Platform</h4>
                <div className="overflow-x-auto md:overflow-visible">
                  <table className="w-full block md:table">
                    <thead className="hidden md:table-header-group">
                      <tr className="border-b">
                        <th className="text-left p-2">Platform</th>
                        <th className="text-left p-2">Stores</th>
                        <th className="text-left p-2">Revenue</th>
                        <th className="text-left p-2">Orders</th>
                        <th className="text-left p-2">Avg Order Value</th>
                      </tr>
                    </thead>
                    <tbody className="block md:table-row-group space-y-4 md:space-y-0">
                      {platformComparison.byPlatform.map((platform) => (
                        <tr key={platform.platform} className="block md:table-row border md:border-b rounded-lg md:rounded-none p-4 md:p-0 mb-4 md:mb-0 shadow-sm md:shadow-none bg-card md:bg-transparent hover:bg-muted/50 transition-colors">
                          <td className="p-2 font-medium text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Platform</span>
                            <span className="text-right md:text-left">{platform.platform}</span>
                          </td>
                          <td className="p-2 text-left text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Stores</span>
                            <span className="text-right md:text-left">{platform.stores}</span>
                          </td>
                          <td className="p-2 text-left font-semibold text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Revenue</span>
                            <span className="text-right md:text-left">
                              {formatCurrency(platform.revenue)}
                            </span>
                          </td>
                          <td className="p-2 text-left text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Orders</span>
                            <span className="text-right md:text-left">{platform.orders}</span>
                          </td>
                          <td className="p-2 text-left text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Avg Order Value</span>
                            <span className="text-right md:text-left">
                              {formatCurrency(platform.avgOrderValue)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-3">By Store (Top 10)</h4>
                <div className="overflow-x-auto md:overflow-visible">
                  <table className="w-full block md:table">
                    <thead className="hidden md:table-header-group">
                      <tr className="border-b">
                        <th className="text-left p-2">Store</th>
                        <th className="text-left p-2">Platform</th>
                        <th className="text-left p-2">Revenue</th>
                        <th className="text-left p-2">Profit</th>
                        <th className="text-left p-2">Margin %</th>
                        <th className="text-left p-2">AOV</th>
                      </tr>
                    </thead>
                    <tbody className="block md:table-row-group space-y-4 md:space-y-0">
                      {platformComparison.byStore.slice(0, 10).map((store) => (
                        <tr key={store.storeId} className="block md:table-row border md:border-b rounded-lg md:rounded-none p-4 md:p-0 mb-4 md:mb-0 shadow-sm md:shadow-none bg-card md:bg-transparent hover:bg-muted/50 transition-colors">
                          <td className="p-2 font-medium text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Store</span>
                            <span className="text-right md:text-left">{store.storeName}</span>
                          </td>
                          <td className="p-2 block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Platform</span>
                            <div className="text-right md:text-left">
                              <Badge variant="outline">{store.platform}</Badge>
                            </div>
                          </td>
                          <td className="p-2 text-left font-semibold text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Revenue</span>
                            <span className="text-right md:text-left">
                              {formatCurrency(store.revenue)}
                            </span>
                          </td>
                          <td className="p-2 text-left text-emerald-600 block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Profit</span>
                            <span className="text-right md:text-left">
                              {formatCurrency(store.grossProfit)}
                            </span>
                          </td>
                          <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">Margin %</span>
                            <div className="text-right md:text-left">
                              <Badge
                                variant={store.marginPercent >= 30 ? 'default' : 'outline'}
                                className={store.marginPercent >= 30 ? 'bg-emerald-500' : ''}
                              >
                                {store.marginPercent.toFixed(1)}%
                              </Badge>
                            </div>
                          </td>
                          <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                            <span className="md:hidden font-normal text-muted-foreground">AOV</span>
                            <span className="text-right md:text-left">
                              {formatCurrency(store.avgOrderValue)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No platform data available</p>
          )}
        </CardContent>
      </Card>

      {/* Catalog Analysis */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Product Catalog Analysis
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button 
                onClick={() => refetchCatalog()} 
                variant="outline" 
                size="sm"
                title="Refresh data"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const response = await fetch(`/api/export/reports?type=catalog`);
                    if (!response.ok) throw new Error('Export failed');
                    const blob = await response.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `catalog-report-${new Date().toISOString().split('T')[0]}.csv`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                  } catch (error) {
                    console.error('Export failed:', error);
                    alert('Failed to export. Please try again.');
                  }
                }}
                title="Export CSV"
              >
                <Download className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {catalogLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : catalog ? (
            <div className="space-y-6">
              <div>
                <h4 className="font-semibold mb-3">By Category</h4>
                <div className="grid gap-2 md:grid-cols-3">
                  {catalog.byCategory.map((category) => (
                    <div key={category.category} className="p-3 rounded-lg border">
                      <div className="font-medium">{category.category}</div>
                      <div className="text-sm text-muted-foreground">
                        {category.skuCount} SKUs
                      </div>
                      <div className="text-sm font-semibold mt-1">
                        {formatCurrency(category.totalRevenue)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {category.totalUnits.toLocaleString()} units
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {catalog.byBrand && catalog.byBrand.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-3">By Brand</h4>
                  <div className="grid gap-2 md:grid-cols-3">
                    {catalog.byBrand.map((brand) => (
                      <div key={brand.brand} className="p-3 rounded-lg border">
                        <div className="font-medium">{brand.brand}</div>
                        <div className="text-sm text-muted-foreground">
                          {brand.skuCount} SKUs
                        </div>
                        <div className="text-sm font-semibold mt-1">
                          {formatCurrency(brand.totalRevenue)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {brand.totalUnits.toLocaleString()} units
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {catalog.inactiveSkus.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-3">Inactive SKUs (No Sales)</h4>
                  <div className="text-sm text-muted-foreground">
                    {catalog.inactiveSkus.length} SKUs with no sales history
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No catalog data available</p>
          )}
        </CardContent>
      </Card>

      {/* Brand Sales Performance */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Sales by Brand
          </CardTitle>
        </CardHeader>
        <CardContent>
          {brandLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : brandSales && brandSales.length > 0 ? (
            <div className="space-y-4">
              <div className="overflow-x-auto md:overflow-visible">
                <table className="w-full block md:table">
                  <thead className="hidden md:table-header-group">
                    <tr className="border-b">
                      <th className="text-left p-2">Brand</th>
                      <th className="text-left p-2">Revenue</th>
                      <th className="text-left p-2">Units Sold</th>
                      <th className="text-left p-2">Gross Profit</th>
                      <th className="text-left p-2">Margin</th>
                      <th className="text-left p-2">Orders</th>
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group space-y-4 md:space-y-0">
                    {brandSales.map((brand) => (
                      <tr key={brand.brand} className="block md:table-row border md:border-b rounded-lg md:rounded-none p-4 md:p-0 mb-4 md:mb-0 shadow-sm md:shadow-none bg-card md:bg-transparent border-b">
                        <td className="p-2 font-medium block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Brand</span>
                          <span className="text-right md:text-left">{brand.brand}</span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Revenue</span>
                          <span className="text-right md:text-left">{formatCurrency(brand.revenue)}</span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Units Sold</span>
                          <span className="text-right md:text-left">{brand.unitsSold.toLocaleString()}</span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Gross Profit</span>
                          <span className="text-right md:text-left">{formatCurrency(brand.grossProfit)}</span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Margin</span>
                          <span className={`text-right md:text-left ${brand.marginPercent >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {brand.marginPercent.toFixed(1)}%
                          </span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Orders</span>
                          <span className="text-right md:text-left">{brand.orderCount}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No brand sales data available</p>
          )}
        </CardContent>
      </Card>

      {/* Category Sales Performance */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Sales by Category
          </CardTitle>
        </CardHeader>
        <CardContent>
          {categoryLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : categorySales && categorySales.length > 0 ? (
            <div className="space-y-4">
              <div className="overflow-x-auto md:overflow-visible">
                <table className="w-full block md:table">
                  <thead className="hidden md:table-header-group">
                    <tr className="border-b">
                      <th className="text-left p-2">Category</th>
                      <th className="text-left p-2">Revenue</th>
                      <th className="text-left p-2">Units Sold</th>
                      <th className="text-left p-2">Gross Profit</th>
                      <th className="text-left p-2">Margin</th>
                      <th className="text-left p-2">Orders</th>
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group space-y-4 md:space-y-0">
                    {categorySales.map((category) => (
                      <tr key={category.category} className="block md:table-row border md:border-b rounded-lg md:rounded-none p-4 md:p-0 mb-4 md:mb-0 shadow-sm md:shadow-none bg-card md:bg-transparent border-b">
                        <td className="p-2 font-medium block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Category</span>
                          <span className="text-right md:text-left">{category.category}</span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Revenue</span>
                          <span className="text-right md:text-left">{formatCurrency(category.revenue)}</span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Units Sold</span>
                          <span className="text-right md:text-left">{category.unitsSold.toLocaleString()}</span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Gross Profit</span>
                          <span className="text-right md:text-left">{formatCurrency(category.grossProfit)}</span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Margin</span>
                          <span className={`text-right md:text-left ${category.marginPercent >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {category.marginPercent.toFixed(1)}%
                          </span>
                        </td>
                        <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                          <span className="md:hidden font-normal text-muted-foreground">Orders</span>
                          <span className="text-right md:text-left">{category.orderCount}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No category sales data available</p>
          )}
        </CardContent>
      </Card>

      {/* Sync Status Monitoring */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              Sync Status & Health Monitoring
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button 
                onClick={() => refetchSyncStatus()} 
                variant="outline" 
                size="sm"
                title="Refresh data"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const response = await fetch(`/api/export/reports?type=sync`);
                    if (!response.ok) throw new Error('Export failed');
                    const blob = await response.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `sync-status-${new Date().toISOString().split('T')[0]}.csv`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                  } catch (error) {
                    console.error('Export failed:', error);
                    alert('Failed to export. Please try again.');
                  }
                }}
                title="Export CSV"
              >
                <Download className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {syncLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : syncStatus ? (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-4">
                <div className="p-4 rounded-lg border">
                  <div className="text-sm text-muted-foreground">Success Rate</div>
                  <div className="text-2xl font-bold text-emerald-600">
                    {syncStatus.health.successRate.toFixed(1)}%
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {syncStatus.health.successfulSyncs} / {syncStatus.health.totalSyncs} syncs
                  </div>
                </div>
                <div className="p-4 rounded-lg border">
                  <div className="text-sm text-muted-foreground">Failed Syncs</div>
                  <div className="text-2xl font-bold text-red-600">
                    {syncStatus.health.failedSyncs}
                  </div>
                </div>
                <div className="p-4 rounded-lg border">
                  <div className="text-sm text-muted-foreground">Avg Duration</div>
                  <div className="text-2xl font-bold">
                    {Math.round(syncStatus.health.avgDurationSeconds)}s
                  </div>
                </div>
                <div className="p-4 rounded-lg border">
                  <div className="text-sm text-muted-foreground">Active Stores</div>
                  <div className="text-2xl font-bold">{syncStatus.checkpoints.length}</div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-3">Store Sync Status</h4>
                <div className="space-y-2">
                  {syncStatus.checkpoints.map((checkpoint) => {
                    const isStale = checkpoint.hoursSinceSync > 24;
                    return (
                      <div
                        key={checkpoint.storeId}
                        className={`flex justify-between items-center p-3 rounded-lg border ${
                          isStale ? 'border-orange-500/50 bg-orange-500/10' : ''
                        }`}
                      >
                        <div>
                          <div className="font-medium">{checkpoint.storeName}</div>
                          <div className="text-sm text-muted-foreground">
                            <Badge variant="outline" className="mr-2">
                              {checkpoint.platform}
                            </Badge>
                            Last synced: {format(new Date(checkpoint.lastSyncedAt), 'MMM dd, yyyy HH:mm')}
                          </div>
                        </div>
                        <div className="text-right">
                          {isStale ? (
                            <Badge variant="destructive">
                              {checkpoint.hoursSinceSync}h ago
                            </Badge>
                          ) : (
                            <Badge variant="default" className="bg-emerald-500">
                              <CheckCircle className="h-3 w-3 mr-1" />
                              Active
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-3">Recent Sync Logs</h4>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {syncStatus.recentSyncs.map((sync) => (
                    <div
                      key={sync.id}
                      className="flex justify-between items-center p-2 rounded border text-sm"
                    >
                      <div>
                        <div className="font-medium">{sync.runType}</div>
                        <div className="text-xs text-muted-foreground">
                          {format(new Date(sync.startedAt), 'MMM dd, HH:mm')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {sync.status === 'success' ? (
                          <Badge variant="default" className="bg-emerald-500">
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Success
                          </Badge>
                        ) : sync.status === 'failed' ? (
                          <Badge variant="destructive">
                            <XCircle className="h-3 w-3 mr-1" />
                            Failed
                          </Badge>
                        ) : (
                          <Badge variant="outline">
                            <Clock className="h-3 w-3 mr-1" />
                            {sync.status}
                          </Badge>
                        )}
                        {sync.duration && (
                          <span className="text-xs text-muted-foreground">
                            {sync.duration}s
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No sync data available</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

