'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { Search, X, Loader2, Key } from 'lucide-react';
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
  credentials?: Array<{
    id: number;
    type: string;
    name: string;
    providerType: string;
    code: string;
    isActive: boolean;
  }>;
}

async function fetchSearchResults(query: string): Promise<SearchResult> {
  if (!query || query.length < 2) {
    return { orders: [], customOrders: [], customers: [], skus: [], credentials: [] };
  }
  const response = await fetch(`/api/search?q=${encodeURIComponent(query)}&limit=10`);
  const result: APIResponse<SearchResult> = await response.json();
  if (!result.success || !result.data) {
    return { orders: [], customOrders: [], customers: [], skus: [], credentials: [] };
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
  const pathname = usePathname();
  const isCredentialsPage = pathname === '/dashboard/credentials';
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

  // Filter results based on page
  const filteredResults = isCredentialsPage
    ? {
        credentials: results?.credentials || [],
        orders: [],
        customOrders: [],
        customers: [],
        skus: [],
      }
    : {
        orders: results?.orders || [],
        customOrders: results?.customOrders || [],
        customers: results?.customers || [],
        skus: results?.skus || [],
        credentials: [],
      };

  const totalResults = isCredentialsPage
    ? (filteredResults.credentials?.length || 0)
    : (filteredResults.orders?.length || 0) +
      (filteredResults.customOrders?.length || 0) +
      (filteredResults.customers?.length || 0) +
      (filteredResults.skus?.length || 0);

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
        <div className="absolute top-full left-0 right-0 mt-2 z-50">
          <Card className="w-full max-w-2xl max-h-[80vh] overflow-hidden shadow-2xl">
            <div className="flex items-center border-b px-4 py-3">
              <Search className="h-5 w-5 text-muted-foreground mr-3" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isCredentialsPage ? "Search store names and types..." : "Search orders, customers, SKUs..."}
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
                  {/* Credentials - Only show on credentials page */}
                  {isCredentialsPage && filteredResults.credentials && filteredResults.credentials.length > 0 && (
                    <div className="p-4">
                      <h3 className="text-xs font-semibold text-muted-foreground mb-2">CREDENTIALS</h3>
                      <div className="space-y-2">
                        {filteredResults.credentials.map((credential) => (
                          <div
                            key={credential.id}
                            className="block p-2 rounded hover:bg-muted transition-colors cursor-pointer"
                            onClick={() => {
                              setIsOpen(false);
                              setQuery('');
                              // Small delay to ensure search modal is closed
                              setTimeout(() => {
                                // Scroll to credential in the list
                                const element = document.querySelector(`[data-credential-id="${credential.id}"]`);
                                if (element) {
                                  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  // Highlight the element briefly
                                  element.classList.add('ring-2', 'ring-primary');
                                  setTimeout(() => {
                                    element.classList.remove('ring-2', 'ring-primary');
                                  }, 2000);
                                }
                              }, 100);
                            }}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Key className="h-4 w-4 text-muted-foreground" />
                                <div>
                                  <div className="font-medium text-sm">{credential.name}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {credential.providerType} • {credential.code}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {!credential.isActive && (
                                  <Badge variant="outline" className="text-xs">
                                    Inactive
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Orders - Only show when NOT on credentials page */}
                  {!isCredentialsPage && filteredResults.orders && filteredResults.orders.length > 0 && (
                    <div className="p-4">
                      <h3 className="text-xs font-semibold text-muted-foreground mb-2">ORDERS</h3>
                      <div className="space-y-2">
                        {filteredResults.orders.map((order) => (
                          <Link
                            key={order.id}
                            href={`/dashboard/orders?orderId=${order.id}`}
                            onClick={() => setIsOpen(false)}
                            className="block p-2 rounded hover:bg-muted transition-colors"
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

                  {/* Custom Orders - Only show when NOT on credentials page */}
                  {!isCredentialsPage && filteredResults.customOrders && filteredResults.customOrders.length > 0 && (
                    <div className="p-4">
                      <h3 className="text-xs font-semibold text-muted-foreground mb-2">CUSTOM ORDERS</h3>
                      <div className="space-y-2">
                        {filteredResults.customOrders.map((order) => (
                          <Link
                            key={order.id}
                            href={`/dashboard/custom-orders?orderId=${order.id}`}
                            onClick={() => setIsOpen(false)}
                            className="block p-2 rounded hover:bg-muted transition-colors"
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

                  {/* Customers - Only show when NOT on credentials page */}
                  {!isCredentialsPage && filteredResults.customers && filteredResults.customers.length > 0 && (
                    <div className="p-4">
                      <h3 className="text-xs font-semibold text-muted-foreground mb-2">CUSTOMERS</h3>
                      <div className="space-y-2">
                        {filteredResults.customers.map((customer) => (
                          <Link
                            key={customer.id}
                            href={`/dashboard/customers/${customer.id}`}
                            onClick={() => setIsOpen(false)}
                            className="block p-2 rounded hover:bg-muted transition-colors"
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

                  {/* SKUs - Only show when NOT on credentials page */}
                  {!isCredentialsPage && filteredResults.skus && filteredResults.skus.length > 0 && (
                    <div className="p-4">
                      <h3 className="text-xs font-semibold text-muted-foreground mb-2">SKUs</h3>
                      <div className="space-y-2">
                        {filteredResults.skus.map((sku) => (
                          <Link
                            key={sku.normalizedSku}
                            href={`/dashboard/skus/${encodeURIComponent(sku.normalizedSku)}`}
                            onClick={() => setIsOpen(false)}
                            className="block p-2 rounded hover:bg-muted transition-colors"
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

