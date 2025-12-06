'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ShoppingCart, DollarSign, Package, Calendar, Trash2, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyableText } from '@/components/ui/copyable-text';
import { toast } from 'sonner';
import type { APIResponse, Store, OrderWithItems } from '@/lib/types';

type SortColumn = 'orderNumber' | 'customerName' | 'placedAt' | 'status' | 'totalGross';
type SortDirection = 'asc' | 'desc';

interface StoreOrdersResponse {
  items: OrderWithItems[];
  total: number;
}

async function fetchStore(storeId: number): Promise<Store> {
  // Fetch directly by ID to support inactive stores
  const response = await fetch(`/api/stores/${storeId}`);
  const result: APIResponse<Store> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch store');
  }
  return result.data;
}

async function fetchStoreOrders(storeId: number, page: number, limit: number): Promise<StoreOrdersResponse> {
  const response = await fetch(`/api/orders?storeId=${storeId}&limit=${limit}&offset=${page * limit}`);
  const result: APIResponse<StoreOrdersResponse> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch store orders');
  }
  return result.data;
}

async function deleteStore(storeId: number): Promise<void> {
  const response = await fetch(`/api/stores/${storeId}`, {
    method: 'DELETE',
  });
  const result: APIResponse<unknown> = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Failed to delete store');
  }
}

const formatCurrency = (value: number | null) => {
  if (value === null) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value);
};

export function StoreDetailClient({ storeId }: { storeId: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  // Multi-sort state: array of { column, direction }
  const [sorts, setSorts] = useState<Array<{ column: SortColumn; direction: SortDirection }>>([]);
  const limit = 50;

  const { data: store, isLoading: storeLoading } = useQuery({
    queryKey: ['store', storeId],
    queryFn: () => fetchStore(storeId),
  });

  const { data: rawOrdersData, isLoading: ordersLoading } = useQuery({
    queryKey: ['store-orders', storeId, page],
    queryFn: () => fetchStoreOrders(storeId, page, limit),
    enabled: !!store,
  });

  // Apply client-side sorting
  const ordersData = rawOrdersData ? {
    ...rawOrdersData,
    items: [...rawOrdersData.items].sort((a, b) => {
      if (sorts.length === 0) return 0;
      
      for (const sort of sorts) {
        let comparison = 0;
        
        switch (sort.column) {
          case 'orderNumber':
            const aOrderNum = a.orderNumber || a.externalOrderId || '';
            const bOrderNum = b.orderNumber || b.externalOrderId || '';
            comparison = aOrderNum.localeCompare(bOrderNum);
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
  } : rawOrdersData;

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

  const deleteMutation = useMutation({
    mutationFn: deleteStore,
  });

  // Handle delete mutation success/error
  useEffect(() => {
    if (deleteMutation.isSuccess) {
      toast.success('Store deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['stores'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      router.push('/dashboard/analytics');
    }
    if (deleteMutation.isError && deleteMutation.error) {
      toast.error('Failed to delete store', {
        description: deleteMutation.error instanceof Error ? deleteMutation.error.message : 'Unknown error',
      });
    }
  }, [deleteMutation.isSuccess, deleteMutation.isError, deleteMutation.error, queryClient, router]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/dashboard/analytics">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          </Link>
          <div>
            <h2 className="text-[24px] font-bold tracking-tight">
              {storeLoading ? <Skeleton className="h-8 w-48" /> : store?.name || 'Store Details'}
            </h2>
          </div>
        </div>
        {store && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setDeleteConfirm(true)}
            disabled={deleteMutation.isPending}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete Store
          </Button>
        )}
      </div>

      {storeLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : store ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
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
              <div className="overflow-x-auto md:overflow-visible">
                <table className="w-full block md:table">
                  <thead className="hidden md:table-header-group">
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
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group">
                    {ordersData.items.map((order) => (
                      <tr key={order.id} className="block md:table-row mb-4 md:mb-0 border rounded-lg md:border-b md:border-none shadow-sm md:shadow-none bg-card hover:bg-muted/50 transition-colors">
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal border-b md:border-none flex justify-between items-center">
                          <span className="font-medium text-muted-foreground md:hidden">Order #</span>
                          <div className="text-right md:text-left">
                            <CopyableText value={order.orderNumber || order.externalOrderId}>
                              <Link
                                href={`/dashboard/orders/${order.id}`}
                                className="text-primary hover:underline"
                              >
                                {order.orderNumber || order.externalOrderId}
                              </Link>
                            </CopyableText>
                          </div>
                        </td>
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal border-b md:border-none flex justify-between items-center">
                          <span className="font-medium text-muted-foreground md:hidden">Customer</span>
                          <div className="text-right md:text-left">
                            {order.customerName || order.customerEmail || '—'}
                          </div>
                        </td>
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal border-b md:border-none flex justify-between items-center">
                          <span className="font-medium text-muted-foreground md:hidden">Date</span>
                          <div className="text-right md:text-left">
                            {format(new Date(order.placedAt), 'MMM dd, yyyy')}
                          </div>
                        </td>
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 border-b md:border-none flex justify-between items-center">
                          <span className="font-medium text-muted-foreground text-xs md:hidden">Status</span>
                          <div className="text-right md:text-left">
                            <Badge variant="outline" className="text-xs font-normal">{order.status}</Badge>
                          </div>
                        </td>
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 text-left text-xs text-foreground font-normal flex justify-between items-center">
                          <span className="font-medium text-muted-foreground md:hidden">Total</span>
                          <div className="text-right">
                            {formatCurrency(order.totalGross)}
                          </div>
                        </td>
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

      <ConfirmDialog
        open={deleteConfirm}
        onOpenChange={setDeleteConfirm}
        onConfirm={() => {
          if (store) {
            deleteMutation.mutate(store.id, {
              onSuccess: () => {
                setDeleteConfirm(false);
              },
            });
          }
        }}
        title="Delete Store"
        description={`Are you sure you want to delete "${store?.name}"? This will permanently delete the store and all associated orders. This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
