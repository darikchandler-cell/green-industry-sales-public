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
          <h2 className="text-[24px] font-bold tracking-tight">Custom Orders</h2>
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
              {/* Mobile Cards */}
              <div className="lg:hidden space-y-3">
                {data?.items.map((order) => (
                  <div key={order.id} className="border rounded-lg shadow-sm bg-card p-4 space-y-3">
                    {/* Header with type and status */}
                    <div className="flex items-center justify-between gap-2 pb-2 border-b">
                      <Badge variant="outline">{order.orderType}</Badge>
                      <Badge className={getStatusColor(order.status)}>{order.status}</Badge>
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
                    {/* Amount footer */}
                    <div className="flex items-center justify-end pt-2 border-t">
                      <span className="font-semibold text-green-600 text-sm">
                        {formatCurrency(order.totalCustomerPaid)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 text-xs font-normal">Type</th>
                      <th className="text-left p-2 text-xs font-normal">Customer</th>
                      <th className="text-left p-2 text-xs font-normal">Date</th>
                      <th className="text-left p-2 text-xs font-normal">Status</th>
                      <th className="text-right p-2 text-xs font-normal">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.items.map((order) => (
                      <tr key={order.id} className="border-b hover:bg-muted/50 transition-colors">
                        <td className="p-2">
                          <Badge variant="outline">{order.orderType}</Badge>
                        </td>
                        <td className="p-2 text-xs">
                          {order.customerName || order.customerEmail || '—'}
                        </td>
                        <td className="p-2 text-xs">
                          {format(new Date(order.placedAt), 'MMM dd, yyyy')}
                        </td>
                        <td className="p-2">
                          <Badge className={getStatusColor(order.status)}>{order.status}</Badge>
                        </td>
                        <td className="p-2 text-xs text-right">
                          {formatCurrency(order.totalCustomerPaid)}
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

