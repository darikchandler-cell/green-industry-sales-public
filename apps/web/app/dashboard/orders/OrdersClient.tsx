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
  const [filters, setFilters] = useState<FilterState>({});
  const limit = 50;

  // Get unique statuses and platforms from data for filter options
  const { data: allOrders } = useQuery({
    queryKey: ['orders', 0, undefined, undefined],
    queryFn: () => fetchOrders({ limit: 1000, offset: 0 }),
    enabled: false, // Only fetch when needed
  });

  const availableStatuses = Array.from(
    new Set(allOrders?.items.map(o => o.status).filter(Boolean) || [])
  ).sort();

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
          availableStatuses={availableStatuses}
          availablePlatforms={availablePlatforms}
          showDateRange={false} // DateRangePicker handles dates
        />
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
                      <th className="text-left p-2">Customer</th>
                      <th className="text-left p-2">Date</th>
                      <th className="text-left p-2">Status</th>
                      <th className="text-right p-2">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((order) => (
                      <tr key={order.id} className="border-b hover:bg-muted/50 transition-colors">
                        <td className="p-2 font-mono text-sm text-foreground">
                          <Link
                            href={`/dashboard/orders/${order.id}`}
                            className="text-primary hover:underline"
                          >
                            {order.orderNumber || order.externalOrderId || `#${order.id}`}
                          </Link>
                        </td>
                        <td className="p-2 text-foreground">
                          <CopyableText value={order.customerName || order.customerEmail || null}>
                            {order.customerName || order.customerEmail || '—'}
                          </CopyableText>
                        </td>
                        <td className="p-2 text-foreground">{format(new Date(order.placedAt), 'MMM dd, yyyy')}</td>
                        <td className="p-2">
                          <Badge variant="outline">{order.status || 'unknown'}</Badge>
                        </td>
                        <td className="p-2 text-right font-semibold text-foreground">
                          <CopyableText value={order.totalGross} copyRawValue>
                            {formatCurrency(order.totalGross)}
                          </CopyableText>
                        </td>
                      </tr>
                    ))}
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

