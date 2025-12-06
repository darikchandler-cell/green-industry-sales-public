'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Calendar, Package, DollarSign, User, MapPin, Truck, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import type { APIResponse, TrackingNumber } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';

interface OrderLifecycleEvent {
  event: string;
  status: string;
  timestamp: Date;
  description: string;
}

interface OrderLifecycleResponse {
  orderId: number;
  orderNumber: string;
  currentStatus: string;
  events: OrderLifecycleEvent[];
}

interface OrderWithItems {
  id: number;
  orderNumber: string | null;
  externalOrderId: string;
  status: string;
  placedAt: Date;
  updatedAt: Date;
  totalGross: number;
  totalTax: number;
  totalShipping: number;
  totalDiscount: number;
  marginPercent?: number;
  shippingCostActual?: number | null;
  shippingProfit?: number | null;
  trackingNumber?: string | null;
  trackingNumbers?: TrackingNumber[];
  returnCost?: number | null;
  returnLabels?: TrackingNumber[];
  customerName: string | null;
  customerEmail: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  items: Array<{
    id: number;
    rawSku: string;
    normalizedSku: string;
    title: string | null;
    quantity: number;
    pricePerUnit: number;
    lineTotal: number;
    cogs?: number | null;
    marginPercent?: number;
  }>;
}

async function fetchOrderDetail(orderId: number): Promise<OrderWithItems> {
  const response = await fetch(`/api/orders?orderId=${orderId}&limit=1`);
  const result: APIResponse<{ items: OrderWithItems[] }> = await response.json();
  if (!result.success || !result.data || result.data.items.length === 0) {
    throw new Error(result.error || 'Order not found');
  }
  return result.data.items[0];
}

async function fetchOrderLifecycle(orderId: number): Promise<OrderLifecycleResponse> {
  const response = await fetch(`/api/orders/${orderId}/lifecycle`);
  const result: APIResponse<OrderLifecycleResponse> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch order lifecycle');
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

export function OrderDetailClient({ orderId }: { orderId: number }) {
  const { data: order, isLoading: orderLoading, error: orderError } = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => fetchOrderDetail(orderId),
  });

  const { data: lifecycle, isLoading: lifecycleLoading } = useQuery({
    queryKey: ['orderLifecycle', orderId],
    queryFn: () => fetchOrderLifecycle(orderId),
    enabled: !!order,
  });

  if (orderError) {
    return (
      <div className="space-y-6">
        <Link href="/dashboard/orders">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Orders
          </Button>
        </Link>
        <Card>
          <CardContent className="pt-6">
            <p className="text-red-500 text-center">
              Error: {(orderError as Error).message}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/orders">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Orders
          </Button>
        </Link>
        <div>
          <h2 className="text-[24px] font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            Order {order?.orderNumber || order?.externalOrderId || `#${orderId}`}
          </h2>
          {order && (
            <p className="text-muted-foreground mt-1">
              Placed on {format(new Date(order.placedAt), 'MMM dd, yyyy HH:mm')}
            </p>
          )}
        </div>
      </div>

      {orderLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : order ? (
        <>
          {/* Order Summary */}
          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  Total
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatCurrency(order.totalGross)}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {order.totalTax ? `Tax: ${formatCurrency(order.totalTax)}` : ''}
                </div>
                {order.marginPercent !== undefined && (
                  <div className="text-xs text-muted-foreground mt-1">
                    Margin: <span className={order.marginPercent >= 30 ? 'text-emerald-600 font-semibold' : order.marginPercent >= 0 ? 'text-foreground' : 'text-red-600'}>{order.marginPercent.toFixed(1)}%</span>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  Items
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{order.items.length}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {order.items.reduce((sum, item) => sum + item.quantity, 0)} units
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Status
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Badge variant="outline" className="text-lg">
                  {order.status}
                </Badge>
                <div className="text-xs text-muted-foreground mt-1">
                  Updated {format(new Date(order.updatedAt), 'MMM dd, yyyy')}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <User className="h-4 w-4" />
                  Customer
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-sm font-semibold">
                  <CopyableText value={order.customerName || order.customerEmail || null}>
                    {order.customerName || order.customerEmail || '—'}
                  </CopyableText>
                </div>
                {order.customerEmail && order.customerName && (
                  <div className="text-xs text-muted-foreground mt-1">
                    <CopyableText value={order.customerEmail}>
                      {order.customerEmail}
                    </CopyableText>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Shipping Info */}
          {(order.shippingCity || order.shippingState || order.shippingCountry) && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="h-5 w-5" />
                  Shipping Address
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-sm">
                  {order.shippingCity && <div>{order.shippingCity}</div>}
                  {order.shippingState && <div>{order.shippingState}</div>}
                  {order.shippingCountry && <div>{order.shippingCountry}</div>}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Shippo Shipping Costs */}
          {(order.shippingCostActual !== null || (order.trackingNumbers && order.trackingNumbers.length > 0)) && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Truck className="h-5 w-5" />
                  Shipping Costs (Shippo)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {order.shippingCostActual !== null && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-xs text-muted-foreground mb-1">Customer Paid</div>
                        <div className="text-lg font-semibold">
                          {formatCurrency(order.totalShipping || 0)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground mb-1">Actual Cost</div>
                        <div className="text-lg font-semibold">
                          {formatCurrency(order.shippingCostActual ?? null)}
                        </div>
                      </div>
                      {order.shippingProfit != null && order.shippingProfit > 0 && (
                        <div className="col-span-2 pt-2 border-t">
                          <div className="text-xs text-muted-foreground mb-1">Shipping Profit</div>
                          <div className="text-lg font-semibold text-green-600">
                            {formatCurrency(order.shippingProfit)}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {order.trackingNumbers && order.trackingNumbers.length > 0 && (
                    <div className="pt-3 border-t">
                      <div className="text-xs text-muted-foreground mb-2">Tracking Numbers</div>
                      <div className="space-y-2">
                        {order.trackingNumbers.map((tn) => (
                          <div key={tn.id} className="flex items-center gap-2">
                            <CopyableText value={tn.trackingNumber}>
                              <span className="font-mono text-sm">{tn.trackingNumber}</span>
                            </CopyableText>
                            <a
                              href={`https://goshippo.com/tracking/${tn.trackingNumber}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline flex items-center gap-1 text-xs"
                            >
                              Track <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Return Labels */}
          {((order.returnCost !== null && order.returnCost !== undefined) || (order.returnLabels && order.returnLabels.length > 0)) && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Truck className="h-5 w-5" />
                  Return Labels
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {order.returnCost !== null && order.returnCost !== undefined && order.returnCost > 0 && (
                    <div>
                      <div className="text-xs text-muted-foreground mb-1">Return Cost</div>
                      <div className="text-lg font-semibold text-red-600">
                        {formatCurrency(order.returnCost)}
                      </div>
                    </div>
                  )}
                  {order.returnLabels && order.returnLabels.length > 0 && (
                    <div className={order.returnCost !== null && order.returnCost !== undefined && order.returnCost > 0 ? "pt-3 border-t" : ""}>
                      <div className="text-xs text-muted-foreground mb-2">Return Tracking Numbers</div>
                      <div className="space-y-2">
                        {order.returnLabels.map((tn) => (
                          <div key={tn.id} className="flex items-center gap-2">
                            <CopyableText value={tn.trackingNumber}>
                              <span className="font-mono text-sm">{tn.trackingNumber}</span>
                            </CopyableText>
                            <a
                              href={`https://goshippo.com/tracking/${tn.trackingNumber}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline flex items-center gap-1 text-xs"
                            >
                              Track <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Order Items */}
          <Card>
            <CardHeader>
              <CardTitle>Order Items</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2">SKU</th>
                      <th className="text-left p-2">Product</th>
                      <th className="text-left p-2">Quantity</th>
                      <th className="text-left p-2">Price</th>
                      <th className="text-left p-2">COGS</th>
                      <th className="text-left p-2">Total</th>
                      <th className="text-left p-2">Margin %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id} className="border-b hover:bg-muted/50 transition-colors">
                        <td className="p-2">
                          <Link
                            href={`/dashboard/skus/${encodeURIComponent(item.normalizedSku)}`}
                            className="font-mono text-sm text-primary hover:underline"
                          >
                            <CopyableText value={item.normalizedSku}>
                              {item.normalizedSku}
                            </CopyableText>
                          </Link>
                        </td>
                        <td className="p-2 text-foreground">
                          <CopyableText value={item.title || item.rawSku || null}>
                            {item.title || item.rawSku}
                          </CopyableText>
                        </td>
                        <td className="p-2 text-left text-foreground">{item.quantity}</td>
                        <td className="p-2 text-left text-foreground">
                          <CopyableText value={item.pricePerUnit} copyRawValue>
                            {formatCurrency(item.pricePerUnit)}
                          </CopyableText>
                        </td>
                        <td className="p-2 text-left text-foreground">
                          {item.cogs !== undefined ? (
                            <CopyableText value={item.cogs} copyRawValue>
                              {formatCurrency(item.cogs)}
                            </CopyableText>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="p-2 text-left font-semibold text-foreground">
                          <CopyableText value={item.lineTotal} copyRawValue>
                            {formatCurrency(item.lineTotal)}
                          </CopyableText>
                        </td>
                        <td className="p-2 text-left">
                          {item.marginPercent !== undefined ? (
                            <Badge
                              variant={item.marginPercent >= 30 ? 'default' : item.marginPercent >= 0 ? 'outline' : 'destructive'}
                              className={item.marginPercent >= 30 ? 'bg-emerald-500' : ''}
                            >
                              {item.marginPercent.toFixed(1)}%
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Lifecycle Timeline */}
          <Card>
            <CardHeader>
              <CardTitle>Order Lifecycle</CardTitle>
            </CardHeader>
            <CardContent>
              {lifecycleLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : lifecycle && lifecycle.events.length > 0 ? (
                <div className="space-y-4">
                  {lifecycle.events.map((event, index) => (
                    <div key={index} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <div className="w-3 h-3 rounded-full bg-primary" />
                        {index < lifecycle.events.length - 1 && (
                          <div className="w-0.5 h-full bg-border mt-2" />
                        )}
                      </div>
                      <div className="flex-1 pb-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold capitalize">{event.event}</span>
                          <Badge variant="outline">{event.status}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">{event.description}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {format(new Date(event.timestamp), 'MMM dd, yyyy HH:mm:ss')}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No lifecycle events found</p>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

