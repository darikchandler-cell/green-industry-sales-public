'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/dashboard/DateRangePicker';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ExportButton } from '@/components/dashboard/ExportButton';
import { Download, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { format, subDays, startOfToday } from 'date-fns';
import type { APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';

interface StoreMetrics {
  id: number;
  storeCode: string;
  storeName: string;
  platform: string;
  revenue: number;
  orders: number;
  unitsSold: number;
}

interface CustomerMetrics {
  topCustomers: Array<{
    id: number;
    email: string | null;
    name: string | null;
    totalOrders: number;
    totalRevenue: number;
    firstOrderDate: Date | null;
    lastOrderDate: Date | null;
  }>;
  stats: {
    totalCustomers: number;
    avgLTV: number;
    avgOrders: number;
  };
}

interface GeographicData {
  shipping: Array<{
    country: string | null;
    state: string | null;
    orderCount: number;
    revenue: number;
  }>;
  billing: Array<{
    country: string | null;
    state: string | null;
    orderCount: number;
    revenue: number;
  }>;
  byCountry: Array<{
    country: string;
    orders: number;
    revenue: number;
  }>;
  byState: Array<{
    country: string;
    state: string;
    orders: number;
    revenue: number;
  }>;
}

interface OrderStatusData {
  status: string;
  orders: number;
  revenue: number;
}

interface TopSku {
  sku: string;
  unitsSold: number;
  revenue: number;
  orders: number;
}

interface SkuProfitability {
  sku: string;
  title: string | null;
  revenue: number;
  unitsSold: number;
  cogs: number;
  grossProfit: number;
  marginPercent: number;
  orders: number;
  avgPrice: number;
}

interface TaxReport {
  totalTax: number;
  totalRevenue: number;
  averageTaxRate: number;
  byCountry: Array<{
    country: string;
    orderCount: number;
    revenue: number;
    taxCollected: number;
    taxPercent: number;
  }>;
  byState: Array<{
    country: string;
    state: string;
    orderCount: number;
    revenue: number;
    taxCollected: number;
    taxPercent: number;
  }>;
}

async function fetchStores(from: string, to: string): Promise<StoreMetrics[]> {
  const response = await fetch(`/api/metrics/stores?from=${from}&to=${to}`);
  const result: APIResponse<StoreMetrics[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch store metrics');
  }
  return result.data;
}

async function fetchCustomers(): Promise<CustomerMetrics> {
  const response = await fetch('/api/metrics/customers?limit=10');
  const result: APIResponse<CustomerMetrics> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch customer metrics');
  }
  return result.data;
}

async function fetchGeographic(from: string, to: string): Promise<GeographicData> {
  const response = await fetch(`/api/metrics/geographic?from=${from}&to=${to}`);
  const result: APIResponse<GeographicData> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch geographic metrics');
  }
  return result.data;
}

async function fetchOrderStatus(from: string, to: string): Promise<OrderStatusData[]> {
  const response = await fetch(`/api/metrics/order-status?from=${from}&to=${to}`);
  const result: APIResponse<OrderStatusData[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch order status metrics');
  }
  return result.data;
}

async function fetchTopSkus(from: string, to: string): Promise<TopSku[]> {
  const response = await fetch(`/api/metrics/top-skus?from=${from}&to=${to}&limit=20`);
  const result: APIResponse<TopSku[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch top SKUs');
  }
  return result.data;
}

async function fetchSkuProfitability(from: string, to: string): Promise<SkuProfitability[]> {
  const response = await fetch(`/api/metrics/skus-profitability?from=${from}&to=${to}&limit=20`);
  const result: APIResponse<SkuProfitability[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch SKU profitability');
  }
  return result.data;
}

async function fetchTaxReport(from: string, to: string): Promise<TaxReport> {
  const response = await fetch(`/api/metrics/tax?from=${from}&to=${to}`);
  const result: APIResponse<TaxReport> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch tax report');
  }
  return result.data;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value);
};

export function AnalyticsClient() {
  const today = startOfToday();
  const defaultFrom = format(subDays(today, 30), 'yyyy-MM-dd');
  const defaultTo = format(today, 'yyyy-MM-dd');

  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);

  const { data: stores, isLoading: storesLoading } = useQuery({
    queryKey: ['stores', dateFrom, dateTo],
    queryFn: () => fetchStores(dateFrom, dateTo),
  });

  const { data: customers, isLoading: customersLoading, refetch: refetchCustomers } = useQuery({
    queryKey: ['customers'],
    queryFn: () => fetchCustomers(),
  });

  const { data: geographic, isLoading: geographicLoading, refetch: refetchGeographic } = useQuery({
    queryKey: ['geographic', dateFrom, dateTo],
    queryFn: () => fetchGeographic(dateFrom, dateTo),
  });

  const { data: orderStatus, isLoading: orderStatusLoading, refetch: refetchOrderStatus } = useQuery({
    queryKey: ['orderStatus', dateFrom, dateTo],
    queryFn: () => fetchOrderStatus(dateFrom, dateTo),
  });

  const { data: topSkus, isLoading: topSkusLoading, refetch: refetchTopSkus } = useQuery({
    queryKey: ['topSkus', dateFrom, dateTo],
    queryFn: () => fetchTopSkus(dateFrom, dateTo),
  });

  const { data: skuProfitability, isLoading: skuProfitabilityLoading } = useQuery({
    queryKey: ['skuProfitability', dateFrom, dateTo],
    queryFn: () => fetchSkuProfitability(dateFrom, dateTo),
  });

  const { data: taxReport, isLoading: taxReportLoading, refetch: refetchTaxReport } = useQuery({
    queryKey: ['taxReport', dateFrom, dateTo],
    queryFn: () => fetchTaxReport(dateFrom, dateTo),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[27px] font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
          Sales Analytics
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

      {/* Sales by Store */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Sales by Store</CardTitle>
          {stores && stores.length > 0 && (
            <ExportButton
              data={stores.map(s => ({
                Store: s.storeName,
                Platform: s.platform,
                Revenue: s.revenue,
                Orders: s.orders,
                'Units Sold': s.unitsSold,
              }))}
              filename={`store-metrics-${dateFrom}-${dateTo}`}
              headers={['Store', 'Platform', 'Revenue', 'Orders', 'Units Sold']}
            />
          )}
        </CardHeader>
        <CardContent>
          {storesLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : stores && stores.length > 0 ? (
            <div className="overflow-x-auto md:overflow-visible">
              <table className="w-full block md:table">
                <thead className="hidden md:table-header-group">
                  <tr className="border-b">
                    <th className="text-left p-2">Store</th>
                    <th className="text-left p-2">Platform</th>
                    <th className="text-left p-2">Orders</th>
                    <th className="text-left p-2">Units Sold</th>
                    <th className="text-left p-2">Revenue</th>
                  </tr>
                </thead>
                <tbody className="block md:table-row-group space-y-4 md:space-y-0">
                  {stores.map((store) => (
                    <tr key={store.id} className="block md:table-row border md:border-b rounded-lg md:rounded-none p-4 md:p-0 mb-4 md:mb-0 shadow-sm md:shadow-none bg-card md:bg-transparent hover:bg-muted/50 transition-colors">
                      <td className="p-2 font-medium text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Store</span>
                        <div className="text-right md:text-left">
                          <Link
                            href={`/dashboard/stores/${store.id}`}
                            className="text-primary hover:underline"
                          >
                            {store.storeName}
                          </Link>
                        </div>
                      </td>
                      <td className="p-2 block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Platform</span>
                        <div className="text-right md:text-left">
                          <Badge variant="outline">{store.platform}</Badge>
                        </div>
                      </td>
                      <td className="p-2 text-left text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Orders</span>
                        <span className="text-right md:text-left">{store.orders}</span>
                      </td>
                      <td className="p-2 text-left text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Units Sold</span>
                        <span className="text-right md:text-left">{store.unitsSold.toLocaleString()}</span>
                      </td>
                      <td className="p-2 text-left font-semibold text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Revenue</span>
                        <div className="text-right md:text-left">
                          <CopyableText value={store.revenue} copyRawValue>
                            {formatCurrency(store.revenue)}
                          </CopyableText>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No store data available</p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Top Customers */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Top Customers</CardTitle>
              <div className="flex items-center gap-2">
                <Button 
                  onClick={() => refetchCustomers()} 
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
                      const response = await fetch(`/api/export/analytics?type=customers&from=${dateFrom}&to=${dateTo}`);
                      if (!response.ok) throw new Error('Export failed');
                      const blob = await response.blob();
                      const url = URL.createObjectURL(blob);
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = `top-customers-${dateFrom}-${dateTo}.csv`;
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
            {customersLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : customers && customers.topCustomers.length > 0 ? (
              <div className="space-y-3">
                {customers.topCustomers.map((customer) => (
                  <div
                    key={customer.id}
                    className="flex justify-between items-center p-3 rounded-lg border"
                  >
                    <div>
                      <div className="font-medium">
                        <CopyableText value={customer.name || customer.email || null}>
                          {customer.name || customer.email || 'Unknown'}
                        </CopyableText>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {customer.totalOrders} orders
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">
                        <CopyableText value={customer.totalRevenue} copyRawValue>
                          {formatCurrency(customer.totalRevenue)}
                        </CopyableText>
                      </div>
                    </div>
                  </div>
                ))}
                <div className="pt-3 border-t text-sm text-muted-foreground">
                  <div>Total Customers: {customers.stats.totalCustomers}</div>
                  <div>Avg LTV: {formatCurrency(customers.stats.avgLTV)}</div>
                  <div>Avg Orders: {customers.stats.avgOrders.toFixed(1)}</div>
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">No customer data available</p>
            )}
          </CardContent>
        </Card>

        {/* Order Status Breakdown */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Order Status Breakdown</CardTitle>
              <div className="flex items-center gap-2">
                <Button 
                  onClick={() => refetchOrderStatus()} 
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
                      const response = await fetch(`/api/export/analytics?type=status&from=${dateFrom}&to=${dateTo}`);
                      if (!response.ok) throw new Error('Export failed');
                      const blob = await response.blob();
                      const url = URL.createObjectURL(blob);
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = `order-status-${dateFrom}-${dateTo}.csv`;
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
            {orderStatusLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : orderStatus && orderStatus.length > 0 ? (
              <div className="space-y-3">
                {orderStatus.map((status) => (
                  <div
                    key={status.status}
                    className="flex justify-between items-center p-3 rounded-lg border"
                  >
                    <div>
                      <Badge variant="outline" className="mb-1">
                        {status.status}
                      </Badge>
                      <div className="text-sm text-muted-foreground">{status.orders} orders</div>
                    </div>
                    <div className="text-right font-semibold">
                      {formatCurrency(status.revenue)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">No status data available</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Product Profitability */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Product Profitability Analysis</CardTitle>
          {skuProfitability && skuProfitability.length > 0 && (
            <ExportButton
              data={skuProfitability.map(s => ({
                SKU: s.sku,
                Title: s.title || '',
                Revenue: s.revenue,
                'Units Sold': s.unitsSold,
                COGS: s.cogs,
                'Gross Profit': s.grossProfit,
                'Margin %': s.marginPercent.toFixed(2),
                Orders: s.orders,
              }))}
              filename={`sku-profitability-${dateFrom}-${dateTo}`}
              headers={['SKU', 'Title', 'Revenue', 'Units Sold', 'COGS', 'Gross Profit', 'Margin %', 'Orders']}
            />
          )}
        </CardHeader>
        <CardContent>
          {skuProfitabilityLoading ? (
            <div className="space-y-2">
              {[...Array(10)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : skuProfitability && skuProfitability.length > 0 ? (
            <div className="overflow-x-auto md:overflow-visible">
              <table className="w-full block md:table">
                <thead className="hidden md:table-header-group">
                  <tr className="border-b">
                    <th className="text-left p-2">SKU / Product</th>
                    <th className="text-left p-2">Units</th>
                    <th className="text-left p-2">Revenue</th>
                    <th className="text-left p-2">COGS</th>
                    <th className="text-left p-2">Profit</th>
                    <th className="text-left p-2">Margin %</th>
                  </tr>
                </thead>
                <tbody className="block md:table-row-group space-y-4 md:space-y-0">
                  {skuProfitability.map((sku) => (
                    <tr key={sku.sku} className="block md:table-row border md:border-b rounded-lg md:rounded-none p-4 md:p-0 mb-4 md:mb-0 shadow-sm md:shadow-none bg-card md:bg-transparent hover:bg-muted/50 transition-colors">
                      <td className="p-2 block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Product</span>
                        <div className="text-right md:text-left">
                          <div className="font-mono text-sm text-foreground">
                            <CopyableText value={sku.sku}>
                              {sku.sku}
                            </CopyableText>
                          </div>
                          {sku.title && (
                            <div className="text-xs text-muted-foreground">
                              <CopyableText value={sku.title}>
                                {sku.title}
                              </CopyableText>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="p-2 text-left text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Units</span>
                        <span className="text-right md:text-left">{sku.unitsSold.toLocaleString()}</span>
                      </td>
                      <td className="p-2 text-left font-semibold text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Revenue</span>
                        <div className="text-right md:text-left">
                          <CopyableText value={sku.revenue} copyRawValue>
                            {formatCurrency(sku.revenue)}
                          </CopyableText>
                        </div>
                      </td>
                      <td className="p-2 text-left text-red-600 dark:text-red-400 block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">COGS</span>
                        <div className="text-right md:text-left">
                          <CopyableText value={sku.cogs} copyRawValue>
                            {formatCurrency(sku.cogs)}
                          </CopyableText>
                        </div>
                      </td>
                      <td className="p-2 text-left text-emerald-600 font-semibold block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Profit</span>
                        <div className="text-right md:text-left">
                          <CopyableText value={sku.grossProfit} copyRawValue>
                            {formatCurrency(sku.grossProfit)}
                          </CopyableText>
                        </div>
                      </td>
                      <td className="p-2 text-left block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Margin %</span>
                        <div className="text-right md:text-left">
                          <Badge
                            variant={sku.marginPercent >= 30 ? 'default' : 'outline'}
                            className={sku.marginPercent >= 30 ? 'bg-emerald-500' : ''}
                          >
                            {sku.marginPercent.toFixed(1)}%
                          </Badge>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No profitability data available</p>
          )}
        </CardContent>
      </Card>

      {/* Top SKUs (Revenue Only) */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Top Selling Products by Revenue</CardTitle>
            <div className="flex items-center gap-2">
              <Button 
                onClick={() => refetchTopSkus()} 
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
                    const response = await fetch(`/api/export/analytics?type=skus&from=${dateFrom}&to=${dateTo}`);
                    if (!response.ok) throw new Error('Export failed');
                    const blob = await response.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `top-skus-${dateFrom}-${dateTo}.csv`;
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
          {topSkusLoading ? (
            <div className="space-y-2">
              {[...Array(10)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : topSkus && topSkus.length > 0 ? (
            <div className="overflow-x-auto md:overflow-visible">
              <table className="w-full block md:table">
                <thead className="hidden md:table-header-group">
                  <tr className="border-b">
                    <th className="text-left p-2">SKU</th>
                    <th className="text-left p-2">Units Sold</th>
                    <th className="text-left p-2">Orders</th>
                    <th className="text-left p-2">Revenue</th>
                  </tr>
                </thead>
                <tbody className="block md:table-row-group space-y-4 md:space-y-0">
                  {topSkus.map((sku, index) => (
                    <tr key={sku.sku} className="block md:table-row border md:border-b rounded-lg md:rounded-none p-4 md:p-0 mb-4 md:mb-0 shadow-sm md:shadow-none bg-card md:bg-transparent hover:bg-muted/50 transition-colors">
                      <td className="p-2 font-mono text-sm text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">SKU</span>
                        <div className="text-right md:text-left">
                          <CopyableText value={sku.sku}>
                            {sku.sku}
                          </CopyableText>
                        </div>
                      </td>
                      <td className="p-2 text-left text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Units Sold</span>
                        <span className="text-right md:text-left">{sku.unitsSold.toLocaleString()}</span>
                      </td>
                      <td className="p-2 text-left text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Orders</span>
                        <span className="text-right md:text-left">{sku.orders}</span>
                      </td>
                      <td className="p-2 text-left font-semibold text-foreground block md:table-cell flex justify-between md:block items-center border-b md:border-none pb-2 md:pb-2 mb-2 md:mb-0 last:border-0 last:mb-0 last:pb-0">
                        <span className="md:hidden font-normal text-muted-foreground">Revenue</span>
                        <div className="text-right md:text-left">
                          <CopyableText value={sku.revenue} copyRawValue>
                            {formatCurrency(sku.revenue)}
                          </CopyableText>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No SKU data available</p>
          )}
        </CardContent>
      </Card>

      {/* Tax Reporting */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Sales Tax Report</CardTitle>
            <div className="flex items-center gap-2">
              <Button 
                onClick={() => refetchTaxReport()} 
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
                    const response = await fetch(`/api/export/analytics?type=tax&from=${dateFrom}&to=${dateTo}`);
                    if (!response.ok) throw new Error('Export failed');
                    const blob = await response.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `tax-report-${dateFrom}-${dateTo}.csv`;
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
          {taxReportLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : taxReport ? (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-3 p-4 rounded-lg bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/20">
                <div>
                  <div className="text-sm text-muted-foreground">Total Tax Collected</div>
                  <div className="text-2xl font-bold">{formatCurrency(taxReport.totalTax)}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Total Revenue</div>
                  <div className="text-2xl font-bold">{formatCurrency(taxReport.totalRevenue)}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Average Tax Rate</div>
                  <div className="text-2xl font-bold">{taxReport.averageTaxRate.toFixed(2)}%</div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <h4 className="font-semibold mb-3">Tax by Country</h4>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {taxReport.byCountry.slice(0, 10).map((country) => (
                      <div
                        key={country.country}
                        className="flex justify-between items-center p-2 rounded border text-sm"
                      >
                        <div>
                          <div className="font-medium">{country.country}</div>
                          <div className="text-xs text-muted-foreground">
                            {country.orderCount} orders
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold">{formatCurrency(country.taxCollected)}</div>
                          <div className="text-xs text-muted-foreground">
                            {country.taxPercent.toFixed(2)}%
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold mb-3">Tax by State</h4>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {taxReport.byState.slice(0, 10).map((state, index) => (
                      <div
                        key={`${state.country}-${state.state}-${index}`}
                        className="flex justify-between items-center p-2 rounded border text-sm"
                      >
                        <div>
                          <div className="font-medium">
                            {state.state} {state.country && `(${state.country})`}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {state.orderCount} orders
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold">{formatCurrency(state.taxCollected)}</div>
                          <div className="text-xs text-muted-foreground">
                            {state.taxPercent.toFixed(2)}%
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No tax data available</p>
          )}
        </CardContent>
      </Card>

      {/* Geographic Breakdown */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">Geographic Distribution</h3>
          <div className="flex items-center gap-2">
            <Button 
              onClick={() => refetchGeographic()} 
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
                  const response = await fetch(`/api/export/analytics?type=geographic&from=${dateFrom}&to=${dateTo}`);
                  if (!response.ok) throw new Error('Export failed');
                  const blob = await response.blob();
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `geographic-analytics-${dateFrom}-${dateTo}.csv`;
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
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle>Sales by Country (Shipping)</CardTitle>
          </CardHeader>
          <CardContent>
            {geographicLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : geographic && geographic.byCountry.length > 0 ? (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {geographic.byCountry.map((country) => (
                  <div
                    key={country.country}
                    className="flex justify-between items-center p-3 rounded-lg border"
                  >
                    <div>
                      <div className="font-medium">{country.country}</div>
                      <div className="text-sm text-muted-foreground">{country.orders} orders</div>
                    </div>
                    <div className="text-right font-semibold">
                      {formatCurrency(country.revenue)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8 text-sm">No shipping data</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sales by Country (Billing)</CardTitle>
          </CardHeader>
          <CardContent>
            {geographicLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : geographic && geographic.billing && geographic.billing.length > 0 ? (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {Object.values(
                  geographic.billing.reduce((acc, row) => {
                    const key = row.country || 'Unknown';
                    if (!acc[key]) {
                      acc[key] = { country: key, orders: 0, revenue: 0 };
                    }
                    acc[key].orders += row.orderCount;
                    acc[key].revenue += row.revenue;
                    return acc;
                  }, {} as Record<string, { country: string; orders: number; revenue: number }>)
                )
                  .sort((a, b) => b.revenue - a.revenue)
                  .map((country) => (
                    <div
                      key={country.country}
                      className="flex justify-between items-center p-3 rounded-lg border"
                    >
                      <div>
                        <div className="font-medium">{country.country}</div>
                        <div className="text-sm text-muted-foreground">{country.orders} orders</div>
                      </div>
                      <div className="text-right font-semibold">
                        {formatCurrency(country.revenue)}
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8 text-sm">No billing data</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sales by State (Shipping)</CardTitle>
          </CardHeader>
          <CardContent>
            {geographicLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : geographic && geographic.byState.length > 0 ? (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {geographic.byState.slice(0, 15).map((state, index) => (
                  <div
                    key={`${state.country}-${state.state}-${index}`}
                    className="flex justify-between items-center p-3 rounded-lg border"
                  >
                    <div>
                      <div className="font-medium text-sm">
                        {state.state} {state.country !== 'Unknown' && `(${state.country})`}
                      </div>
                      <div className="text-xs text-muted-foreground">{state.orders} orders</div>
                    </div>
                    <div className="text-right font-semibold text-sm">
                      {formatCurrency(state.revenue)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8 text-sm">No state data</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sales by State (Billing)</CardTitle>
          </CardHeader>
          <CardContent>
            {geographicLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : geographic && geographic.billing && geographic.billing.length > 0 ? (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {geographic.billing
                  .filter(b => b.state)
                  .slice(0, 15)
                  .map((state, index) => (
                    <div
                      key={`billing-${state.country}-${state.state}-${index}`}
                      className="flex justify-between items-center p-3 rounded-lg border"
                    >
                      <div>
                        <div className="font-medium text-sm">
                          {state.state} {state.country && `(${state.country})`}
                        </div>
                        <div className="text-xs text-muted-foreground">{state.orderCount} orders</div>
                      </div>
                      <div className="text-right font-semibold text-sm">
                        {formatCurrency(state.revenue)}
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8 text-sm">No billing state data</p>
            )}
          </CardContent>
        </Card>
        </div>
      </div>
    </div>
  );
}
