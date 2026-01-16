'use client';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/dashboard/DateRangePicker';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ExportButton } from '@/components/dashboard/ExportButton';
import { 
  Download, 
  RefreshCw,
  TrendingDown, 
  TrendingUp, 
  CheckCircle, 
  XCircle, 
  Clock,
  Users,
  Store,
  Package,
  AlertCircle,
  BarChart3,
  ShoppingCart,
  Globe,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { format, subDays, startOfToday } from 'date-fns';
import type { APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';

// ============ TYPE DEFINITIONS ============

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

// ============ HELPER FUNCTIONS ============

function getPlatformStyle(platform: string): { label: string; color: string } {
  switch (platform.toLowerCase()) {
    case 'woocommerce':
      return { label: 'WOO', color: 'bg-purple-600 text-white' };
    case 'shopify':
      return { label: 'SHOP', color: 'bg-green-600 text-white' };
    case 'walmart':
      return { label: 'WMT', color: 'bg-blue-600 text-white' };
    case 'amazon':
      return { label: 'AMZ', color: 'bg-orange-600 text-white' };
    default:
      return { label: platform.slice(0, 4).toUpperCase(), color: 'bg-gray-500 text-white' };
  }
}

function PlatformBadge({ platform }: { platform: string }) {
  const { label, color } = getPlatformStyle(platform);
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${color}`}>
      {label}
    </span>
  );
}

// ============ FETCH FUNCTIONS ============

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
      if (response.status >= 500) {
        console.warn('Sync status API returned server error');
        return {
          health: { totalSyncs: 0, successfulSyncs: 0, failedSyncs: 0, successRate: 0, avgDurationSeconds: 0 },
          recentSyncs: [],
          checkpoints: [],
        };
      }
      throw new Error(`HTTP ${response.status}: Failed to fetch sync status`);
    }
    const result: APIResponse<SyncStatus> = await response.json();
    if (!result.success || !result.data) {
      return {
        health: { totalSyncs: 0, successfulSyncs: 0, failedSyncs: 0, successRate: 0, avgDurationSeconds: 0 },
        recentSyncs: [],
        checkpoints: [],
      };
    }
    return result.data;
  } catch (error) {
    console.warn('Sync status fetch failed:', error);
    return {
      health: { totalSyncs: 0, successfulSyncs: 0, failedSyncs: 0, successRate: 0, avgDurationSeconds: 0 },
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

// ============ UTILITY FUNCTIONS ============

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

const formatCurrencyFull = (value: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value);
};

// ============ REUSABLE COMPONENTS ============

function SectionHeader({ 
  title, 
  icon: Icon, 
  onRefresh, 
  onExport,
  exportFilename,
}: { 
  title: string; 
  icon?: React.ElementType;
  onRefresh?: () => void;
  onExport?: () => void;
  exportFilename?: string;
}) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-2">
      <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
        {Icon && <Icon className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0" />}
        <span className="truncate">{title}</span>
      </CardTitle>
      <div className="flex items-center gap-1 sm:gap-2">
        {onRefresh && (
          <Button onClick={onRefresh} variant="outline" size="sm" title="Refresh data" className="h-8 w-8 p-0 sm:h-9 sm:w-auto sm:px-3">
            <RefreshCw className="h-4 w-4" />
            <span className="hidden sm:inline ml-2">Refresh</span>
          </Button>
        )}
        {onExport && (
          <Button onClick={onExport} variant="outline" size="sm" title="Export CSV" className="h-8 w-8 p-0 sm:h-9 sm:w-auto sm:px-3">
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline ml-2">Export</span>
          </Button>
        )}
      </div>
    </div>
  );
}

function MetricCard({ 
  label, 
  value, 
  subtext, 
  variant = 'default',
  className = '',
}: { 
  label: string; 
  value: string | number; 
  subtext?: string;
  variant?: 'default' | 'success' | 'danger' | 'warning';
  className?: string;
}) {
  const variantStyles = {
    default: 'border',
    success: 'bg-emerald-500/10 border-emerald-500/20',
    danger: 'bg-red-500/10 border-red-500/20',
    warning: 'bg-orange-500/10 border-orange-500/20',
  };
  
  const valueStyles = {
    default: '',
    success: 'text-emerald-600',
    danger: 'text-red-600',
    warning: 'text-orange-600',
  };

  return (
    <div className={`p-3 sm:p-4 rounded-lg ${variantStyles[variant]} ${className}`}>
      <div className="text-xs sm:text-sm text-muted-foreground truncate">{label}</div>
      <div className={`text-lg sm:text-2xl font-bold ${valueStyles[variant]} truncate`}>{value}</div>
      {subtext && <div className="text-xs text-muted-foreground mt-1 truncate">{subtext}</div>}
    </div>
  );
}

function MobileTable({ 
  data, 
  columns, 
  keyField,
}: { 
  data: any[]; 
  columns: { key: string; label: string; render?: (value: any, row: any) => React.ReactNode }[];
  keyField: string;
}) {
  if (!data || data.length === 0) {
    return <p className="text-muted-foreground text-center py-8">No data available</p>;
  }

  return (
    <div className="space-y-3">
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b">
              {columns.map(col => (
                <th key={col.key} className="text-left p-2 font-semibold text-sm">{col.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, idx) => (
              <tr key={row[keyField] || idx} className="border-b hover:bg-muted/50 transition-colors">
                {columns.map(col => (
                  <td key={col.key} className="p-2 text-sm">
                    {col.render ? col.render(row[col.key], row) : (row[col.key]?.toString() || '—')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {data.map((row, idx) => (
          <div key={row[keyField] || idx} className="border rounded-lg p-3 bg-card shadow-sm space-y-2">
            {columns.map(col => (
              <div key={col.key} className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground">{col.label}</span>
                <span className="font-medium text-right">
                  {col.render ? col.render(row[col.key], row) : (row[col.key]?.toString() || '—')}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============ MAIN COMPONENT ============

export function InsightsClient() {
  const today = startOfToday();
  const defaultFrom = format(subDays(today, 30), 'yyyy-MM-dd');
  const defaultTo = format(today, 'yyyy-MM-dd');

  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);
  const [activeTab, setActiveTab] = useState('sales');

  // Sales tab queries
  const { data: stores, isLoading: storesLoading, refetch: refetchStores } = useQuery({
    queryKey: ['stores', dateFrom, dateTo],
    queryFn: () => fetchStores(dateFrom, dateTo),
    enabled: activeTab === 'sales',
  });

  const { data: orderStatus, isLoading: orderStatusLoading, refetch: refetchOrderStatus } = useQuery({
    queryKey: ['orderStatus', dateFrom, dateTo],
    queryFn: () => fetchOrderStatus(dateFrom, dateTo),
    enabled: activeTab === 'sales',
  });

  const { data: geographic, isLoading: geographicLoading, refetch: refetchGeographic } = useQuery({
    queryKey: ['geographic', dateFrom, dateTo],
    queryFn: () => fetchGeographic(dateFrom, dateTo),
    enabled: activeTab === 'sales',
  });

  // Products tab queries
  const { data: topSkus, isLoading: topSkusLoading, refetch: refetchTopSkus } = useQuery({
    queryKey: ['topSkus', dateFrom, dateTo],
    queryFn: () => fetchTopSkus(dateFrom, dateTo),
    enabled: activeTab === 'products',
  });

  const { data: skuProfitability, isLoading: skuProfitabilityLoading, refetch: refetchSkuProfitability } = useQuery({
    queryKey: ['skuProfitability', dateFrom, dateTo],
    queryFn: () => fetchSkuProfitability(dateFrom, dateTo),
    enabled: activeTab === 'products',
  });

  const { data: brandSales, isLoading: brandLoading, refetch: refetchBrandSales } = useQuery({
    queryKey: ['brandSales', dateFrom, dateTo],
    queryFn: () => fetchBrandSales(dateFrom, dateTo),
    enabled: activeTab === 'products',
  });

  const { data: categorySales, isLoading: categoryLoading, refetch: refetchCategorySales } = useQuery({
    queryKey: ['categorySales', dateFrom, dateTo],
    queryFn: () => fetchCategorySales(dateFrom, dateTo),
    enabled: activeTab === 'products',
  });

  const { data: catalog, isLoading: catalogLoading, refetch: refetchCatalog } = useQuery({
    queryKey: ['catalog'],
    queryFn: () => fetchCatalog(),
    enabled: activeTab === 'products',
  });

  // Customers tab queries
  const { data: customers, isLoading: customersLoading, refetch: refetchCustomers } = useQuery({
    queryKey: ['customers'],
    queryFn: () => fetchCustomers(),
    enabled: activeTab === 'customers',
  });

  const { data: segmentation, isLoading: segmentationLoading, refetch: refetchSegmentation } = useQuery({
    queryKey: ['segmentation', dateFrom, dateTo],
    queryFn: () => fetchCustomerSegmentation(dateFrom, dateTo),
    enabled: activeTab === 'customers',
  });

  // Operations tab queries
  const { data: refunds, isLoading: refundsLoading, refetch: refetchRefunds } = useQuery({
    queryKey: ['refunds', dateFrom, dateTo],
    queryFn: () => fetchRefunds(dateFrom, dateTo),
    enabled: activeTab === 'operations',
  });

  const { data: platformComparison, isLoading: platformLoading, refetch: refetchPlatform } = useQuery({
    queryKey: ['platformComparison', dateFrom, dateTo],
    queryFn: () => fetchPlatformComparison(dateFrom, dateTo),
    enabled: activeTab === 'operations',
  });

  const { data: taxReport, isLoading: taxReportLoading, refetch: refetchTaxReport } = useQuery({
    queryKey: ['taxReport', dateFrom, dateTo],
    queryFn: () => fetchTaxReport(dateFrom, dateTo),
    enabled: activeTab === 'operations',
  });

  const { data: syncStatus, isLoading: syncLoading, refetch: refetchSyncStatus } = useQuery({
    queryKey: ['syncStatus'],
    queryFn: () => fetchSyncStatus(),
    enabled: activeTab === 'operations',
    refetchInterval: activeTab === 'operations' ? 30000 : false,
  });

  // Export handlers
  const handleExport = async (type: string, filename: string) => {
    try {
      const response = await fetch(`/api/export/analytics?type=${type}&from=${dateFrom}&to=${dateTo}`);
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${filename}-${dateFrom}-${dateTo}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export. Please try again.');
    }
  };

  const handleReportExport = async (type: string, filename: string) => {
    try {
      const response = await fetch(`/api/export/reports?type=${type}&from=${dateFrom}&to=${dateTo}`);
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${filename}-${dateFrom}-${dateTo}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export. Please try again.');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
          Business Insights
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Comprehensive analytics and reports for your business
        </p>
      </div>

      {/* Date Range Picker */}
      <DateRangePicker
        from={dateFrom}
        to={dateTo}
        onChange={(from, to) => {
          setDateFrom(from);
          setDateTo(to);
        }}
      />

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        {/* Mobile-optimized tab list with horizontal scroll */}
        <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          <TabsList className="inline-flex w-max sm:w-auto h-auto p-1 gap-1">
            <TabsTrigger value="sales" className="flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm whitespace-nowrap">
              <BarChart3 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Sales</span>
            </TabsTrigger>
            <TabsTrigger value="products" className="flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm whitespace-nowrap">
              <Package className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Products</span>
            </TabsTrigger>
            <TabsTrigger value="customers" className="flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm whitespace-nowrap">
              <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Customers</span>
            </TabsTrigger>
            <TabsTrigger value="operations" className="flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm whitespace-nowrap">
              <AlertCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Operations</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ============ SALES TAB ============ */}
        <TabsContent value="sales" className="space-y-4 sm:space-y-6">
          {/* Sales by Store */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Sales by Store"
                icon={Store}
                onRefresh={() => refetchStores()}
                onExport={() => handleExport('stores', 'store-metrics')}
              />
            </CardHeader>
            <CardContent>
              {storesLoading ? (
                <div className="space-y-2">
                  {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : (
                <MobileTable
                  data={stores || []}
                  keyField="id"
                  columns={[
                    { 
                      key: 'storeName', 
                      label: 'Store',
                      render: (val, row) => (
                        <Link href={`/dashboard/stores/${row.id}`} className="text-primary hover:underline font-medium">
                          {val}
                        </Link>
                      )
                    },
                    { 
                      key: 'platform', 
                      label: 'Platform',
                      render: (val) => <Badge variant="outline">{val}</Badge>
                    },
                    { key: 'orders', label: 'Orders' },
                    { key: 'unitsSold', label: 'Units', render: (val) => val?.toLocaleString() },
                    { key: 'revenue', label: 'Revenue', render: (val) => formatCurrencyFull(val || 0) },
                  ]}
                />
              )}
            </CardContent>
          </Card>

          {/* Order Status */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Order Status Breakdown"
                icon={ShoppingCart}
                onRefresh={() => refetchOrderStatus()}
                onExport={() => handleExport('status', 'order-status')}
              />
            </CardHeader>
            <CardContent>
              {orderStatusLoading ? (
                <div className="space-y-2">
                  {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
                </div>
              ) : orderStatus && orderStatus.length > 0 ? (
                <div className="grid gap-2 sm:gap-3">
                  {orderStatus.map((status) => {
                    const statusLower = status.status.toLowerCase();
                    const getStatusStyle = () => {
                      if (statusLower.includes('paid') || statusLower.includes('completed') || statusLower.includes('complete') || statusLower.includes('success')) {
                        return { badge: 'bg-emerald-500 text-white border-emerald-500', border: 'border-emerald-500/30 bg-emerald-500/5' };
                      }
                      if (statusLower.includes('pending') || statusLower.includes('on-hold') || statusLower.includes('hold')) {
                        return { badge: 'bg-amber-500 text-white border-amber-500', border: 'border-amber-500/30 bg-amber-500/5' };
                      }
                      if (statusLower.includes('processing') || statusLower.includes('shipped') || statusLower.includes('in progress')) {
                        return { badge: 'bg-emerald-500 text-white border-emerald-500', border: 'border-emerald-500/30 bg-emerald-500/5' };
                      }
                      if (statusLower.includes('failed') || statusLower.includes('cancelled') || statusLower.includes('canceled') || statusLower.includes('refund')) {
                        return { badge: 'bg-red-500 text-white border-red-500', border: 'border-red-500/30 bg-red-500/5' };
                      }
                      return { badge: '', border: '' };
                    };
                    const styles = getStatusStyle();
                    return (
                      <div key={status.status} className={`flex justify-between items-center p-3 rounded-lg border ${styles.border}`}>
                        <div>
                          <Badge variant="outline" className={`mb-1 ${styles.badge}`}>{status.status}</Badge>
                          <div className="text-sm text-muted-foreground">{status.orders} orders</div>
                        </div>
                        <div className="text-right font-semibold">{formatCurrency(status.revenue)}</div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No status data available</p>
              )}
            </CardContent>
          </Card>

          {/* Geographic Distribution */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Geographic Distribution"
                icon={Globe}
                onRefresh={() => refetchGeographic()}
                onExport={() => handleExport('geographic', 'geographic-analytics')}
              />
            </CardHeader>
            <CardContent>
              {geographicLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : geographic ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {/* By Country */}
                  <div>
                    <h4 className="font-semibold mb-3 text-sm">Top Countries</h4>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {geographic.byCountry.slice(0, 8).map((country) => (
                        <div key={country.country} className="flex justify-between items-center p-2 rounded border text-sm">
                          <div>
                            <div className="font-medium">{country.country}</div>
                            <div className="text-xs text-muted-foreground">{country.orders} orders</div>
                          </div>
                          <div className="text-right font-semibold">{formatCurrency(country.revenue)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* By State */}
                  <div>
                    <h4 className="font-semibold mb-3 text-sm">Top States/Regions</h4>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {geographic.byState.slice(0, 8).map((state, idx) => (
                        <div key={`${state.country}-${state.state}-${idx}`} className="flex justify-between items-center p-2 rounded border text-sm">
                          <div>
                            <div className="font-medium text-sm">{state.state}</div>
                            <div className="text-xs text-muted-foreground">{state.orders} orders</div>
                          </div>
                          <div className="text-right font-semibold text-sm">{formatCurrency(state.revenue)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No geographic data available</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============ PRODUCTS TAB ============ */}
        <TabsContent value="products" className="space-y-4 sm:space-y-6">
          {/* Product Profitability */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Product Profitability"
                icon={Package}
                onRefresh={() => refetchSkuProfitability()}
                onExport={() => handleExport('skus', 'sku-profitability')}
              />
            </CardHeader>
            <CardContent>
              {skuProfitabilityLoading ? (
                <div className="space-y-2">
                  {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : (
                <MobileTable
                  data={skuProfitability || []}
                  keyField="sku"
                  columns={[
                    { 
                      key: 'sku', 
                      label: 'SKU',
                      render: (val, row) => (
                        <div>
                          <CopyableText value={val}><span className="font-mono text-xs">{val}</span></CopyableText>
                          {row.title && <div className="text-xs text-muted-foreground truncate max-w-[120px] sm:max-w-[200px]">{row.title}</div>}
                        </div>
                      )
                    },
                    { key: 'unitsSold', label: 'Units', render: (val) => val?.toLocaleString() },
                    { key: 'revenue', label: 'Revenue', render: (val) => formatCurrency(val || 0) },
                    { key: 'cogs', label: 'COGS', render: (val) => <span className="text-red-600">{formatCurrency(val || 0)}</span> },
                    { key: 'grossProfit', label: 'Profit', render: (val) => <span className="text-emerald-600">{formatCurrency(val || 0)}</span> },
                    { 
                      key: 'marginPercent', 
                      label: 'Margin',
                      render: (val) => (
                        <Badge variant={val >= 30 ? 'default' : 'outline'} className={val >= 30 ? 'bg-emerald-500' : ''}>
                          {(val || 0).toFixed(1)}%
                        </Badge>
                      )
                    },
                  ]}
                />
              )}
            </CardContent>
          </Card>

          {/* Top SKUs by Revenue */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Top Products by Revenue"
                icon={TrendingUp}
                onRefresh={() => refetchTopSkus()}
              />
            </CardHeader>
            <CardContent>
              {topSkusLoading ? (
                <div className="space-y-2">
                  {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
                </div>
              ) : (
                <MobileTable
                  data={topSkus?.slice(0, 10) || []}
                  keyField="sku"
                  columns={[
                    { key: 'sku', label: 'SKU', render: (val) => <span className="font-mono text-xs">{val}</span> },
                    { key: 'unitsSold', label: 'Units', render: (val) => val?.toLocaleString() },
                    { key: 'orders', label: 'Orders' },
                    { key: 'revenue', label: 'Revenue', render: (val) => formatCurrency(val || 0) },
                  ]}
                />
              )}
            </CardContent>
          </Card>

          {/* Sales by Brand & Category */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <SectionHeader title="Sales by Brand" onRefresh={() => refetchBrandSales()} />
              </CardHeader>
              <CardContent>
                {brandLoading ? (
                  <Skeleton className="h-48 w-full" />
                ) : brandSales && brandSales.length > 0 ? (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {brandSales.map((brand) => (
                      <div key={brand.brand} className="flex justify-between items-center p-2 rounded border text-sm">
                        <div>
                          <div className="font-medium">{brand.brand}</div>
                          <div className="text-xs text-muted-foreground">{brand.unitsSold.toLocaleString()} units</div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold">{formatCurrency(brand.revenue)}</div>
                          <div className={`text-xs ${brand.marginPercent >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {brand.marginPercent.toFixed(1)}% margin
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-center py-8 text-sm">No brand data available</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <SectionHeader title="Sales by Category" onRefresh={() => refetchCategorySales()} />
              </CardHeader>
              <CardContent>
                {categoryLoading ? (
                  <Skeleton className="h-48 w-full" />
                ) : categorySales && categorySales.length > 0 ? (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {categorySales.map((category) => (
                      <div key={category.category} className="flex justify-between items-center p-2 rounded border text-sm">
                        <div>
                          <div className="font-medium">{category.category}</div>
                          <div className="text-xs text-muted-foreground">{category.unitsSold.toLocaleString()} units</div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold">{formatCurrency(category.revenue)}</div>
                          <div className={`text-xs ${category.marginPercent >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {category.marginPercent.toFixed(1)}% margin
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-center py-8 text-sm">No category data available</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Catalog Analysis */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Catalog Analysis"
                onRefresh={() => refetchCatalog()}
                onExport={() => handleReportExport('catalog', 'catalog-report')}
              />
            </CardHeader>
            <CardContent>
              {catalogLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : catalog ? (
                <div className="space-y-4">
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {catalog.byCategory.slice(0, 6).map((cat) => (
                      <div key={cat.category} className="p-3 rounded-lg border">
                        <div className="font-medium text-sm">{cat.category}</div>
                        <div className="text-xs text-muted-foreground">{cat.skuCount} SKUs</div>
                        <div className="text-sm font-semibold mt-1">{formatCurrency(cat.totalRevenue)}</div>
                      </div>
                    ))}
                  </div>
                  {catalog.inactiveSkus.length > 0 && (
                    <div className="pt-3 border-t">
                      <p className="text-sm text-muted-foreground">
                        <AlertCircle className="h-4 w-4 inline mr-1" />
                        {catalog.inactiveSkus.length} SKUs with no sales history
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No catalog data available</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============ CUSTOMERS TAB ============ */}
        <TabsContent value="customers" className="space-y-4 sm:space-y-6">
          {/* Top Customers */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Top Customers"
                icon={Users}
                onRefresh={() => refetchCustomers()}
                onExport={() => handleExport('customers', 'top-customers')}
              />
            </CardHeader>
            <CardContent>
              {customersLoading ? (
                <div className="space-y-2">
                  {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : customers && customers.topCustomers.length > 0 ? (
                <div className="space-y-3">
                  {customers.topCustomers.map((customer) => (
                    <div key={customer.id} className="flex justify-between items-center p-3 rounded-lg border">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">
                          <CopyableText value={customer.name || customer.email || null}>
                            {customer.name || customer.email || 'Unknown'}
                          </CopyableText>
                        </div>
                        <div className="text-sm text-muted-foreground">{customer.totalOrders} orders</div>
                      </div>
                      <div className="text-right ml-4">
                        <div className="font-semibold">
                          <CopyableText value={customer.totalRevenue} copyRawValue>
                            {formatCurrencyFull(customer.totalRevenue)}
                          </CopyableText>
                        </div>
                      </div>
                    </div>
                  ))}
                  <div className="pt-3 border-t grid gap-2 sm:grid-cols-3 text-sm">
                    <div>
                      <span className="text-muted-foreground">Total Customers:</span>{' '}
                      <span className="font-medium">{customers.stats.totalCustomers}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Avg LTV:</span>{' '}
                      <span className="font-medium">{formatCurrency(customers.stats.avgLTV)}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Avg Orders:</span>{' '}
                      <span className="font-medium">{customers.stats.avgOrders.toFixed(1)}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No customer data available</p>
              )}
            </CardContent>
          </Card>

          {/* Customer Segmentation */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Customer Segmentation"
                onRefresh={() => refetchSegmentation()}
                onExport={() => handleReportExport('segmentation', 'customer-segmentation')}
              />
            </CardHeader>
            <CardContent>
              {segmentationLoading ? (
                <Skeleton className="h-48 w-full" />
              ) : segmentation ? (
                <div className="space-y-6">
                  {/* Segments */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {segmentation.segments.map((segment) => (
                      <div key={segment.segment} className="p-3 sm:p-4 rounded-lg border">
                        <div className="text-xs sm:text-sm font-medium mb-2">{segment.segment}</div>
                        <div className="text-xl sm:text-2xl font-bold">{segment.customerCount}</div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {formatCurrency(segment.avgRevenue)} avg LTV
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatCurrency(segment.totalRevenue)} total
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* LTV Distribution */}
                  <div>
                    <h4 className="font-semibold mb-3 text-sm">LTV Distribution</h4>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {segmentation.ltvDistribution.map((ltv) => (
                        <div key={ltv.range} className="p-3 rounded-lg border">
                          <div className="font-medium text-sm">{ltv.range}</div>
                          <div className="text-xs text-muted-foreground">{ltv.customerCount} customers</div>
                          <div className="text-sm font-semibold mt-1">{formatCurrency(ltv.totalRevenue)}</div>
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
        </TabsContent>

        {/* ============ OPERATIONS TAB ============ */}
        <TabsContent value="operations" className="space-y-4 sm:space-y-6">
          {/* Refund & Fulfillment */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Refund & Fulfillment Analysis"
                icon={TrendingDown}
                onRefresh={() => refetchRefunds()}
                onExport={() => handleReportExport('refunds', 'refunds-report')}
              />
            </CardHeader>
            <CardContent>
              {refundsLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : refunds ? (
                <div className="space-y-4">
                  <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                    <MetricCard
                      label="Fulfillment Rate"
                      value={`${refunds.summary.fulfillmentRate.toFixed(1)}%`}
                      subtext={`${refunds.summary.successfulOrders} / ${refunds.summary.totalOrders} orders`}
                      variant="success"
                    />
                    <MetricCard
                      label="Refund Rate"
                      value={`${refunds.summary.refundRate.toFixed(1)}%`}
                      subtext={`${refunds.summary.refundedOrders} refunded`}
                      variant="danger"
                    />
                    <MetricCard
                      label="Successful Revenue"
                      value={formatCurrency(refunds.summary.successfulRevenue)}
                      variant="success"
                    />
                    <MetricCard
                      label="Refunded Revenue"
                      value={formatCurrency(refunds.summary.refundedRevenue)}
                      variant="danger"
                    />
                  </div>

                  <div>
                    <h4 className="font-semibold mb-3 text-sm">Status Breakdown</h4>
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
                            return { badge: 'bg-emerald-500 text-white border-emerald-500', border: 'border-emerald-500/30 bg-emerald-500/5' };
                          }
                          if (statusLower.includes('failed') || statusLower.includes('cancelled') || statusLower.includes('canceled') || statusLower.includes('refund')) {
                            return { badge: 'bg-red-500 text-white border-red-500', border: 'border-red-500/30 bg-red-500/5' };
                          }
                          return { badge: '', border: '' };
                        };
                        const styles = getStatusStyle();
                        return (
                          <div key={status.status} className={`flex justify-between items-center p-3 rounded-lg border ${styles.border}`}>
                            <div>
                              <Badge variant="outline" className={`mb-1 ${styles.badge}`}>{status.status}</Badge>
                              <div className="text-sm text-muted-foreground">{status.orders} orders</div>
                            </div>
                            <div className="text-right font-semibold">{formatCurrency(status.revenue)}</div>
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

          {/* Platform Comparison */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Platform & Store Performance"
                icon={Store}
                onRefresh={() => refetchPlatform()}
                onExport={() => handleReportExport('platform', 'platform-comparison')}
              />
            </CardHeader>
            <CardContent>
              {platformLoading ? (
                <Skeleton className="h-48 w-full" />
              ) : platformComparison ? (
                <div className="space-y-6">
                  {/* By Platform */}
                  <div>
                    <h4 className="font-semibold mb-3 text-sm">By Platform</h4>
                    <MobileTable
                      data={platformComparison.byPlatform}
                      keyField="platform"
                      columns={[
                        { key: 'platform', label: 'Platform' },
                        { key: 'stores', label: 'Stores' },
                        { key: 'revenue', label: 'Revenue', render: (val) => formatCurrency(val || 0) },
                        { key: 'orders', label: 'Orders' },
                        { key: 'avgOrderValue', label: 'AOV', render: (val) => formatCurrency(val || 0) },
                      ]}
                    />
                  </div>

                  {/* By Store */}
                  <div>
                    <h4 className="font-semibold mb-3 text-sm">Top Stores</h4>
                    <MobileTable
                      data={platformComparison.byStore.slice(0, 5)}
                      keyField="storeId"
                      columns={[
                        { key: 'storeName', label: 'Store' },
                        { key: 'platform', label: 'Platform', render: (val) => <PlatformBadge platform={val} /> },
                        { key: 'revenue', label: 'Revenue', render: (val) => formatCurrency(val || 0) },
                        { key: 'grossProfit', label: 'Profit', render: (val) => <span className="text-emerald-600">{formatCurrency(val || 0)}</span> },
                        { 
                          key: 'marginPercent', 
                          label: 'Margin',
                          render: (val) => (
                            <Badge variant={val >= 30 ? 'default' : 'outline'} className={val >= 30 ? 'bg-emerald-500' : ''}>
                              {(val || 0).toFixed(1)}%
                            </Badge>
                          )
                        },
                      ]}
                    />
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No platform data available</p>
              )}
            </CardContent>
          </Card>

          {/* Tax Report */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Sales Tax Report"
                icon={Wallet}
                onRefresh={() => refetchTaxReport()}
                onExport={() => handleExport('tax', 'tax-report')}
              />
            </CardHeader>
            <CardContent>
              {taxReportLoading ? (
                <Skeleton className="h-48 w-full" />
              ) : taxReport ? (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3 p-4 rounded-lg bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/20">
                    <div>
                      <div className="text-xs sm:text-sm text-muted-foreground">Total Tax Collected</div>
                      <div className="text-lg sm:text-2xl font-bold">{formatCurrencyFull(taxReport.totalTax)}</div>
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm text-muted-foreground">Total Revenue</div>
                      <div className="text-lg sm:text-2xl font-bold">{formatCurrencyFull(taxReport.totalRevenue)}</div>
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm text-muted-foreground">Average Tax Rate</div>
                      <div className="text-lg sm:text-2xl font-bold">{taxReport.averageTaxRate.toFixed(2)}%</div>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-3 text-sm">By Country</h4>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {taxReport.byCountry.slice(0, 8).map((country) => (
                          <div key={country.country} className="flex justify-between items-center p-2 rounded border text-sm">
                            <div>
                              <div className="font-medium">{country.country}</div>
                              <div className="text-xs text-muted-foreground">{country.orderCount} orders</div>
                            </div>
                            <div className="text-right">
                              <div className="font-semibold">{formatCurrency(country.taxCollected)}</div>
                              <div className="text-xs text-muted-foreground">{country.taxPercent.toFixed(2)}%</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-3 text-sm">By State</h4>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {taxReport.byState.slice(0, 8).map((state, idx) => (
                          <div key={`${state.country}-${state.state}-${idx}`} className="flex justify-between items-center p-2 rounded border text-sm">
                            <div>
                              <div className="font-medium">{state.state}</div>
                              <div className="text-xs text-muted-foreground">{state.orderCount} orders</div>
                            </div>
                            <div className="text-right">
                              <div className="font-semibold">{formatCurrency(state.taxCollected)}</div>
                              <div className="text-xs text-muted-foreground">{state.taxPercent.toFixed(2)}%</div>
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

          {/* Sync Status */}
          <Card>
            <CardHeader>
              <SectionHeader
                title="Sync Health Monitoring"
                icon={AlertCircle}
                onRefresh={() => refetchSyncStatus()}
                onExport={() => handleReportExport('sync', 'sync-status')}
              />
            </CardHeader>
            <CardContent>
              {syncLoading ? (
                <Skeleton className="h-48 w-full" />
              ) : syncStatus ? (
                <div className="space-y-4">
                  <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                    <MetricCard
                      label="Success Rate"
                      value={`${syncStatus.health.successRate.toFixed(1)}%`}
                      subtext={`${syncStatus.health.successfulSyncs} / ${syncStatus.health.totalSyncs} syncs`}
                      variant="success"
                    />
                    <MetricCard
                      label="Failed Syncs"
                      value={syncStatus.health.failedSyncs}
                      variant={syncStatus.health.failedSyncs > 0 ? 'danger' : 'default'}
                    />
                    <MetricCard
                      label="Avg Duration"
                      value={`${Math.round(syncStatus.health.avgDurationSeconds)}s`}
                    />
                    <MetricCard
                      label="Active Stores"
                      value={syncStatus.checkpoints.length}
                    />
                  </div>

                  {/* Store Sync Status */}
                  <div>
                    <h4 className="font-semibold mb-3 text-sm">Store Sync Status</h4>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {syncStatus.checkpoints.map((checkpoint) => {
                        const isStale = checkpoint.hoursSinceSync > 24;
                        return (
                          <div
                            key={checkpoint.storeId}
                            className={`flex justify-between items-center p-3 rounded-lg border ${
                              isStale ? 'border-orange-500/50 bg-orange-500/10' : ''
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-medium text-sm truncate">{checkpoint.storeName}</div>
                              <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                                <PlatformBadge platform={checkpoint.platform} />
                                <span className="hidden sm:inline">
                                  Last: {format(new Date(checkpoint.lastSyncedAt), 'MMM dd, HH:mm')}
                                </span>
                              </div>
                            </div>
                            <div className="text-right ml-2">
                              {isStale ? (
                                <Badge variant="destructive" className="text-xs">{checkpoint.hoursSinceSync}h ago</Badge>
                              ) : (
                                <Badge variant="default" className="bg-emerald-500 text-xs">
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

                  {/* Recent Syncs */}
                  {syncStatus.recentSyncs.length > 0 && (
                    <div>
                      <h4 className="font-semibold mb-3 text-sm">Recent Sync Logs</h4>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {syncStatus.recentSyncs.slice(0, 5).map((sync) => (
                          <div key={sync.id} className="flex justify-between items-center p-2 rounded border text-sm">
                            <div>
                              <div className="font-medium text-xs">{sync.runType}</div>
                              <div className="text-xs text-muted-foreground">
                                {format(new Date(sync.startedAt), 'MMM dd, HH:mm')}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {sync.status === 'success' ? (
                                <Badge variant="default" className="bg-emerald-500 text-xs">
                                  <CheckCircle className="h-3 w-3 mr-1" />
                                  OK
                                </Badge>
                              ) : sync.status === 'failed' ? (
                                <Badge variant="destructive" className="text-xs">
                                  <XCircle className="h-3 w-3 mr-1" />
                                  Fail
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-xs">
                                  <Clock className="h-3 w-3 mr-1" />
                                  {sync.status}
                                </Badge>
                              )}
                              {sync.duration && (
                                <span className="text-xs text-muted-foreground">{sync.duration}s</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No sync data available</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

