'use client';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import type { Customer, PaginatedResponse, APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';
import { toTitleCase } from '@/lib/utils';
import { formatPhoneNumber } from '@/lib/utils/phoneFormatter';
import { Download, RefreshCw, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Multiselect } from '@/components/ui/multiselect';

type SortField = 'name' | 'email' | 'phone' | 'city' | 'state' | 'country' | 'orders' | 'revenue';
type SortDirection = 'asc' | 'desc';

// Convert country name to ISO 3166-1 alpha-2 code
function getCountryCode(country: string | null): string | null {
  if (!country) return null;
  
  const normalized = country.trim().toUpperCase();
  
  // Valid ISO 3166-1 alpha-2 country codes (most common ones)
  const validCodes = new Set([
    'US', 'CA', 'GB', 'AU', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'CH', 'AT', 'SE', 'NO', 'DK', 'FI',
    'IE', 'PT', 'PL', 'CZ', 'HU', 'GR', 'RO', 'BG', 'HR', 'SK', 'SI', 'EE', 'LV', 'LT', 'RU', 'UA',
    'JP', 'CN', 'KR', 'IN', 'BR', 'MX', 'AR', 'CL', 'CO', 'PE', 'NZ', 'ZA', 'NG', 'KE', 'EG', 'MA',
    'IL', 'SA', 'AE', 'SG', 'MY', 'TH', 'VN', 'PH', 'ID', 'TW', 'HK', 'PR', 'JM', 'BS', 'BB', 'TT',
  ]);
  
  // If already a valid 2-letter code, return it
  if (normalized.length === 2 && validCodes.has(normalized)) {
    return normalized;
  }
  
  // Common country name to ISO code mappings
  const countryMap: Record<string, string> = {
    'UNITED STATES': 'US',
    'UNITED STATES OF AMERICA': 'US',
    'USA': 'US',
    'U.S.A.': 'US',
    'U.S.': 'US',
    'U.S': 'US',
    'AMERICA': 'US',
    'US': 'US',
    'UN': 'US', // Common data error - UN is not a country, likely meant US
    'UNITED KINGDOM': 'GB',
    'UK': 'GB',
    'GREAT BRITAIN': 'GB',
    'ENGLAND': 'GB',
    'SCOTLAND': 'GB',
    'WALES': 'GB',
    'NORTHERN IRELAND': 'GB',
    'CANADA': 'CA',
    'AUSTRALIA': 'AU',
    'GERMANY': 'DE',
    'DEUTSCHLAND': 'DE',
    'FRANCE': 'FR',
    'SPAIN': 'ES',
    'ESPAÑA': 'ES',
    'ITALY': 'IT',
    'ITALIA': 'IT',
    'NETHERLANDS': 'NL',
    'HOLLAND': 'NL',
    'THE NETHERLANDS': 'NL',
    'BELGIUM': 'BE',
    'SWITZERLAND': 'CH',
    'AUSTRIA': 'AT',
    'SWEDEN': 'SE',
    'NORWAY': 'NO',
    'DENMARK': 'DK',
    'FINLAND': 'FI',
    'IRELAND': 'IE',
    'REPUBLIC OF IRELAND': 'IE',
    'PORTUGAL': 'PT',
    'POLAND': 'PL',
    'CZECH REPUBLIC': 'CZ',
    'CZECHIA': 'CZ',
    'HUNGARY': 'HU',
    'GREECE': 'GR',
    'ROMANIA': 'RO',
    'BULGARIA': 'BG',
    'CROATIA': 'HR',
    'SLOVAKIA': 'SK',
    'SLOVENIA': 'SI',
    'ESTONIA': 'EE',
    'LATVIA': 'LV',
    'LITHUANIA': 'LT',
    'RUSSIA': 'RU',
    'RUSSIAN FEDERATION': 'RU',
    'UKRAINE': 'UA',
    'JAPAN': 'JP',
    'CHINA': 'CN',
    'SOUTH KOREA': 'KR',
    'KOREA': 'KR',
    'REPUBLIC OF KOREA': 'KR',
    'INDIA': 'IN',
    'BRAZIL': 'BR',
    'BRASIL': 'BR',
    'MEXICO': 'MX',
    'MÉXICO': 'MX',
    'ARGENTINA': 'AR',
    'CHILE': 'CL',
    'COLOMBIA': 'CO',
    'PERU': 'PE',
    'PERÚ': 'PE',
    'NEW ZEALAND': 'NZ',
    'SOUTH AFRICA': 'ZA',
    'NIGERIA': 'NG',
    'KENYA': 'KE',
    'EGYPT': 'EG',
    'MOROCCO': 'MA',
    'ISRAEL': 'IL',
    'SAUDI ARABIA': 'SA',
    'UAE': 'AE',
    'UNITED ARAB EMIRATES': 'AE',
    'SINGAPORE': 'SG',
    'MALAYSIA': 'MY',
    'THAILAND': 'TH',
    'VIETNAM': 'VN',
    'VIET NAM': 'VN',
    'PHILIPPINES': 'PH',
    'INDONESIA': 'ID',
    'TAIWAN': 'TW',
    'HONG KONG': 'HK',
    'PUERTO RICO': 'PR',
    'JAMAICA': 'JM',
    'BAHAMAS': 'BS',
    'THE BAHAMAS': 'BS',
    'BARBADOS': 'BB',
    'TRINIDAD AND TOBAGO': 'TT',
  };
  
  // Check map first
  if (countryMap[normalized]) {
    return countryMap[normalized];
  }
  
  // If 2 letters but not in valid codes, check if it looks like a typo for US
  if (normalized.length === 2) {
    // Common typos/errors that should be US
    if (['UN', 'UA'].includes(normalized) === false && validCodes.has(normalized)) {
      return normalized;
    }
    // Default unknown 2-letter codes to showing as-is but flag might not work
    return normalized;
  }
  
  // For longer strings, try to extract something useful
  // If it contains "united" and "states", it's probably US
  if (normalized.includes('UNITED') && normalized.includes('STATE')) {
    return 'US';
  }
  
  // Last resort: take first 2 chars if they form a valid code
  const firstTwo = normalized.slice(0, 2);
  if (validCodes.has(firstTwo)) {
    return firstTwo;
  }
  
  // Return null if we can't determine the country
  return null;
}

// Convert ISO 3166-1 alpha-2 country code to flag emoji
function getCountryFlag(countryCode: string | null): string {
  if (!countryCode) return '';
  
  // Normalize to uppercase 2-letter code
  const code = countryCode.toUpperCase().slice(0, 2);
  
  // Validate it's a valid 2-letter code
  if (code.length !== 2 || !/^[A-Z]{2}$/.test(code)) return '';
  
  // Convert country code to flag emoji using regional indicator symbols
  // Each letter is converted to its regional indicator symbol (U+1F1E6 to U+1F1FF)
  // U+1F1E6 = 127462 (🇦), so we add (charCode - 65) to get the right symbol
  const codePoints = code
    .split('')
    .map(char => {
      const charCode = char.charCodeAt(0);
      if (charCode < 65 || charCode > 90) return ''; // A-Z only
      return String.fromCodePoint(127462 + (charCode - 65)); // 127462 = U+1F1E6
    })
    .filter(Boolean);
  
  return codePoints.length === 2 ? codePoints.join('') : '';
}

async function fetchCustomers(params: {
  limit?: number;
  offset?: number;
  sortBy?: SortField;
  sortOrder?: SortDirection;
  city?: string[];
  state?: string[];
  country?: string[];
  minOrders?: number;
  maxOrders?: number;
  minRevenue?: number;
  maxRevenue?: number;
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
  if (params.city && params.city.length > 0) {
    params.city.forEach(city => queryParams.append('city', city));
  }
  if (params.state && params.state.length > 0) {
    params.state.forEach(state => queryParams.append('state', state));
  }
  if (params.country && params.country.length > 0) {
    params.country.forEach(country => queryParams.append('country', country));
  }
  if (params.minOrders !== undefined) {
    queryParams.set('minOrders', params.minOrders.toString());
  }
  if (params.maxOrders !== undefined) {
    queryParams.set('maxOrders', params.maxOrders.toString());
  }
  if (params.minRevenue !== undefined) {
    queryParams.set('minRevenue', params.minRevenue.toString());
  }
  if (params.maxRevenue !== undefined) {
    queryParams.set('maxRevenue', params.maxRevenue.toString());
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
  // Multi-sort state: array of { field, direction }
  const [sorts, setSorts] = useState<Array<{ field: SortField; direction: SortDirection }>>([
    { field: 'revenue', direction: 'desc' }
  ]);
  const limit = 50;

  // Filter state
  const [filters, setFilters] = useState({
    city: [] as string[],
    state: [] as string[],
    country: [] as string[],
    minOrders: '',
    maxOrders: '',
    minRevenue: '',
    maxRevenue: '',
  });

  // Filter options
  const { data: filterOptions } = useQuery({
    queryKey: ['customer-filter-options'],
    queryFn: async () => {
      const response = await fetch('/api/customers/filter-options');
      const result: APIResponse<{ cities: string[]; states: string[]; countries: string[] }> = await response.json();
      if (!result.success || !result.data) {
        throw new Error(result.error || 'Failed to fetch filter options');
      }
      return result.data;
    },
  });

  // Get primary sort for API (backward compatibility)
  const primarySort = sorts[0] || { field: 'revenue' as SortField, direction: 'desc' as SortDirection };

  const { data: rawData, isLoading, refetch } = useQuery({
    queryKey: ['customers', page, primarySort.field, primarySort.direction, filters],
    queryFn: () => fetchCustomers({ 
      limit, 
      offset: page * limit,
      sortBy: primarySort.field,
      sortOrder: primarySort.direction,
      city: filters.city.length > 0 ? filters.city : undefined,
      state: filters.state.length > 0 ? filters.state : undefined,
      country: filters.country.length > 0 ? filters.country : undefined,
      minOrders: filters.minOrders ? parseInt(filters.minOrders) : undefined,
      maxOrders: filters.maxOrders ? parseInt(filters.maxOrders) : undefined,
      minRevenue: filters.minRevenue ? parseFloat(filters.minRevenue) : undefined,
      maxRevenue: filters.maxRevenue ? parseFloat(filters.maxRevenue) : undefined,
    }),
  });

  // Apply client-side multi-sort
  const data = rawData ? {
    ...rawData,
    items: [...rawData.items].sort((a, b) => {
      if (sorts.length === 0) return 0;
      
      for (const sort of sorts) {
        let comparison = 0;
        
        switch (sort.field) {
          case 'name':
            const aName = (a.firstName || '') + ' ' + (a.lastName || '');
            const bName = (b.firstName || '') + ' ' + (b.lastName || '');
            comparison = aName.trim().localeCompare(bName.trim());
            break;
          case 'email':
            const aEmail = a.email || '';
            const bEmail = b.email || '';
            comparison = aEmail.localeCompare(bEmail);
            break;
          case 'phone':
            const aPhone = a.phone || '';
            const bPhone = b.phone || '';
            comparison = aPhone.localeCompare(bPhone);
            break;
          case 'city':
            const aCity = a.shippingCity || a.billingCity || '';
            const bCity = b.shippingCity || b.billingCity || '';
            comparison = aCity.localeCompare(bCity);
            break;
          case 'state':
            const aState = a.shippingState || a.billingState || '';
            const bState = b.shippingState || b.billingState || '';
            comparison = aState.localeCompare(bState);
            break;
          case 'country':
            const aCountry = a.shippingCountry || a.billingCountry || '';
            const bCountry = b.shippingCountry || b.billingCountry || '';
            comparison = aCountry.localeCompare(bCountry);
            break;
          case 'orders':
            comparison = a.totalOrders - b.totalOrders;
            break;
          case 'revenue':
            comparison = a.totalRevenue - b.totalRevenue;
            break;
        }
        
        if (comparison !== 0) {
          return sort.direction === 'asc' ? comparison : -comparison;
        }
      }
      
      return 0;
    })
  } : rawData;

  // Debug: Log phone number data when data changes
  useEffect(() => {
    if (data) {
      const customersWithPhone = data?.items.filter(c => c.phone && c.phone.trim() !== '').length || 0;
      console.log('[CustomersClient] Loaded customers:', {
        total: data?.items.length || 0,
        withPhone: customersWithPhone,
        samplePhones: data?.items.slice(0, 5).map(c => ({ id: c.id, email: c.email, phone: c.phone })),
      });
    }
  }, [data]);

  const handleSort = (field: SortField) => {
    setSorts((currentSorts) => {
      const existingIndex = currentSorts.findIndex(s => s.field === field);
      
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
        return [...currentSorts, { field, direction: 'asc' }];
      }
    });
    setPage(0);
  };

  const handleFilterChange = (key: keyof typeof filters, value: string | string[]) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(0);
  };

  const clearFilters = () => {
    setFilters({
      city: [],
      state: [],
      country: [],
      minOrders: '',
      maxOrders: '',
      minRevenue: '',
      maxRevenue: '',
    });
    setPage(0);
  };

  const hasActiveFilters = filters.city.length > 0 || filters.state.length > 0 || filters.country.length > 0 ||
    filters.minOrders !== '' || filters.maxOrders !== '' || filters.minRevenue !== '' || filters.maxRevenue !== '';

  const getSortIcon = (field: SortField) => {
    const sort = sorts.find(s => s.field === field);
    if (!sort) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-50" />;
    if (sort.direction === 'asc') return <ArrowUp className="h-3 w-3 ml-1" />;
    return <ArrowDown className="h-3 w-3 ml-1" />;
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const handleExport = async () => {
    try {
      const response = await fetch('/api/export/customers');
      if (!response.ok) {
        throw new Error('Failed to export customers');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `customers-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export customers. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl md:text-[24px] font-bold tracking-tight truncate">Customers</h2>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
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
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg md:text-2xl">All Customers</CardTitle>
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-8"
              >
                <X className="h-4 w-4 mr-1" />
                <span className="hidden sm:inline">Clear Filters</span>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="mb-6 p-3 md:p-4 border rounded-lg bg-muted/30">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">City</div>
                <Multiselect
                  options={filterOptions?.cities || []}
                  value={filters.city}
                  onChange={(value) => handleFilterChange('city', value)}
                  placeholder="Select cities"
                  searchPlaceholder="Search cities..."
                  className="h-9 md:h-8"
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">State</div>
                <Multiselect
                  options={filterOptions?.states || []}
                  value={filters.state}
                  onChange={(value) => handleFilterChange('state', value)}
                  placeholder="Select states"
                  searchPlaceholder="Search states..."
                  className="h-9 md:h-8"
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Country</div>
                <Multiselect
                  options={filterOptions?.countries || []}
                  value={filters.country}
                  onChange={(value) => handleFilterChange('country', value)}
                  placeholder="Select countries"
                  searchPlaceholder="Search countries..."
                  className="h-9 md:h-8"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:contents">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-muted-foreground">Min Orders</div>
                  <Input
                    type="number"
                    placeholder="Min"
                    value={filters.minOrders}
                    onChange={(e) => handleFilterChange('minOrders', e.target.value)}
                    className="h-9 md:h-8 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-muted-foreground">Max Orders</div>
                  <Input
                    type="number"
                    placeholder="Max"
                    value={filters.maxOrders}
                    onChange={(e) => handleFilterChange('maxOrders', e.target.value)}
                    className="h-9 md:h-8 text-xs"
                  />
                </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 md:gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Min LTV</div>
                <Input
                  type="number"
                  placeholder="Min $"
                  value={filters.minRevenue}
                  onChange={(e) => handleFilterChange('minRevenue', e.target.value)}
                  className="h-9 md:h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Max LTV</div>
                <Input
                  type="number"
                  placeholder="Max $"
                  value={filters.maxRevenue}
                  onChange={(e) => handleFilterChange('maxRevenue', e.target.value)}
                  className="h-9 md:h-8 text-xs"
                />
              </div>
            </div>
          </div>
          {isLoading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : (
            <>
              {/* Mobile: stacked cards, Desktop: table */}
              <div className="md:overflow-visible">
                <table className="w-full block md:table border-separate border-spacing-0">
                  <thead className="hidden md:table-header-group">
                    <tr className="border-b">
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('name')}
                      >
                        <div className="flex items-center">
                          Name
                          {getSortIcon('name')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('email')}
                      >
                        <div className="flex items-center">
                          Email
                          {getSortIcon('email')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('phone')}
                      >
                        <div className="flex items-center">
                          Phone
                          {getSortIcon('phone')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('city')}
                      >
                        <div className="flex items-center">
                          City
                          {getSortIcon('city')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('state')}
                      >
                        <div className="flex items-center">
                          State
                          {getSortIcon('state')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('country')}
                      >
                        <div className="flex items-center">
                          Country
                          {getSortIcon('country')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('orders')}
                      >
                        <div className="flex items-center">
                          Orders
                          {getSortIcon('orders')}
                        </div>
                      </th>
                      <th 
                        className="text-left px-1.5 py-1.5 text-xs font-normal cursor-pointer hover:bg-muted/50 transition-colors select-none"
                        onClick={() => handleSort('revenue')}
                      >
                        <div className="flex items-center">
                          LTV
                          {getSortIcon('revenue')}
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group space-y-3 md:space-y-0">
                    {data?.items.map((customer) => {
                      const name = customer.firstName || customer.lastName
                        ? toTitleCase(`${customer.firstName || ''} ${customer.lastName || ''}`.trim())
                        : '—';
                      const city = customer.shippingCity || customer.billingCity 
                        ? toTitleCase(customer.shippingCity || customer.billingCity || '')
                        : '—';
                      const state = customer.shippingState || customer.billingState || '—';
                      const country = customer.shippingCountry || customer.billingCountry || null;
                      const countryCode = getCountryCode(country);
                      const flag = countryCode ? getCountryFlag(countryCode) : '';
                      return (
                        <tr key={customer.id} className="block md:table-row border rounded-lg md:rounded-none md:border-b md:border-t-0 md:border-x-0 shadow-sm md:shadow-none bg-card hover:bg-muted/50 transition-colors p-4 md:p-0">
                          {/* Name - Full width header on mobile */}
                          <td className="block md:table-cell pb-3 md:pb-0 md:px-1.5 md:py-1.5 text-sm md:text-xs text-foreground font-normal border-b md:border-none">
                            <div className="flex flex-col md:py-1 md:min-h-[3rem] md:justify-center">
                              <div className="flex items-center justify-between md:justify-start gap-2">
                                <Link
                                  href={`/dashboard/customers/${customer.id}`}
                                  className="text-primary hover:underline font-semibold md:font-normal text-base md:text-xs"
                                >
                                  <CopyableText value={name !== '—' ? name : null} className="flex-row-reverse md:flex-row">
                                    {name}
                                  </CopyableText>
                                </Link>
                                {/* Platform badges - visible on mobile only */}
                                {(customer as any).platforms && (customer as any).platforms.length > 0 && (
                                  <div className="flex gap-1 md:hidden">
                                    {(customer as any).platforms.map((platform: string) => {
                                      const getPlatformStyle = (p: string) => {
                                        switch (p.toLowerCase()) {
                                          case 'woocommerce':
                                            return { label: 'WOO', color: 'bg-purple-600 text-white' };
                                          case 'shopify':
                                            return { label: 'SHOP', color: 'bg-green-600 text-white' };
                                          case 'walmart':
                                            return { label: 'WMT', color: 'bg-blue-600 text-white' };
                                          case 'amazon':
                                            return { label: 'AMZ', color: 'bg-orange-600 text-white' };
                                          default:
                                            return { label: p.slice(0, 3).toUpperCase(), color: 'bg-gray-500 text-white' };
                                        }
                                      };
                                      const { label, color } = getPlatformStyle(platform);
                                      return (
                                        <span 
                                          key={platform}
                                          className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${color}`}
                                        >
                                          {label}
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                              {customer.company && (
                                <span className="text-xs text-muted-foreground mt-0.5">
                                  {customer.company}
                                </span>
                              )}
                            </div>
                          </td>
                          {/* Email */}
                          <td className="flex md:table-cell justify-between items-center py-1.5 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal">
                            <span className="font-medium text-muted-foreground md:hidden">Email</span>
                            <div className="text-right md:text-left truncate max-w-[200px] md:max-w-none">
                              {customer.email ? (
                                <a href={`mailto:${customer.email}`} className="text-primary hover:underline">
                                  <CopyableText value={customer.email}>
                                    {customer.email}
                                  </CopyableText>
                                </a>
                              ) : (
                                <span>—</span>
                              )}
                            </div>
                          </td>
                          {/* Phone */}
                          <td className="flex md:table-cell justify-between items-center py-1.5 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal">
                            <span className="font-medium text-muted-foreground md:hidden">Phone</span>
                            <div className="text-right md:text-left">
                              <CopyableText value={customer.phone || null}>
                                {customer.phone ? formatPhoneNumber(customer.phone) : '—'}
                              </CopyableText>
                            </div>
                          </td>
                          {/* City */}
                          <td className="flex md:table-cell justify-between items-center py-1.5 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal">
                            <span className="font-medium text-muted-foreground md:hidden">City</span>
                            <div className="text-right md:text-left">{city}</div>
                          </td>
                          {/* State */}
                          <td className="flex md:table-cell justify-between items-center py-1.5 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal">
                            <span className="font-medium text-muted-foreground md:hidden">State</span>
                            <div className="text-right md:text-left">{state}</div>
                          </td>
                          {/* Country */}
                          <td className="flex md:table-cell justify-between items-center py-1.5 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal">
                            <span className="font-medium text-muted-foreground md:hidden">Country</span>
                            <div className="text-right md:text-left">
                              {countryCode ? (
                                <div className="flex items-center gap-1.5 justify-end md:justify-start flex-row-reverse md:flex-row">
                                  <span className="text-lg">{flag}</span>
                                  <CopyableText value={countryCode}>
                                    <span className="text-xs font-mono">{countryCode}</span>
                                  </CopyableText>
                                </div>
                              ) : (
                                '—'
                              )}
                            </div>
                          </td>
                          {/* Orders */}
                          <td className="flex md:table-cell justify-between items-center py-1.5 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal">
                            <span className="font-medium text-muted-foreground md:hidden">Orders</span>
                            <div className="text-right md:text-left">{customer.totalOrders}</div>
                          </td>
                          {/* LTV */}
                          <td className="flex md:table-cell justify-between items-center pt-2 md:pt-0 md:px-1.5 md:py-1.5 text-xs text-foreground font-normal border-t md:border-none mt-2 md:mt-0">
                            <span className="font-medium text-muted-foreground md:hidden">LTV</span>
                            <div className="text-right md:text-left font-semibold md:font-normal text-green-600 md:text-foreground">
                              <CopyableText value={customer.totalRevenue} copyRawValue>
                                {formatCurrency(customer.totalRevenue)}
                              </CopyableText>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-between mt-4 gap-3">
                <div className="text-sm text-muted-foreground order-2 sm:order-1">
                  Showing {data?.items.length || 0} of {data?.total || 0} customers
                </div>
                <div className="flex gap-2 order-1 sm:order-2">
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

