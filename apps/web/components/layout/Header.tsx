'use client';

import { signOut } from 'next-auth/react';
import { LogOut, ChevronLeft, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { GlobalSearch } from '@/components/dashboard/GlobalSearch';
import { useSession } from 'next-auth/react';
import { useSidebar } from './SidebarContext';
import { cn } from '@/lib/utils';
import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { X, Loader2 } from 'lucide-react';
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
    totalGross: number | null;
  }>;
  customOrders: Array<{
    id: number;
    type: string;
    orderNumber: string | null;
    customerName: string | null;
    customerEmail: string | null;
    placedAt: Date;
    totalGross: number | null;
  }>;
  customers: Array<{
    id: number;
    email: string | null;
    firstName: string | null;
    lastName: string | null;
    totalOrders: number;
    totalRevenue: number | null;
  }>;
  skus: Array<{
    normalizedSku: string;
    rawSku: string;
    title: string | null;
  }>;
}

async function fetchSearchResults(query: string): Promise<SearchResult> {
  const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
  const result: APIResponse<SearchResult> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to search');
  }
  return result.data;
}

export function Header() {
  const { data: session } = useSession();
  const { isCollapsed, toggleCollapse } = useSidebar();
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const { data: searchResults, isLoading: isSearchLoading } = useQuery({
    queryKey: ['search', searchQuery],
    queryFn: () => fetchSearchResults(searchQuery),
    enabled: searchQuery.length >= 2 && isMobileSearchOpen,
    staleTime: 5000,
  });

  // Close mobile search on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (mobileSearchRef.current && !mobileSearchRef.current.contains(event.target as Node)) {
        setIsMobileSearchOpen(false);
        setSearchQuery('');
      }
    }
    if (isMobileSearchOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isMobileSearchOpen]);

  // Focus input when mobile search opens
  useEffect(() => {
    if (isMobileSearchOpen) {
      setTimeout(() => mobileInputRef.current?.focus(), 100);
    }
  }, [isMobileSearchOpen]);

  return (
    <header className="sticky top-0 z-40 bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 border-b border-border">
      <div
        className={cn(
          'flex h-16 items-center pr-4 sm:pl-6 sm:pr-6 transition-all duration-300',
          isCollapsed ? 'lg:pl-20' : 'lg:pl-64',
          'lg:pr-8'
        )}
      >
        {/* Collapse/Expand Button - Desktop only */}
        <button
          onClick={toggleCollapse}
          className={cn(
            'hidden lg:flex absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-card border border-border shadow-md hover:bg-accent transition-colors items-center justify-center z-10',
            isCollapsed ? 'rotate-180' : ''
          )}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronLeft className="h-4 w-4 text-muted-foreground" />
        </button>
        {/* Logo - Centered on mobile, left-aligned on desktop */}
        <h1 className="text-xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent absolute left-1/2 transform -translate-x-1/2 lg:static lg:transform-none lg:ml-0 whitespace-nowrap lg:hidden">
          Revnitic Light
        </h1>
        {/* Search - Desktop only, centered */}
        <div className="absolute left-1/2 transform -translate-x-1/2 hidden md:block">
          <GlobalSearch />
        </div>
        <div className="flex items-center gap-3 ml-auto">
          {/* Search icon - Mobile only */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsMobileSearchOpen(true)}
            className="md:hidden"
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </Button>
          <ThemeToggle />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => signOut({ callbackUrl: '/login' })}
          >
            <LogOut className="h-4 w-4 lg:mr-2" />
            <span className="hidden lg:inline">Sign Out</span>
          </Button>
        </div>
      </div>
      {/* Mobile Search Modal */}
      {isMobileSearchOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => {
            setIsMobileSearchOpen(false);
            setSearchQuery('');
          }} />
          <Card className="relative w-full max-w-2xl max-h-[80vh] overflow-hidden shadow-2xl z-10">
            <div className="flex items-center border-b px-4 py-3">
              <Search className="h-5 w-5 text-muted-foreground mr-3" />
              <input
                ref={mobileInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search orders, customers, SKUs..."
                className="flex-1 bg-transparent outline-none text-sm"
                autoFocus
              />
              {isSearchLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsMobileSearchOpen(false);
                  setSearchQuery('');
                }}
                className="ml-2 h-6 w-6 p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <CardContent className="p-0 max-h-[60vh] overflow-y-auto" ref={mobileSearchRef}>
              {searchQuery.length < 2 ? (
                <div className="p-8 text-center text-muted-foreground">
                  <Search className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Type at least 2 characters to search</p>
                </div>
              ) : searchResults ? (
                <div className="p-4 space-y-4">
                  {searchResults.orders && searchResults.orders.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold mb-2 px-2">Orders ({searchResults.orders.length})</h3>
                      <div className="space-y-1">
                        {searchResults.orders.slice(0, 5).map((order) => (
                          <Link
                            key={order.id}
                            href={`/dashboard/orders/${order.id}`}
                            onClick={() => {
                              setIsMobileSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="block px-4 py-2 hover:bg-accent rounded-md transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="font-medium">{order.orderNumber || `Order #${order.id}`}</p>
                                <p className="text-sm text-muted-foreground">
                                  {order.customerName || order.customerEmail} • {format(new Date(order.placedAt), 'MMM d, yyyy')}
                                </p>
                              </div>
                              {order.totalGross && (
                                <p className="text-sm font-medium">${Number(order.totalGross).toFixed(2)}</p>
                              )}
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {searchResults.customers && searchResults.customers.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold mb-2 px-2">Customers ({searchResults.customers.length})</h3>
                      <div className="space-y-1">
                        {searchResults.customers.slice(0, 5).map((customer) => (
                          <Link
                            key={customer.id}
                            href={`/dashboard/customers/${customer.id}`}
                            onClick={() => {
                              setIsMobileSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="block px-4 py-2 hover:bg-accent rounded-md transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="font-medium">
                                  {customer.firstName && customer.lastName
                                    ? `${customer.firstName} ${customer.lastName}`
                                    : customer.email || `Customer #${customer.id}`}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  {customer.totalOrders} orders • ${Number(customer.totalRevenue || 0).toFixed(2)} revenue
                                </p>
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {searchResults.skus && searchResults.skus.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold mb-2 px-2">SKUs ({searchResults.skus.length})</h3>
                      <div className="space-y-1">
                        {searchResults.skus.slice(0, 5).map((sku) => (
                          <div
                            key={sku.normalizedSku}
                            className="px-4 py-2 hover:bg-accent rounded-md transition-colors"
                          >
                            <p className="font-medium">{sku.normalizedSku}</p>
                            {sku.title && <p className="text-sm text-muted-foreground">{sku.title}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {(!searchResults.orders || searchResults.orders.length === 0) &&
                   (!searchResults.customers || searchResults.customers.length === 0) &&
                   (!searchResults.skus || searchResults.skus.length === 0) && (
                    <div className="p-8 text-center text-muted-foreground">
                      <p>No results found</p>
                    </div>
                  )}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}
    </header>
  );
}

