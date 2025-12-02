'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import type { Customer, PaginatedResponse, APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';

async function fetchCustomers(params: {
  limit?: number;
  offset?: number;
}): Promise<PaginatedResponse<Customer>> {
  const queryParams = new URLSearchParams();
  queryParams.set('limit', (params.limit || 50).toString());
  queryParams.set('offset', (params.offset || 0).toString());

  const response = await fetch(`/api/customers?${queryParams}`);
  const result: APIResponse<PaginatedResponse<Customer>> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch customers');
  }
  return result.data;
}

export function CustomersClient() {
  const [page, setPage] = useState(0);
  const limit = 50;

  const { data, isLoading } = useQuery({
    queryKey: ['customers', page],
    queryFn: () => fetchCustomers({ limit, offset: page * limit }),
  });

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
                      <th className="text-left p-2">Name</th>
                      <th className="text-left p-2">Email</th>
                      <th className="text-left p-2">Phone</th>
                      <th className="text-right p-2">Orders</th>
                      <th className="text-right p-2">LTV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.items.map((customer) => {
                      const name = customer.firstName || customer.lastName
                        ? `${customer.firstName || ''} ${customer.lastName || ''}`.trim()
                        : '—';
                      return (
                        <tr key={customer.id} className="border-b hover:bg-muted/50 transition-colors">
                          <td className="p-2 text-foreground">
                            <Link
                              href={`/dashboard/customers/${customer.id}`}
                              className="text-primary hover:underline"
                            >
                              <CopyableText value={name !== '—' ? name : null}>
                                {name}
                              </CopyableText>
                            </Link>
                          </td>
                          <td className="p-2 text-foreground">
                            <CopyableText value={customer.email || null}>
                              {customer.email || '—'}
                            </CopyableText>
                          </td>
                          <td className="p-2 text-foreground">{customer.phone || '—'}</td>
                          <td className="p-2 text-right text-foreground">{customer.totalOrders}</td>
                          <td className="p-2 text-right text-foreground">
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

