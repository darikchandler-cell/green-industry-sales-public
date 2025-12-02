'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ShoppingCart, DollarSign, Package, Calendar } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import type { APIResponse, Store, OrderWithItems } from '@/lib/types';

interface StoreOrdersResponse {
  items: OrderWithItems[];
  total: number;
}

async function fetchStore(storeId: number): Promise<Store> {
  const response = await fetch(`/api/stores`);
  const result: APIResponse<Store[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch store');
  }
  const store = result.data.find(s => s.id === storeId);
  if (!store) {
    throw new Error('Store not found');
  }
  return store;
}

async function fetchStoreOrders(storeId: number, page: number, limit: number): Promise<StoreOrdersResponse> {
  const response = await fetch(`/api/orders?storeId=${storeId}&limit=${limit}&offset=${page * limit}`);
  const result: APIResponse<StoreOrdersResponse> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch store orders');
  }
  return result.data;
}

const formatCurrency = (value: number | null) => {
  if (value === null) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value);
};

export function StoreDetailClient({ storeId }: { storeId: number }) {
  const [page, setPage] = useState(0);
  const limit = 50;

  const { data: store, isLoading: storeLoading } = useQuery({
    queryKey: ['store', storeId],
    queryFn: () => fetchStore(storeId),
  });

  const { data: ordersData, isLoading: ordersLoading } = useQuery({
    queryKey: ['store-orders', storeId, page],
    queryFn: () => fetchStoreOrders(storeId, page, limit),
    enabled: !!store,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/analytics">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </Link>
        <div>
          <h2 className="text-3xl font-bold tracking-tight">
            {storeLoading ? <Skeleton className="h-8 w-48" /> : store?.name || 'Store Details'}
          </h2>
          <p className="text-muted-foreground">
            View store information and order history
          </p>
        </div>
      </div>

      {storeLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : store ? (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <ShoppingCart className="h-4 w-4" />
                Platform
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Badge variant="outline" className="text-base">
                {store.platform}
              </Badge>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Package className="h-4 w-4" />
                Store Code
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{store.code}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Created
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm">
                {format(new Date(store.createdAt), 'MMM dd, yyyy')}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Status
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Badge variant={store.isActive ? 'default' : 'secondary'}>
                {store.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Recent Orders</CardTitle>
        </CardHeader>
        <CardContent>
          {ordersLoading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : ordersData && ordersData.items.length > 0 ? (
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
                    {ordersData.items.map((order) => (
                      <tr key={order.id} className="border-b hover:bg-muted/50 transition-colors">
                        <td className="p-2">
                          <Link
                            href={`/dashboard/orders/${order.id}`}
                            className="text-primary hover:underline"
                          >
                            {order.orderNumber || order.externalOrderId}
                          </Link>
                        </td>
                        <td className="p-2 text-foreground">{order.customerName || order.customerEmail || '—'}</td>
                        <td className="p-2 text-foreground">{format(new Date(order.placedAt), 'MMM dd, yyyy')}</td>
                        <td className="p-2">
                          <Badge variant="outline">{order.status}</Badge>
                        </td>
                        <td className="p-2 text-right text-foreground">{formatCurrency(order.totalGross)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between mt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {ordersData.items.length} of {ordersData.total} orders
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
                    disabled={!ordersData || ordersData.items.length < limit}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <p className="text-muted-foreground text-center py-8">No orders found for this store</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
