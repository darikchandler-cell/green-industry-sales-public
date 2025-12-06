'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { Download, RefreshCw } from 'lucide-react';
import type { CustomOrder, PaginatedResponse, APIResponse } from '@/lib/types';

async function fetchCustomOrders(params: {
  limit?: number;
  offset?: number;
}): Promise<PaginatedResponse<CustomOrder>> {
  const queryParams = new URLSearchParams();
  queryParams.set('limit', (params.limit || 50).toString());
  queryParams.set('offset', (params.offset || 0).toString());

  const response = await fetch(`/api/custom-orders?${queryParams}`);
  const result: APIResponse<PaginatedResponse<CustomOrder>> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch custom orders');
  }
  return result.data;
}

export function CustomOrdersClient() {
  const [page, setPage] = useState(0);
  const limit = 50;

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['customOrders', page],
    queryFn: () => fetchCustomOrders({ limit, offset: page * limit }),
  });

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid':
        return 'bg-green-100 text-green-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'failed':
        return 'bg-red-100 text-red-800';
      case 'refunded':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const handleExport = async () => {
    try {
      const response = await fetch('/api/export/custom-orders');
      if (!response.ok) {
        throw new Error('Failed to export custom orders');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `custom-orders-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export custom orders. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[27px] font-bold tracking-tight">Custom Orders</h2>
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

      <Card>
        <CardHeader>
          <CardTitle>All Custom Orders</CardTitle>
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
              <div className="overflow-x-auto md:overflow-visible">
                <table className="w-full block md:table">
                  <thead className="hidden md:table-header-group">
                    <tr className="border-b">
                      <th className="text-left p-2">Type</th>
                      <th className="text-left p-2">Customer</th>
                      <th className="text-left p-2">Date</th>
                      <th className="text-left p-2">Status</th>
                      <th className="text-right p-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group">
                    {data?.items.map((order) => (
                      <tr key={order.id} className="block md:table-row mb-4 md:mb-0 border rounded-lg md:border-b md:border-none shadow-sm md:shadow-none bg-card hover:bg-muted/50 transition-colors">
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 flex justify-between items-center border-b md:border-none">
                          <span className="font-medium text-muted-foreground text-sm md:hidden">Type</span>
                          <div className="text-right md:text-left">
                            <Badge variant="outline">{order.orderType}</Badge>
                          </div>
                        </td>
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 text-foreground flex justify-between items-center border-b md:border-none">
                          <span className="font-medium text-muted-foreground text-sm md:hidden">Customer</span>
                          <div className="text-right md:text-left">
                            {order.customerName || order.customerEmail || '—'}
                          </div>
                        </td>
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 text-foreground flex justify-between items-center border-b md:border-none">
                          <span className="font-medium text-muted-foreground text-sm md:hidden">Date</span>
                          <div className="text-right md:text-left">
                            {format(new Date(order.placedAt), 'MMM dd, yyyy')}
                          </div>
                        </td>
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 flex justify-between items-center border-b md:border-none">
                          <span className="font-medium text-muted-foreground text-sm md:hidden">Status</span>
                          <div className="text-right md:text-left">
                            <Badge className={getStatusColor(order.status)}>{order.status}</Badge>
                          </div>
                        </td>
                        <td className="md:table-cell px-4 py-1 md:px-1.5 md:py-1.5 text-left text-foreground flex justify-between items-center">
                          <span className="font-medium text-muted-foreground text-sm md:hidden">Amount</span>
                          <div className="text-right">
                            {formatCurrency(order.totalCustomerPaid)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between mt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {data?.items.length || 0} of {data?.total || 0} orders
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

