'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import type { Customer, PaginatedResponse, APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';

type SortField = 'name' | 'email' | 'phone' | 'city' | 'state' | 'orders' | 'revenue' | null;
type SortOrder = 'asc' | 'desc';

async function fetchCustomers(params: {
  limit?: number;
  offset?: number;
  sortBy?: SortField;
  sortOrder?: SortOrder;
}): Promise<PaginatedResponse<Customer>> {
  const queryParams = new URLSearchParams();
  queryParams.set('limit', (params.limit || 50).toString());
  queryParams.set('offset', (params.offset || 0).toString());
  if (params.sortBy) {
    queryParams.set('sortBy', params.sortBy);
  }
  if (params.sortOrder) {
    queryParams.set('sortOrder', params.sortOrder);
  }

  const response = await fetch(`/api/customers?${queryParams}`);
  const result: APIResponse<PaginatedResponse<Customer>> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch customers');
  }
  return result.data;
}

export function CustomersClient() {
  const [page, setPage] = useState(0);
  const [sortBy, setSortBy] = useState<SortField>('revenue');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const limit = 50;

  const { data, isLoading } = useQuery({
    queryKey: ['customers', page, sortBy, sortOrder],
    queryFn: () => fetchCustomers({ 
      limit, 
      offset: page * limit,
      sortBy: sortBy || undefined,
      sortOrder,
    }),
  });

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      // Toggle sort order if clicking the same field
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      // Set new sort field with default descending order
      setSortBy(field);
      setSortOrder('desc');
    }
    // Reset to first page when sorting changes
    setPage(0);
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="h-4 w-4 ml-1 opacity-50" />;
    }
    return sortOrder === 'asc' 
      ? <ArrowUp className="h-4 w-4 ml-1" />
      : <ArrowDown className="h-4 w-4 ml-1" />;
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Customers</h2>
        <p className="text-muted-foreground">
          View customer information and lifetime value
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Customers</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2">
                        <button
                          onClick={() => handleSort('name')}
                          className="flex items-center hover:text-foreground transition-colors"
                        >
                          Name
                          <SortIcon field="name" />
                        </button>
                      </th>
                      <th className="text-left p-2">
                        <button
                          onClick={() => handleSort('email')}
                          className="flex items-center hover:text-foreground transition-colors"
                        >
                          Email
                          <SortIcon field="email" />
                        </button>
                      </th>
                      <th className="text-left p-2">
                        <button
                          onClick={() => handleSort('phone')}
                          className="flex items-center hover:text-foreground transition-colors"
                        >
                          Phone
                          <SortIcon field="phone" />
                        </button>
                      </th>
                      <th className="text-left p-2">
                        <button
                          onClick={() => handleSort('city')}
                          className="flex items-center hover:text-foreground transition-colors"
                        >
                          City
                          <SortIcon field="city" />
                        </button>
                      </th>
                      <th className="text-left p-2">
                        <button
                          onClick={() => handleSort('state')}
                          className="flex items-center hover:text-foreground transition-colors"
                        >
                          State
                          <SortIcon field="state" />
                        </button>
                      </th>
                      <th className="text-right p-2">
                        <button
                          onClick={() => handleSort('orders')}
                          className="flex items-center justify-end ml-auto hover:text-foreground transition-colors"
                        >
                          Orders
                          <SortIcon field="orders" />
                        </button>
                      </th>
                      <th className="text-right p-2">
                        <button
                          onClick={() => handleSort('revenue')}
                          className="flex items-center justify-end ml-auto hover:text-foreground transition-colors"
                        >
                          LTV
                          <SortIcon field="revenue" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.items.map((customer) => {
                      const name = customer.firstName || customer.lastName
                        ? `${customer.firstName || ''} ${customer.lastName || ''}`.trim()
                        : '—';
                      const city = customer.shippingCity || customer.billingCity || '—';
                      const state = customer.shippingState || customer.billingState || '—';
                      return (
                        <tr key={customer.id} className="border-b hover:bg-muted/50 transition-colors">
                          <td className="p-2 text-foreground align-middle">
                            <div className="flex flex-col py-1 min-h-[3rem] justify-center">
                              <Link
                                href={`/dashboard/customers/${customer.id}`}
                                className="text-primary hover:underline"
                              >
                                <CopyableText value={name !== '—' ? name : null}>
                                  {name}
                                </CopyableText>
                              </Link>
                              {customer.company && (
                                <span className="text-xs text-muted-foreground mt-0.5">
                                  {customer.company}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-2 text-foreground align-middle">
                            <CopyableText value={customer.email || null}>
                              {customer.email || '—'}
                            </CopyableText>
                          </td>
                          <td className="p-2 text-foreground align-middle">
                            <CopyableText value={customer.phone || null}>
                              {customer.phone || '—'}
                            </CopyableText>
                          </td>
                          <td className="p-2 text-foreground align-middle">{city}</td>
                          <td className="p-2 text-foreground align-middle">{state}</td>
                          <td className="p-2 text-right text-foreground align-middle">{customer.totalOrders}</td>
                          <td className="p-2 text-right text-foreground align-middle">
                            <CopyableText value={customer.totalRevenue} copyRawValue>
                              {formatCurrency(customer.totalRevenue)}
                            </CopyableText>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between mt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {data?.items.length || 0} of {data?.total || 0} customers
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

