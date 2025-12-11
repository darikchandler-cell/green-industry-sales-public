'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DatePicker } from '@/components/ui/date-picker';
import { X, Filter, ChevronDown, AlertTriangle, ShoppingCart, CreditCard, Layers } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export interface FilterState {
  status?: string[];
  platform?: string[];
  dateFrom?: string;
  dateTo?: string;
  margin?: 'negative' | 'positive' | 'zero';
  orderSource?: 'platform' | 'custom' | 'all';
}

interface AdvancedFiltersProps {
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  availableStatuses?: string[];
  availablePlatforms?: string[];
  showDateRange?: boolean;
  showOrderSource?: boolean;
}

export function AdvancedFilters({
  filters,
  onFiltersChange,
  availableStatuses = [],
  availablePlatforms = [],
  showDateRange = true,
  showOrderSource = false,
}: AdvancedFiltersProps) {
  const [isOpen, setIsOpen] = useState(false);

  const handleStatusToggle = (status: string) => {
    const current = filters.status || [];
    const newStatus = current.includes(status)
      ? current.filter(s => s !== status)
      : [...current, status];
    onFiltersChange({ ...filters, status: newStatus.length > 0 ? newStatus : undefined });
  };

  const handlePlatformToggle = (platform: string) => {
    const current = filters.platform || [];
    const newPlatform = current.includes(platform)
      ? current.filter(p => p !== platform)
      : [...current, platform];
    onFiltersChange({ ...filters, platform: newPlatform.length > 0 ? newPlatform : undefined });
  };

  const handleOrderSourceChange = (source: 'platform' | 'custom' | 'all') => {
    // 'all' is the default, so we store undefined for it
    onFiltersChange({ ...filters, orderSource: source === 'all' ? undefined : source });
  };

  const clearFilters = () => {
    onFiltersChange({});
  };

  const activeFilterCount =
    (filters.status?.length || 0) +
    (filters.platform?.length || 0) +
    (filters.dateFrom ? 1 : 0) +
    (filters.dateTo ? 1 : 0) +
    (filters.margin ? 1 : 0) +
    (filters.orderSource ? 1 : 0);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setIsOpen(!isOpen)}
          className="gap-2"
        >
          <Filter className="h-4 w-4" />
          Filters
          {activeFilterCount > 0 && (
            <Badge variant="default" className="ml-1">
              {activeFilterCount}
            </Badge>
          )}
          <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </Button>
        {activeFilterCount > 0 && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X className="h-4 w-4 mr-1" />
            Clear All
          </Button>
        )}
      </div>

      {isOpen && (
        <Card>
          <CardContent className="pt-4 space-y-4">
            {/* Order Source Filter */}
            {showOrderSource && (
              <div>
                <label className="text-sm font-medium mb-2 block">Order Source</label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={!filters.orderSource ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => handleOrderSourceChange('all')}
                    className="text-xs"
                  >
                    <Layers className="h-4 w-4 mr-2" />
                    All Orders
                  </Button>
                  <Button
                    variant={filters.orderSource === 'platform' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => handleOrderSourceChange('platform')}
                    className="text-xs"
                  >
                    <ShoppingCart className="h-4 w-4 mr-2" />
                    Platform Orders
                  </Button>
                  <Button
                    variant={filters.orderSource === 'custom' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => handleOrderSourceChange('custom')}
                    className="text-xs"
                  >
                    <CreditCard className="h-4 w-4 mr-2" />
                    Custom Orders
                  </Button>
                </div>
              </div>
            )}

            {/* Margin Filters */}
            <div>
              <label className="text-sm font-medium mb-2 block">Margin</label>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant={filters.margin === 'negative' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => onFiltersChange({ ...filters, margin: filters.margin === 'negative' ? undefined : 'negative' })}
                  className={filters.margin === 'negative' ? 'bg-red-600 hover:bg-red-700 text-white' : 'border-red-300 text-red-700 hover:bg-red-50 dark:border-red-700 dark:text-red-400 dark:hover:bg-red-950/30'}
                >
                  <AlertTriangle className="h-4 w-4 mr-2" />
                  Negative Margin
                </Button>
              </div>
            </div>

            {/* Status Filters */}
            {availableStatuses.length > 0 && (
              <div>
                <label className="text-sm font-medium mb-2 block">Status</label>
                <div className="flex flex-wrap gap-2">
                  {availableStatuses.map((status) => {
                    const isSelected = filters.status?.includes(status);
                    // Capitalize first letter for display
                    const displayLabel = status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
                    return (
                      <Button
                        key={status}
                        variant={isSelected ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => handleStatusToggle(status)}
                        className="text-xs"
                      >
                        {displayLabel}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Platform Filters */}
            {availablePlatforms.length > 0 && (
              <div>
                <label className="text-sm font-medium mb-2 block">Platform</label>
                <div className="flex flex-wrap gap-2">
                  {availablePlatforms.map((platform) => {
                    const isSelected = filters.platform?.includes(platform);
                    // Convert to title case for display
                    const displayLabel = platform
                      .split('-')
                      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
                      .join(' ');
                    return (
                      <Button
                        key={platform}
                        variant={isSelected ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => handlePlatformToggle(platform)}
                        className="text-xs"
                      >
                        {displayLabel}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Date Range */}
            {showDateRange && (
              <div>
                <label className="text-sm font-medium mb-2 block">Date Range</label>
                <div className="grid grid-cols-2 gap-2">
                  <DatePicker
                    value={filters.dateFrom || ''}
                    onChange={(value) =>
                      onFiltersChange({ ...filters, dateFrom: value || undefined })
                    }
                    max={filters.dateTo}
                    placeholder="From"
                  />
                  <DatePicker
                    value={filters.dateTo || ''}
                    onChange={(value) =>
                      onFiltersChange({ ...filters, dateTo: value || undefined })
                    }
                    min={filters.dateFrom}
                    placeholder="To"
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Active Filter Chips */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap gap-2">
          {filters.status?.map((status) => {
            // Capitalize first letter for display
            const displayLabel = status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
            return (
            <Badge key={status} variant="secondary" className="gap-1">
                Status: {displayLabel}
              <button
                onClick={() => handleStatusToggle(status)}
                className="ml-1 hover:bg-secondary-foreground/20 rounded-full p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
            );
          })}
          {filters.platform?.map((platform) => {
            // Convert to title case for display
            const displayLabel = platform
              .split('-')
              .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
              .join(' ');
            return (
              <Badge key={platform} variant="secondary" className="gap-1">
                Platform: {displayLabel}
                <button
                  onClick={() => handlePlatformToggle(platform)}
                  className="ml-1 hover:bg-secondary-foreground/20 rounded-full p-0.5"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            );
          })}
          {filters.dateFrom && (
            <Badge variant="secondary" className="gap-1">
              From: {filters.dateFrom}
              <button
                onClick={() => onFiltersChange({ ...filters, dateFrom: undefined })}
                className="ml-1 hover:bg-secondary-foreground/20 rounded-full p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {filters.dateTo && (
            <Badge variant="secondary" className="gap-1">
              To: {filters.dateTo}
              <button
                onClick={() => onFiltersChange({ ...filters, dateTo: undefined })}
                className="ml-1 hover:bg-secondary-foreground/20 rounded-full p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {filters.margin && (
            <Badge variant="secondary" className="gap-1">
              Margin: {filters.margin.charAt(0).toUpperCase() + filters.margin.slice(1)}
              <button
                onClick={() => onFiltersChange({ ...filters, margin: undefined })}
                className="ml-1 hover:bg-secondary-foreground/20 rounded-full p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {filters.orderSource && (
            <Badge variant="secondary" className="gap-1">
              Source: {filters.orderSource === 'platform' ? 'Platform Orders' : 'Custom Orders'}
              <button
                onClick={() => onFiltersChange({ ...filters, orderSource: undefined })}
                className="ml-1 hover:bg-secondary-foreground/20 rounded-full p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}

