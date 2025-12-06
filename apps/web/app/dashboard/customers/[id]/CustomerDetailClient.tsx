'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Mail, Phone, Building, DollarSign, ShoppingCart, Calendar, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import type { APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';
import { toTitleCase } from '@/lib/utils';

type SortColumn = 'orderNumber' | 'placedAt' | 'storeName' | 'status' | 'totalGross';
type SortDirection = 'asc' | 'desc';

interface CustomerOrdersResponse {
  customer: {
    id: number;
    email: string | null;
    name: string | null;
    phone: string | null;
    company: string | null;
    totalOrders: number;
    totalRevenue: number;
    firstOrderDate: Date | null;
    lastOrderDate: Date | null;
  };
  orders: Array<{
    id: number;
    orderNumber: string;
    status: string;
    placedAt: Date;
    totalGross: number;
    storeId: number;
    storeName: string;
    platform: string;
  }>;
  total: number;
}

async function fetchCustomerOrders(customerId: number, page: number, limit: number): Promise<CustomerOrdersResponse> {
  const response = await fetch(`/api/customers/${customerId}/orders?limit=${limit}&offset=${page * limit}`);
  const result: APIResponse<CustomerOrdersResponse> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch customer orders');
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

export function CustomerDetailClient({ customerId }: { customerId: number }) {
  const [page, setPage] = useState(0);
  // Multi-sort state: array of { column, direction }
  const [sorts, setSorts] = useState<Array<{ column: SortColumn; direction: SortDirection }>>([]);
  const limit = 20;

  const { data: rawData, isLoading, error } = useQuery({
    queryKey: ['customerOrders', customerId, page],
    queryFn: () => fetchCustomerOrders(customerId, page, limit),
  });

  // Apply client-side sorting
  const data = rawData ? {
    ...rawData,
    orders: [...rawData.orders].sort((a, b) => {
      if (sorts.length === 0) return 0;
      
      for (const sort of sorts) {
        let comparison = 0;
        
        switch (sort.column) {
          case 'orderNumber':
            comparison = a.orderNumber.localeCompare(b.orderNumber);
            break;
          case 'placedAt':
            comparison = new Date(a.placedAt).getTime() - new Date(b.placedAt).getTime();
            break;
          case 'storeName':
            comparison = a.storeName.localeCompare(b.storeName);
            break;
          case 'status':
            comparison = a.status.localeCompare(b.status);
            break;
          case 'totalGross':
            comparison = a.totalGross - b.totalGross;
            break;
        }
        
        if (comparison !== 0) {
          return sort.direction === 'asc' ? comparison : -comparison;
        }
      }
      
      return 0;
    })
  } : rawData;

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

  if (error) {
    return (
      <div className="space-y-6">
        <Link href="/dashboard/customers">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Customers
          </Button>
        </Link>
        <Card>
          <CardContent className="pt-6">
            <p className="text-red-500 text-center">Error: {(error as Error).message}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const customer = data?.customer;
  const avgOrderValue = customer && customer.totalOrders > 0
    ? customer.totalRevenue / customer.totalOrders
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/customers">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Customers
          </Button>
        </Link>
        <div>
          <h2 className="text-[27px] font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            <CopyableText value={customer?.name || customer?.email || null}>
              {customer?.name ? toTitleCase(customer.name) : customer?.email || `Customer #${customerId}`}
            </CopyableText>
          </h2>
          {customer?.company && (
            <p className="text-muted-foreground mt-1">{toTitleCase(customer.company)}</p>
          )}
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : customer ? (
        <>
          {/* Customer Info Cards */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  Total Revenue
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  <CopyableText value={customer.totalRevenue} copyRawValue>
                    {formatCurrency(customer.totalRevenue)}
                  </CopyableText>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {customer.totalOrders} orders
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4" />
                  Average Order Value
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  <CopyableText value={avgOrderValue} copyRawValue>
                    {formatCurrency(avgOrderValue)}
                  </CopyableText>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Per order
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  First Order
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-sm font-semibold">
                  {customer.firstOrderDate
                    ? format(new Date(customer.firstOrderDate), 'MMM dd, yyyy')
                    : '—'}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {customer.lastOrderDate
                    ? `Last: ${format(new Date(customer.lastOrderDate), 'MMM dd, yyyy')}`
                    : ''}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Contact Info</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1 text-sm">
                  {customer.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-3 w-3 text-muted-foreground" />
                      <CopyableText value={customer.email}>
                        <span>{customer.email}</span>
                      </CopyableText>
                    </div>
                  )}
                  {customer.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-3 w-3 text-muted-foreground" />
                      <span>{customer.phone}</span>
                    </div>
                  )}
                  {customer.company && (
                    <div className="flex items-center gap-2">
                      <Building className="h-3 w-3 text-muted-foreground" />
                      <span>{customer.company}</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Order History */}
          <Card>
            <CardHeader>
              <CardTitle>Order History</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : data?.orders && data.orders.length > 0 ? (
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
                            onClick={() => handleSort('placedAt')}
                          >
                            <div className="flex items-center">
                              Date
                              {getSortIcon('placedAt')}
                            </div>
                          </th>
                          <th 
                            className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                            onClick={() => handleSort('storeName')}
                          >
                            <div className="flex items-center">
                              Store
                              {getSortIcon('storeName')}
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
                        {data.orders.map((order) => (
                          <tr key={order.id} className="block md:table-row mb-4 md:mb-0 border rounded-lg md:border-b md:border-none shadow-sm md:shadow-none bg-card hover:bg-muted/50 transition-colors">
                            <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal border-b md:border-none flex justify-between items-center">
                              <span className="font-medium text-muted-foreground md:hidden">Order #</span>
                              <div className="text-right md:text-left">
                                <CopyableText value={order.orderNumber}>
                                  <Link
                                    href={`/dashboard/orders?orderId=${order.id}`}
                                    className="text-primary hover:underline"
                                  >
                                    {order.orderNumber}
                                  </Link>
                                </CopyableText>
                              </div>
                            </td>
                            <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal border-b md:border-none flex justify-between items-center">
                              <span className="font-medium text-muted-foreground md:hidden">Date</span>
                              <div className="text-right md:text-left">
                                {format(new Date(order.placedAt), 'MMM dd, yyyy')}
                              </div>
                            </td>
                            <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 border-b md:border-none flex justify-between items-center">
                              <span className="font-medium text-muted-foreground text-xs md:hidden">Store</span>
                              <div className="text-right md:text-left">
                                <Badge variant="outline" className="text-xs font-normal">{order.platform}</Badge>
                                <div className="text-xs text-muted-foreground mt-1">{order.storeName}</div>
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
                                <CopyableText value={order.totalGross} copyRawValue>
                                  {formatCurrency(order.totalGross)}
                                </CopyableText>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center justify-between mt-4">
                    <div className="text-sm text-muted-foreground">
                      Showing {data.orders.length} of {data.total} orders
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
                        disabled={!data || data.orders.length < limit}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground text-center py-8">No orders found</p>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
