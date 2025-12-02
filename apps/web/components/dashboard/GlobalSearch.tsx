'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { format } from 'date-fns';
import type { APIResponse } from '@/lib/types';

interface SearchResult {
  orders: Array<{
    id: number;
    type: string;
    orderNumber: string | null;
    customerName: string | null;
    customerEmail: string | null;
    placedAt: Date;
    total: number;
  }>;
  customOrders: Array<{
    id: number;
    type: string;
    orderType: string;
    customerName: string | null;
    customerEmail: string | null;
    placedAt: Date;
    total: number;
  }>;
  customers: Array<{
    id: number;
    type: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    totalRevenue: number;
  }>;
  skus: Array<{
    normalizedSku: string;
    type: string;
    title: string | null;
  }>;
}

async function fetchSearchResults(query: string): Promise<SearchResult> {
  if (!query || query.length < 2) {
    return { orders: [], customOrders: [], customers: [], skus: [] };
  }
  const response = await fetch(`/api/search?q=${encodeURIComponent(query)}&limit=10`);
  const result: APIResponse<SearchResult> = await response.json();
  if (!result.success || !result.data) {
    return { orders: [], customOrders: [], customers: [], skus: [] };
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

export function GlobalSearch() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: results, isLoading } = useQuery({
    queryKey: ['search', query],
    queryFn: () => fetchSearchResults(query),
    enabled: query.length >= 2,
    staleTime: 5000,
  });

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  // Keyboard shortcut (Cmd/Ctrl + K)
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
        event.preventDefault();
        setIsOpen(true);
        setTimeout(() => inputRef.current?.focus(), 100);
      }
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const totalResults = (results?.orders?.length || 0) +
    (results?.customOrders?.length || 0) +
    (results?.customers?.length || 0) +
    (results?.skus?.length || 0);

  return (
    <div className="relative" ref={searchRef}>
      <Button
        variant="outline"
        size="lg"
        onClick={() => {
          setIsOpen(true);
          setTimeout(() => inputRef.current?.focus(), 100);
        }}
        className="w-full sm:w-[512px] h-12 justify-start text-muted-foreground text-base"
      >
        <Search className="h-5 w-5 mr-3" />
        <span className="hidden sm:inline">Search...</span>
        <span className="hidden sm:inline ml-auto text-sm">⌘K</span>
      </Button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 sm:pt-32">
          <div className="absolute inset-0 bg-black/50" onClick={() => setIsOpen(false)} />
          <Card className="relative w-full max-w-2xl max-h-[80vh] overflow-hidden shadow-2xl">
            <div className="flex items-center border-b px-4 py-3">
              <Search className="h-5 w-5 text-muted-foreground mr-3" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search orders, customers, SKUs..."
                className="flex-1 bg-transparent outline-none text-sm"
                autoFocus
              />
              {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsOpen(false);
                  setQuery('');
                }}
                className="ml-2 h-6 w-6 p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <CardContent className="p-0 max-h-[60vh] overflow-y-auto">
              {query.length < 2 ? (
                <div className="p-8 text-center text-muted-foreground">
                  <p className="text-sm">Type at least 2 characters to search</p>
                  <p className="text-xs mt-2">Press ⌘K or Ctrl+K to open search</p>
                </div>
              ) : isLoading ? (
                <div className="p-8 text-center">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
                </div>
              ) : totalResults === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  <p className="text-sm">No results found for &quot;{query}&quot;</p>
                </div>
              ) : (
                <div className="divide-y">
                  {/* Orders */}
                  {results?.orders && results.orders.length > 0 && (
                    <div className="p-4">
                      <h3 className="text-xs font-semibold text-muted-foreground mb-2">ORDERS</h3>
                      <div className="space-y-2">
                        {results.orders.map((order) => (
                          <Link
                            key={order.id}
                            href={`/dashboard/orders?orderId=${order.id}`}
                            onClick={() => setIsOpen(false)}
                            className="block p-2 rounded hover:bg-accent transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-medium text-sm">
                                  {order.orderNumber || `Order #${order.id}`}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {order.customerName || order.customerEmail || 'Unknown'} •{' '}
                                  {format(new Date(order.placedAt), 'MMM dd, yyyy')}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-sm font-semibold">{formatCurrency(order.total)}</div>
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Custom Orders */}
                  {results?.customOrders && results.customOrders.length > 0 && (
                    <div className="p-4">
                      <h3 className="text-xs font-semibold text-muted-foreground mb-2">CUSTOM ORDERS</h3>
                      <div className="space-y-2">
                        {results.customOrders.map((order) => (
                          <Link
                            key={order.id}
                            href={`/dashboard/custom-orders?orderId=${order.id}`}
                            onClick={() => setIsOpen(false)}
                            className="block p-2 rounded hover:bg-accent transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-medium text-sm">
                                  {order.orderType} Order #{order.id}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {order.customerName || order.customerEmail || 'Unknown'} •{' '}
                                  {format(new Date(order.placedAt), 'MMM dd, yyyy')}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-sm font-semibold">{formatCurrency(order.total)}</div>
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Customers */}
                  {results?.customers && results.customers.length > 0 && (
                    <div className="p-4">
                      <h3 className="text-xs font-semibold text-muted-foreground mb-2">CUSTOMERS</h3>
                      <div className="space-y-2">
                        {results.customers.map((customer) => (
                          <Link
                            key={customer.id}
                            href={`/dashboard/customers/${customer.id}`}
                            onClick={() => setIsOpen(false)}
                            className="block p-2 rounded hover:bg-accent transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-medium text-sm">
                                  {customer.name || customer.email || 'Unknown'}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {customer.email && customer.name ? customer.email : customer.phone || ''}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-sm font-semibold">
                                  {formatCurrency(customer.totalRevenue)}
                                </div>
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SKUs */}
                  {results?.skus && results.skus.length > 0 && (
                    <div className="p-4">
                      <h3 className="text-xs font-semibold text-muted-foreground mb-2">SKUs</h3>
                      <div className="space-y-2">
                        {results.skus.map((sku) => (
                          <Link
                            key={sku.normalizedSku}
                            href={`/dashboard/skus/${encodeURIComponent(sku.normalizedSku)}`}
                            onClick={() => setIsOpen(false)}
                            className="block p-2 rounded hover:bg-accent transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-mono text-sm font-medium">{sku.normalizedSku}</div>
                                {sku.title && (
                                  <div className="text-xs text-muted-foreground">{sku.title}</div>
                                )}
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

