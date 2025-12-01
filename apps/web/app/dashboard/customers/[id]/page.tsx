'use client';

import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { format } from 'date-fns';
import type { Customer, Order, CustomOrder, APIResponse } from '@/lib/types';

async function fetchCustomer(id: number): Promise<Customer> {
  const response = await fetch(`/api/customers/${id}`);
  const result: APIResponse<Customer> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch customer');
  }
  return result.data;
}

async function fetchCustomerOrders(id: number): Promise<{ regularOrders: Order[]; customOrders: CustomOrder[] }> {
  const response = await fetch(`/api/customers/${id}/orders`);
  const result: APIResponse<{ regularOrders: Order[]; customOrders: CustomOrder[] }> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch customer orders');
  }
  return result.data;
}

export default function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const customerId = parseInt(resolvedParams.id);
  const isValidId = !isNaN(customerId) && customerId > 0;

  const { data: customer, isLoading: customerLoading } = useQuery({
    queryKey: ['customer', customerId],
    queryFn: () => fetchCustomer(customerId),
    enabled: isValidId,
  });

  const { data: orders, isLoading: ordersLoading } = useQuery({
    queryKey: ['customerOrders', customerId],
    queryFn: () => fetchCustomerOrders(customerId),
    enabled: isValidId,
  });

  const formatCurrency = (value: number | null) => {
    if (value === null) return '—';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  };

  if (customerLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (!customer) {
    return <div>Customer not found</div>;
  }

  const name = customer.firstName || customer.lastName
    ? `${customer.firstName || ''} ${customer.lastName || ''}`.trim()
    : 'Unknown';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">{name}</h2>
        <p className="text-muted-foreground">Customer details and order history</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Contact Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div>
              <span className="text-sm text-muted-foreground">Email:</span>
              <div>{customer.email || '—'}</div>
            </div>
            <div>
              <span className="text-sm text-muted-foreground">Phone:</span>
              <div>{customer.phone || '—'}</div>
            </div>
            <div>
              <span className="text-sm text-muted-foreground">Company:</span>
              <div>{customer.company || '—'}</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Statistics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div>
              <span className="text-sm text-muted-foreground">Total Orders:</span>
              <div className="text-2xl font-bold">{customer.totalOrders}</div>
            </div>
            <div>
              <span className="text-sm text-muted-foreground">Lifetime Value:</span>
              <div className="text-2xl font-bold">{formatCurrency(customer.totalRevenue)}</div>
            </div>
            <div>
              <span className="text-sm text-muted-foreground">First Order:</span>
              <div>{customer.firstOrderDate ? format(new Date(customer.firstOrderDate), 'MMM dd, yyyy') : '—'}</div>
            </div>
            <div>
              <span className="text-sm text-muted-foreground">Last Order:</span>
              <div>{customer.lastOrderDate ? format(new Date(customer.lastOrderDate), 'MMM dd, yyyy') : '—'}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Order History</CardTitle>
        </CardHeader>
        <CardContent>
          {ordersLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            <div className="space-y-4">
              {orders?.regularOrders.map((order) => (
                <div key={order.id} className="border-b pb-2">
                  <div className="flex justify-between">
                    <div>
                      <div className="font-medium">Order #{order.orderNumber || order.externalOrderId}</div>
                      <div className="text-sm text-muted-foreground">
                        {format(new Date(order.placedAt), 'MMM dd, yyyy')}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-medium">{formatCurrency(order.totalGross ?? null)}</div>
                      <div className="text-sm text-muted-foreground">{order.status}</div>
                    </div>
                  </div>
                </div>
              ))}
              {orders?.customOrders.map((order) => (
                <div key={order.id} className="border-b pb-2">
                  <div className="flex justify-between">
                    <div>
                      <div className="font-medium">
                        {order.orderType === 'paylink' ? 'Paylink' : 'Invoice'} #{order.id}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {format(new Date(order.placedAt), 'MMM dd, yyyy')}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-medium">{formatCurrency(order.totalCustomerPaid)}</div>
                      <div className="text-sm text-muted-foreground">{order.status}</div>
                    </div>
                  </div>
                </div>
              ))}
              {(!orders?.regularOrders.length && !orders?.customOrders.length) && (
                <div className="text-center text-muted-foreground py-8">No orders found</div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

