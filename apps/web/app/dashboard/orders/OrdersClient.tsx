'use client';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { DateRangePicker } from '@/components/dashboard/DateRangePicker';
import { AdvancedFilters, type FilterState } from '@/components/dashboard/AdvancedFilters';
import { format, subDays, startOfToday } from 'date-fns';
import Link from 'next/link';
import type { OrderWithItems, PaginatedResponse, APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';
import { DropdownMenu, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Eye, ExternalLink, Package, FileText, Download, ArrowUpDown, ArrowUp, ArrowDown, RefreshCw, AlertTriangle, X } from 'lucide-react';

async function fetchOrders(params: {
  from?: string;
  to?: string;
  statuses?: string[];
  platforms?: string[];
  marginFilter?: 'negative' | 'positive' | 'zero';
  orderSource?: 'platform' | 'custom' | 'all';
  limit?: number;
  offset?: number;
}): Promise<PaginatedResponse<OrderWithItems>> {
  const queryParams = new URLSearchParams();
  if (params.from) queryParams.set('from', params.from);
  if (params.to) queryParams.set('to', params.to);
  if (params.statuses && params.statuses.length > 0) {
    queryParams.set('statuses', params.statuses.join(','));
  }
  if (params.platforms && params.platforms.length > 0) {
    queryParams.set('platforms', params.platforms.join(','));
  }
  if (params.marginFilter) {
    queryParams.set('marginFilter', params.marginFilter);
  }
  if (params.orderSource) {
    queryParams.set('orderSource', params.orderSource);
  }
  queryParams.set('limit', (params.limit || 50).toString());
  queryParams.set('offset', (params.offset || 0).toString());

  const response = await fetch(`/api/orders?${queryParams}`);
  const contentType = response.headers.get('content-type');
  
  // Check if response is OK before parsing JSON
  if (!response.ok) {
    let errorMessage = `Error loading orders: ${response.status} ${response.statusText}`;
    
    // Try to extract error message from JSON response if available
    if (contentType && contentType.includes('application/json')) {
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorData.message || errorMessage;
      } catch {
        // If JSON parsing fails, use the status text
      }
    } else {
      // If response is not JSON (e.g., HTML error page), provide a helpful message
      try {
        const text = await response.text();
        if (text.includes('<!DOCTYPE') || text.includes('<html')) {
          errorMessage = `Error loading orders: Server returned an HTML error page (${response.status}). This usually indicates a server error. Please try again or contact support.`;
        } else {
          errorMessage = `Error loading orders: ${text.substring(0, 200)}`;
        }
      } catch {
        // If text parsing also fails, use the status text
      }
    }
    
    throw new Error(errorMessage);
  }
  
  // Verify Content-Type is JSON before parsing
  if (!contentType || !contentType.includes('application/json')) {
    try {
      const text = await response.text();
      throw new Error(`Error loading orders: Expected JSON response but received ${contentType || 'unknown content type'}. Response: ${text.substring(0, 200)}`);
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(`Error loading orders: Expected JSON response but received ${contentType || 'unknown content type'}`);
    }
  }
  
  const result: APIResponse<PaginatedResponse<OrderWithItems>> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch orders');
  }
  return result.data;
}

export function OrdersClient() {
  const today = startOfToday();
  const defaultFrom = format(subDays(today, 30), 'yyyy-MM-dd');
  const defaultTo = format(today, 'yyyy-MM-dd');

  const searchParams = useSearchParams();
  const router = useRouter();

  const [page, setPage] = useState(0);
  const [dateFrom, setDateFrom] = useState<string | undefined>(undefined);
  const [dateTo, setDateTo] = useState<string | undefined>(undefined);
  // Default filter to "paid" status (normalized)
  const [filters, setFilters] = useState<FilterState>({ status: ['paid'] });
  // Multi-sort state: array of { column, direction }
  type SortColumn = 'orderNumber' | 'platform' | 'customerName' | 'placedAt' | 'status' | 'totalGross';
  type SortDirection = 'asc' | 'desc';
  const [sorts, setSorts] = useState<Array<{ column: SortColumn; direction: SortDirection }>>([]);
  const limit = 50;

  // Read URL params on mount (marginFilter and orderSource)
  useEffect(() => {
    const urlMarginFilter = searchParams.get('marginFilter');
    const urlOrderSource = searchParams.get('orderSource');
    
    let newFilters: FilterState = { status: ['paid'] };
    
    if (urlMarginFilter === 'negative' || urlMarginFilter === 'positive' || urlMarginFilter === 'zero') {
      // Clear date filters when filtering by margin (show all-time negative margin orders)
      setDateFrom(undefined);
      setDateTo(undefined);
      // Also clear status filter to show all statuses and set margin filter
      newFilters = { status: [], margin: urlMarginFilter };
    }
    
    if (urlOrderSource === 'custom' || urlOrderSource === 'platform') {
      newFilters = { ...newFilters, orderSource: urlOrderSource };
    }
    
    if (urlMarginFilter || urlOrderSource) {
      setFilters(newFilters);
    }
  }, [searchParams]);

  // Fetch all available statuses from API
  const { data: availableStatusesData, isLoading: isLoadingStatuses, error: statusesError } = useQuery({
    queryKey: ['order-statuses'],
    queryFn: async () => {
      const response = await fetch('/api/orders/statuses');
      const contentType = response.headers.get('content-type');
      
      // Check if response is OK before parsing JSON
      if (!response.ok) {
        let errorMessage = `Failed to fetch statuses: ${response.status} ${response.statusText}`;
        
        // Try to extract error message from JSON response if available
        if (contentType && contentType.includes('application/json')) {
          try {
            const errorData = await response.json();
            errorMessage = errorData.error || errorData.message || errorMessage;
          } catch {
            // If JSON parsing fails, use the status text
          }
        } else {
          // If response is not JSON (e.g., HTML error page), provide a helpful message
          try {
            const text = await response.text();
            if (text.includes('<!DOCTYPE') || text.includes('<html')) {
              errorMessage = `Failed to fetch statuses: Server returned an HTML error page (${response.status}). This usually indicates a server error.`;
            } else {
              errorMessage = `Failed to fetch statuses: ${text.substring(0, 200)}`;
            }
          } catch {
            // If text parsing also fails, use the status text
          }
        }
        
        throw new Error(errorMessage);
      }
      
      // Verify Content-Type is JSON before parsing
      if (!contentType || !contentType.includes('application/json')) {
        try {
          const text = await response.text();
          throw new Error(`Failed to fetch statuses: Expected JSON response but received ${contentType || 'unknown content type'}. Response: ${text.substring(0, 200)}`);
        } catch (error) {
          if (error instanceof Error) {
            throw error;
          }
          throw new Error(`Failed to fetch statuses: Expected JSON response but received ${contentType || 'unknown content type'}`);
        }
      }
      
      const result = await response.json();
      if (!result.success || !result.data) {
        throw new Error(result.error || 'Failed to fetch statuses');
      }
      return result.data as string[];
    },
    retry: 2,
  });

  const availableStatuses = (availableStatusesData || []).sort();
  
  // Fallback: if statuses fail to load, show common statuses
  const fallbackStatuses = ['paid', 'processing', 'pending', 'cancelled', 'refunded', 'failed', 'on_hold'];
  const displayStatuses = availableStatuses.length > 0 ? availableStatuses : fallbackStatuses;
  
  // Debug: log statuses for troubleshooting
  if (process.env.NODE_ENV === 'development') {
    console.log('Available statuses:', availableStatuses);
    console.log('Display statuses:', displayStatuses);
    console.log('Current filters:', filters);
  }

  const availablePlatforms = ['woocommerce', 'shopify', 'amazon', 'walmart', 'stripe'];

  const { data: rawData, isLoading, error, refetch } = useQuery({
    queryKey: ['orders', page, dateFrom, dateTo, filters.status, filters.platform, filters.margin, filters.orderSource],
    queryFn: () => fetchOrders({
      from: filters.dateFrom || dateFrom,
      to: filters.dateTo || dateTo,
      statuses: filters.status,
      platforms: filters.platform,
      marginFilter: filters.margin,
      orderSource: filters.orderSource,
      limit,
      offset: page * limit,
    }),
  });

  // Apply client-side sorting
  const data = rawData ? {
    ...rawData,
    items: [...rawData.items].sort((a, b) => {
      if (sorts.length === 0) return 0;
      
      for (const sort of sorts) {
        let comparison = 0;
        
        switch (sort.column) {
          case 'orderNumber':
            const aOrderNum = a.orderNumber || a.externalOrderId || '';
            const bOrderNum = b.orderNumber || b.externalOrderId || '';
            comparison = aOrderNum.localeCompare(bOrderNum);
            break;
          case 'platform':
            const aPlatform = a.platform || '';
            const bPlatform = b.platform || '';
            comparison = aPlatform.localeCompare(bPlatform);
            break;
          case 'customerName':
            const aCustomer = a.customerName || a.customerEmail || '';
            const bCustomer = b.customerName || b.customerEmail || '';
            comparison = aCustomer.localeCompare(bCustomer);
            break;
          case 'placedAt':
            comparison = new Date(a.placedAt).getTime() - new Date(b.placedAt).getTime();
            break;
          case 'status':
            const aStatus = a.status || '';
            const bStatus = b.status || '';
            comparison = aStatus.localeCompare(bStatus);
            break;
          case 'totalGross':
            const aTotal = a.totalGross ?? 0;
            const bTotal = b.totalGross ?? 0;
            comparison = aTotal - bTotal;
            break;
        }
        
        if (comparison !== 0) {
          return sort.direction === 'asc' ? comparison : -comparison;
        }
      }
      
      return 0;
    })
  } : rawData;

  const formatCurrency = (value: number | null) => {
    if (value === null) return '—';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  };

  // Get platform label and color
  const getPlatformInfo = (platform: string | null | undefined, isCustomOrder?: boolean) => {
    // Handle custom orders (Stripe)
    if (isCustomOrder || platform?.toLowerCase() === 'stripe') {
      return { label: 'STRIPE', color: 'bg-indigo-600 text-white border-indigo-700' };
    }
    switch (platform?.toLowerCase()) {
      case 'woocommerce':
        return { label: 'WOO', color: 'bg-purple-600 text-white border-purple-700' };
      case 'shopify':
        return { label: 'SHOP', color: 'bg-green-600 text-white border-green-700' };
      case 'walmart':
        return { label: 'WMT', color: 'bg-blue-600 text-white border-blue-700' };
      case 'amazon':
        return { label: 'AMZ', color: 'bg-orange-600 text-white border-orange-700' };
      default:
        return { label: '—', color: 'bg-gray-100 text-gray-800 border-gray-300' };
    }
  };

  // Get status display label (capitalize first letter)
  const getStatusLabel = (status: string) => {
    if (!status) return 'Unknown';
    return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
  };

  // Get status color
  const getStatusColor = (status: string) => {
    const statusLower = status.toLowerCase();
    if (statusLower === 'paid') {
      return 'bg-green-100 text-green-800 border-green-300';
    }
    if (statusLower === 'processing') {
      return 'bg-yellow-100 text-yellow-800 border-yellow-300';
    }
    if (statusLower === 'pending') {
      return 'bg-yellow-100 text-yellow-800 border-yellow-300';
    }
    if (statusLower === 'cancelled' || statusLower === 'refunded' || statusLower === 'failed') {
      return 'bg-red-100 text-red-800 border-red-300';
    }
    if (statusLower === 'on_hold') {
      return 'bg-orange-100 text-orange-800 border-orange-300';
    }
    return 'bg-gray-100 text-gray-800 border-gray-300';
  };

  // Handle column sort
  const handleSort = (column: SortColumn) => {
    setSorts((currentSorts) => {
      const existingIndex = currentSorts.findIndex(s => s.column === column);
      
      if (existingIndex >= 0) {
        const existing = currentSorts[existingIndex];
        // Cycle: asc -> desc -> remove
        if (existing.direction === 'asc') {
          // Change to desc
          const newSorts = [...currentSorts];
          newSorts[existingIndex] = { ...existing, direction: 'desc' };
          return newSorts;
        } else {
          // Remove this sort
          return currentSorts.filter((_, i) => i !== existingIndex);
        }
      } else {
        // Add new sort (asc by default)
        return [...currentSorts, { column, direction: 'asc' }];
      }
    });
  };

  // Get sort icon for a column
  const getSortIcon = (column: SortColumn) => {
    const sort = sorts.find(s => s.column === column);
    if (!sort) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-50" />;
    if (sort.direction === 'asc') return <ArrowUp className="h-3 w-3 ml-1" />;
    return <ArrowDown className="h-3 w-3 ml-1" />;
  };

  // Get external order URL
  const getExternalOrderUrl = (order: OrderWithItems): string | null => {
    if (!order.platform) return null;
    
    const platform = order.platform.toLowerCase();
    const orderNumber = order.orderNumber || order.externalOrderId;
    
    if (platform === 'shopify') {
      // Shopify admin URL format: https://{store}.myshopify.com/admin/orders/{order_id}
      // We'd need store domain from store config, but for now return null
      return null;
    }
    if (platform === 'woocommerce') {
      // WooCommerce admin URL format: {store_url}/wp-admin/post.php?post={order_id}&action=edit
      // We'd need store URL from store config, but for now return null
      return null;
    }
    if (platform === 'amazon') {
      return `https://sellercentral.amazon.com/orders-v3/order/${orderNumber}`;
    }
    if (platform === 'walmart') {
      return `https://seller.walmart.com/orders/${orderNumber}`;
    }
    return null;
  };

  const handleExport = async () => {
    try {
      const queryParams = new URLSearchParams();
      if (filters.dateFrom || dateFrom) {
        queryParams.set('from', filters.dateFrom || dateFrom || defaultFrom);
      }
      if (filters.dateTo || dateTo) {
        queryParams.set('to', filters.dateTo || dateTo || defaultTo);
      }
      if (filters.status && filters.status.length > 0) {
        queryParams.set('statuses', filters.status.join(','));
      }
      if (filters.platform && filters.platform.length > 0) {
        queryParams.set('platforms', filters.platform.join(','));
      }

      const response = await fetch(`/api/export/orders?${queryParams}`);
      if (!response.ok) {
        throw new Error('Failed to export orders');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `orders-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export orders. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[24px] font-bold tracking-tight">Orders</h2>
        </div>
        <div className="flex items-center gap-2">
          <Button 
            onClick={() => refetch()} 
            variant="outline" 
            size="sm"
            title="Refresh data"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button onClick={handleExport} variant="outline" size="sm" title="Export CSV">
            <Download className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <DateRangePicker
          from={filters.dateFrom || dateFrom || defaultFrom}
          to={filters.dateTo || dateTo || defaultTo}
          onChange={(from, to) => {
            setDateFrom(from);
            setDateTo(to);
            setFilters({ ...filters, dateFrom: from, dateTo: to });
            setPage(0);
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <AdvancedFilters
            filters={filters}
            onFiltersChange={(newFilters) => {
              // Check if margin changed to negative
              if (newFilters.margin === 'negative' && filters.margin !== 'negative') {
                // Switching to negative margin: clear dates and status
                const updatedFilters: FilterState = {
                  ...newFilters,
                  dateFrom: undefined,
                  dateTo: undefined,
                  status: [],
                };
                setFilters(updatedFilters);
                setDateFrom(undefined);
                setDateTo(undefined);
                router.push('/dashboard/orders?marginFilter=negative');
              } else if (filters.margin === 'negative' && newFilters.margin !== 'negative') {
                // Clearing negative margin
                setFilters(newFilters);
                router.push('/dashboard/orders');
              } else {
                setFilters(newFilters);
              }
              setPage(0);
            }}
            availableStatuses={displayStatuses}
            availablePlatforms={availablePlatforms}
            showDateRange={false} // DateRangePicker handles dates
            showOrderSource={true} // Enable order source filter
          />
        </div>
        {filters.margin === 'negative' && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800">
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
            <span className="text-sm text-red-700 dark:text-red-300">
              Showing orders with negative margin (all time). These orders are losing money.
            </span>
          </div>
        )}
        {statusesError && (
          <div className="text-sm text-yellow-600 dark:text-yellow-400">
            Note: Using default status filters. {statusesError instanceof Error ? statusesError.message : 'Failed to load statuses'}
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Orders</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-8">
              <p className="text-destructive mb-2">Error loading orders</p>
              <p className="text-sm text-muted-foreground">
                {error instanceof Error ? error.message : 'Unknown error occurred'}
              </p>
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground mb-2">No orders found</p>
              <p className="text-sm text-muted-foreground">
                {dateFrom || dateTo
                  ? 'Try adjusting your date range or check back later.'
                  : 'Orders will appear here once they are synced from your stores.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards - Clean card layout for small screens */}
              <div className="lg:hidden space-y-3">
                {data.items.map((order) => {
                  const isCustomOrder = (order as any).isCustomOrder === true;
                  const platformInfo = getPlatformInfo(order.platform, isCustomOrder);
                  const statusColor = getStatusColor(order.status || 'unknown');
                  const externalUrl = getExternalOrderUrl(order);
                  
                  return (
                    <div key={order.id} className="border rounded-lg shadow-sm bg-card p-4 space-y-3">
                      {/* Header with order number and platform */}
                      <div className="flex items-center justify-between gap-2 pb-2 border-b">
                        <CopyableText value={order.orderNumber || order.externalOrderId || order.id} mobileIconRight>
                          <Link
                            href={`/dashboard/orders/${order.id}`}
                            className="text-primary hover:underline font-semibold text-base font-mono"
                          >
                            {order.orderNumber || order.externalOrderId || `#${order.id}`}
                          </Link>
                        </CopyableText>
                        <div className="flex items-center gap-2">
                          <Badge className={`${platformInfo.color} border font-normal text-xs`}>
                            {platformInfo.label}
                          </Badge>
                          <Badge className={`${statusColor} border text-xs font-normal`}>
                            {getStatusLabel(order.status || 'unknown')}
                          </Badge>
                        </div>
                      </div>
                      {/* Customer and date */}
                      <div className="space-y-1.5 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground text-xs">Customer</span>
                          <span className="text-xs truncate max-w-[200px]">
                            {order.customerName || order.customerEmail || '—'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground text-xs">Date</span>
                          <span className="text-xs">{format(new Date(order.placedAt), 'MMM dd, yyyy')}</span>
                        </div>
                      </div>
                      {/* Total and margin footer */}
                      <div className="flex items-center justify-between text-xs pt-2 border-t">
                        <div className="flex items-center gap-2">
                          {order.marginPercent !== undefined ? (
                            <Badge
                              variant={order.marginPercent >= 30 ? 'default' : order.marginPercent >= 0 ? 'outline' : 'destructive'}
                              className={`text-xs font-normal ${order.marginPercent >= 30 ? 'bg-emerald-500' : ''}`}
                            >
                              {order.marginPercent.toFixed(1)}% margin
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">No margin data</span>
                          )}
                        </div>
                        <span className="font-semibold text-green-600 text-sm">
                          {formatCurrency(order.totalGross)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table - hidden on small screens */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('orderNumber')}
                      >
                        <div className="flex items-center">
                          Order #
                          {getSortIcon('orderNumber')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('platform')}
                      >
                        <div className="flex items-center">
                          Source
                          {getSortIcon('platform')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('customerName')}
                      >
                        <div className="flex items-center">
                          Customer
                          {getSortIcon('customerName')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('placedAt')}
                      >
                        <div className="flex items-center">
                          Date
                          {getSortIcon('placedAt')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('status')}
                      >
                        <div className="flex items-center">
                          Status
                          {getSortIcon('status')}
                        </div>
                      </th>
                      <th 
                        className="text-right px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('totalGross')}
                      >
                        <div className="flex items-center justify-end">
                          Total
                          {getSortIcon('totalGross')}
                        </div>
                      </th>
                      <th className="text-right px-1.5 py-1.5 text-xs font-normal">
                        Margin %
                      </th>
                      <th className="text-center px-1.5 py-1.5 w-12"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((order) => {
                      const isCustomOrder = (order as any).isCustomOrder === true;
                      const platformInfo = getPlatformInfo(order.platform, isCustomOrder);
                      const statusColor = getStatusColor(order.status || 'unknown');
                      const externalUrl = getExternalOrderUrl(order);
                      
                      return (
                        <tr key={order.id} className="border-b hover:bg-muted/50 transition-colors">
                          <td className="px-1.5 py-1.5 text-xs font-mono">
                            <CopyableText value={order.orderNumber || order.externalOrderId || `#${order.id}`}>
                              <Link
                                href={`/dashboard/orders/${order.id}`}
                                className="text-primary hover:underline"
                              >
                                {order.orderNumber || order.externalOrderId || `#${order.id}`}
                              </Link>
                            </CopyableText>
                          </td>
                          <td className="px-1.5 py-1.5">
                            <Badge className={`${platformInfo.color} border font-normal min-w-[48px] text-center text-xs`}>
                              {platformInfo.label}
                            </Badge>
                          </td>
                          <td className="px-1.5 py-1.5 text-xs">
                            <CopyableText value={order.customerName || order.customerEmail || null}>
                              {order.customerName || order.customerEmail || '—'}
                            </CopyableText>
                          </td>
                          <td className="px-1.5 py-1.5 text-xs">
                            {format(new Date(order.placedAt), 'MMM dd, yyyy')}
                          </td>
                          <td className="px-1.5 py-1.5">
                            <Badge className={`${statusColor} border text-xs font-normal`}>
                              {getStatusLabel(order.status || 'unknown')}
                            </Badge>
                          </td>
                          <td className="px-1.5 py-1.5 text-xs text-right">
                            <CopyableText value={order.totalGross} copyRawValue>
                              {formatCurrency(order.totalGross)}
                            </CopyableText>
                          </td>
                          <td className="px-1.5 py-1.5 text-right">
                            {order.marginPercent !== undefined ? (
                              <Badge
                                variant={order.marginPercent >= 30 ? 'default' : order.marginPercent >= 0 ? 'outline' : 'destructive'}
                                className={`text-xs font-normal ${order.marginPercent >= 30 ? 'bg-emerald-500' : ''}`}
                              >
                                {order.marginPercent.toFixed(1)}%
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="px-1.5 py-1.5 text-center">
                            <DropdownMenu
                              trigger={
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 w-7 p-0"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </Button>
                              }
                            >
                              <DropdownMenuItem
                                onClick={() => window.open(`/dashboard/orders/${order.id}`, '_blank')}
                              >
                                <div className="flex items-center gap-2">
                                  <FileText className="h-4 w-4" />
                                  <span>Order Details</span>
                                </div>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  window.open(`/dashboard/orders/${order.id}#items`, '_blank');
                                }}
                              >
                                <div className="flex items-center gap-2">
                                  <Package className="h-4 w-4" />
                                  <span>View Items</span>
                                </div>
                              </DropdownMenuItem>
                              {externalUrl && (
                                <DropdownMenuItem
                                  onClick={() => window.open(externalUrl, '_blank')}
                                >
                                  <div className="flex items-center gap-2">
                                    <ExternalLink className="h-4 w-4" />
                                    <span>View in {order.platform === 'amazon' ? 'Seller Central' : order.platform === 'walmart' ? 'Walmart Seller' : order.platform}</span>
                                  </div>
                                </DropdownMenuItem>
                              )}
                            </DropdownMenu>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between mt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {data.items.length} of {data.total} orders
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(Math.max(0, page - 1))}
                    disabled={page === 0}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page + 1)}
                    disabled={!data || data.items.length < limit}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

