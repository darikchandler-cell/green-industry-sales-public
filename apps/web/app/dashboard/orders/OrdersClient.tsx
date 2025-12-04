'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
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
import { Eye, ExternalLink, Package, FileText } from 'lucide-react';

async function fetchOrders(params: {
  from?: string;
  to?: string;
  statuses?: string[];
  platforms?: string[];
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
  queryParams.set('limit', (params.limit || 50).toString());
  queryParams.set('offset', (params.offset || 0).toString());

  const response = await fetch(`/api/orders?${queryParams}`);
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

  const [page, setPage] = useState(0);
  const [dateFrom, setDateFrom] = useState<string | undefined>(undefined);
  const [dateTo, setDateTo] = useState<string | undefined>(undefined);
  // Default filter to "paid" status (normalized)
  const [filters, setFilters] = useState<FilterState>({ status: ['paid'] });
  const limit = 50;

  // Fetch all available statuses from API
  const { data: availableStatusesData, isLoading: isLoadingStatuses, error: statusesError } = useQuery({
    queryKey: ['order-statuses'],
    queryFn: async () => {
      const response = await fetch('/api/orders/statuses');
      if (!response.ok) {
        throw new Error(`Failed to fetch statuses: ${response.statusText}`);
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

  const { data, isLoading, error } = useQuery({
    queryKey: ['orders', page, dateFrom, dateTo, filters.status, filters.platform],
    queryFn: () => fetchOrders({
      from: filters.dateFrom || dateFrom,
      to: filters.dateTo || dateTo,
      statuses: filters.status,
      platforms: filters.platform,
      limit,
      offset: page * limit,
    }),
  });

  const formatCurrency = (value: number | null) => {
    if (value === null) return '—';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  };

  // Get platform label and color
  const getPlatformInfo = (platform: string | null | undefined) => {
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Orders</h2>
        <p className="text-muted-foreground">
          View and manage all orders
        </p>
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
        <AdvancedFilters
          filters={filters}
          onFiltersChange={(newFilters) => {
            setFilters(newFilters);
            setPage(0);
          }}
          availableStatuses={displayStatuses}
          availablePlatforms={availablePlatforms}
          showDateRange={false} // DateRangePicker handles dates
        />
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
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2">Order #</th>
                      <th className="text-left p-2">Source</th>
                      <th className="text-left p-2">Customer</th>
                      <th className="text-left p-2">Date</th>
                      <th className="text-left p-2">Status</th>
                      <th className="text-right p-2">Total</th>
                      <th className="text-center p-2 w-12"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((order) => {
                      const platformInfo = getPlatformInfo(order.platform);
                      const statusColor = getStatusColor(order.status || 'unknown');
                      const externalUrl = getExternalOrderUrl(order);
                      
                      return (
                        <tr key={order.id} className="border-b hover:bg-muted/50 transition-colors">
                          <td className="p-2 font-mono text-sm text-foreground">
                            <Link
                              href={`/dashboard/orders/${order.id}`}
                              className="text-primary hover:underline"
                            >
                              {order.orderNumber || order.externalOrderId || `#${order.id}`}
                            </Link>
                          </td>
                          <td className="p-2">
                            <Badge 
                              className={`${platformInfo.color} border font-semibold min-w-[48px] text-center`}
                            >
                              {platformInfo.label}
                            </Badge>
                          </td>
                          <td className="p-2 text-foreground">
                            <CopyableText value={order.customerName || order.customerEmail || null}>
                              {order.customerName || order.customerEmail || '—'}
                            </CopyableText>
                          </td>
                          <td className="p-2 text-foreground">{format(new Date(order.placedAt), 'MMM dd, yyyy')}</td>
                          <td className="p-2">
                            <Badge className={`${statusColor} border`}>
                              {getStatusLabel(order.status || 'unknown')}
                            </Badge>
                          </td>
                          <td className="p-2 text-right font-semibold text-foreground">
                            <CopyableText value={order.totalGross} copyRawValue>
                              {formatCurrency(order.totalGross)}
                            </CopyableText>
                          </td>
                          <td className="p-2 text-center">
                            <DropdownMenu
                              trigger={
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0"
                                >
                                  <Eye className="h-4 w-4" />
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
                                  // Scroll to items section on order detail page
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

