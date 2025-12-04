'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { X, Plus, Filter } from 'lucide-react';
import type { ReportFilter, FilterOperator } from '@/lib/reports/types';

interface FilterBuilderProps {
  filters: ReportFilter[];
  onFiltersChange: (filters: ReportFilter[]) => void;
  availableColumns?: Array<{ table: string; column: string; type: string }>;
  filterOptions?: {
    statuses?: string[];
    stores?: Array<{ id: number; code: string; name: string; platform: string }>;
    categories?: string[];
    brands?: string[];
    platforms?: string[];
  };
}

const FILTER_OPERATORS: Array<{ value: FilterOperator; label: string; requiresValue: boolean }> = [
  { value: 'equals', label: 'Equals', requiresValue: true },
  { value: 'not_equals', label: 'Not Equals', requiresValue: true },
  { value: 'contains', label: 'Contains', requiresValue: true },
  { value: 'not_contains', label: 'Not Contains', requiresValue: true },
  { value: 'starts_with', label: 'Starts With', requiresValue: true },
  { value: 'ends_with', label: 'Ends With', requiresValue: true },
  { value: 'greater_than', label: 'Greater Than', requiresValue: true },
  { value: 'less_than', label: 'Less Than', requiresValue: true },
  { value: 'greater_than_or_equal', label: 'Greater Than or Equal', requiresValue: true },
  { value: 'less_than_or_equal', label: 'Less Than or Equal', requiresValue: true },
  { value: 'between', label: 'Between', requiresValue: true },
  { value: 'in', label: 'In (multiple values)', requiresValue: true },
  { value: 'not_in', label: 'Not In (multiple values)', requiresValue: true },
  { value: 'is_null', label: 'Is Null', requiresValue: false },
  { value: 'is_not_null', label: 'Is Not Null', requiresValue: false },
];

// Common column presets for quick selection
const COMMON_COLUMNS = [
  { table: 'orders', column: 'status', label: 'Order Status', type: 'text' },
  { table: 'orders', column: 'placed_at', label: 'Order Date', type: 'date' },
  { table: 'orders', column: 'total_gross', label: 'Order Total', type: 'numeric' },
  { table: 'stores', column: 'platform', label: 'Platform', type: 'text' },
  { table: 'stores', column: 'code', label: 'Store Code', type: 'text' },
  { table: 'customers', column: 'email', label: 'Customer Email', type: 'text' },
  { table: 'sku_catalog', column: 'category', label: 'Category', type: 'text' },
  { table: 'sku_catalog', column: 'brand', label: 'Brand', type: 'text' },
];

export function FilterBuilder({ filters, onFiltersChange, availableColumns, filterOptions }: FilterBuilderProps) {
  const [newFilter, setNewFilter] = useState<Partial<ReportFilter>>({
    id: '',
    column: '',
    operator: 'equals',
    value: '',
  });

  const addFilter = () => {
    if (!newFilter.column || !newFilter.operator) {
      return;
    }

    // Validate value for operators that require it
    const operatorDef = FILTER_OPERATORS.find(op => op.value === newFilter.operator);
    if (operatorDef?.requiresValue && !newFilter.value && newFilter.value !== null) {
      return;
    }

    const filter: ReportFilter = {
      id: `filter-${Date.now()}-${Math.random()}`,
      column: newFilter.column,
      operator: newFilter.operator!,
      value: newFilter.value ?? null,
    };

    onFiltersChange([...filters, filter]);
    setNewFilter({ id: '', column: '', operator: 'equals', value: '' });
  };

  const removeFilter = (id: string) => {
    onFiltersChange(filters.filter(f => f.id !== id));
  };

  const updateFilter = (id: string, updates: Partial<ReportFilter>) => {
    onFiltersChange(filters.map(f => f.id === id ? { ...f, ...updates } : f));
  };

  const getColumnOptions = () => {
    if (availableColumns && availableColumns.length > 0) {
      return availableColumns.map(col => ({
        value: `${col.table}.${col.column}`,
        label: `${col.table}.${col.column}`,
        type: col.type,
      }));
    }
    return COMMON_COLUMNS.map(col => ({
      value: `${col.table}.${col.column}`,
      label: col.label,
      type: col.type,
    }));
  };

  const getValueInput = (filter: ReportFilter) => {
    const operatorDef = FILTER_OPERATORS.find(op => op.value === filter.operator);
    if (!operatorDef?.requiresValue) {
      return null;
    }

    const column = getColumnOptions().find(c => c.value === filter.column);
    const columnType = column?.type || 'text';

    // Handle special cases for common columns
    if (filter.column === 'orders.status' && filterOptions?.statuses) {
      return (
        <Select
          value={Array.isArray(filter.value) ? '' : (filter.value as string) || ''}
          onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
          className="w-full"
        >
          <option value="">Select status...</option>
          {filterOptions.statuses.map(status => (
            <option key={status} value={status}>{status}</option>
          ))}
        </Select>
      );
    }

    if (filter.column === 'stores.platform' && filterOptions?.platforms) {
      return (
        <Select
          value={Array.isArray(filter.value) ? '' : (filter.value as string) || ''}
          onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
          className="w-full"
        >
          <option value="">Select platform...</option>
          {filterOptions.platforms.map(platform => (
            <option key={platform} value={platform}>{platform}</option>
          ))}
        </Select>
      );
    }

    if (filter.column === 'sku_catalog.category' && filterOptions?.categories) {
      return (
        <Select
          value={Array.isArray(filter.value) ? '' : (filter.value as string) || ''}
          onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
          className="w-full"
        >
          <option value="">Select category...</option>
          {filterOptions.categories.map(category => (
            <option key={category} value={category}>{category}</option>
          ))}
        </Select>
      );
    }

    if (filter.column === 'sku_catalog.brand' && filterOptions?.brands) {
      return (
        <Select
          value={Array.isArray(filter.value) ? '' : (filter.value as string) || ''}
          onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
          className="w-full"
        >
          <option value="">Select brand...</option>
          {filterOptions.brands.map(brand => (
            <option key={brand} value={brand}>{brand}</option>
          ))}
        </Select>
      );
    }

    if (filter.operator === 'between') {
      const values = Array.isArray(filter.value) ? filter.value : [null, null];
      return (
        <div className="flex gap-2">
          <Input
            type={columnType === 'date' ? 'date' : columnType === 'numeric' ? 'number' : 'text'}
            placeholder="From"
            value={values[0]?.toString() || ''}
            onChange={(e) => {
              const newValues: [number, number] = [
                columnType === 'numeric' ? parseFloat(e.target.value) || 0 : e.target.value as any,
                values[1] as number,
              ];
              updateFilter(filter.id, { value: newValues });
            }}
            className="flex-1"
          />
          <Input
            type={columnType === 'date' ? 'date' : columnType === 'numeric' ? 'number' : 'text'}
            placeholder="To"
            value={values[1]?.toString() || ''}
            onChange={(e) => {
              const newValues: [number, number] = [
                values[0] as number,
                columnType === 'numeric' ? parseFloat(e.target.value) || 0 : e.target.value as any,
              ];
              updateFilter(filter.id, { value: newValues });
            }}
            className="flex-1"
          />
        </div>
      );
    }

    if (filter.operator === 'in' || filter.operator === 'not_in') {
      const values = Array.isArray(filter.value) ? filter.value : [];
      return (
        <div className="space-y-2">
          <Input
            type="text"
            placeholder="Enter values separated by commas"
            value={values.join(', ')}
            onChange={(e) => {
              const newValues = e.target.value.split(',').map(v => v.trim()).filter(v => v.length > 0);
              updateFilter(filter.id, { value: newValues });
            }}
            className="w-full"
          />
          <div className="text-xs text-muted-foreground">
            Separate multiple values with commas
          </div>
        </div>
      );
    }

    // Default input
    return (
      <Input
        type={columnType === 'date' ? 'date' : columnType === 'numeric' ? 'number' : 'text'}
        value={filter.value?.toString() || ''}
        onChange={(e) => {
          const value = columnType === 'numeric' 
            ? parseFloat(e.target.value) || 0 
            : columnType === 'date'
            ? e.target.value
            : e.target.value;
          updateFilter(filter.id, { value });
        }}
        className="w-full"
      />
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Filter className="h-5 w-5" />
          Filters
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Existing Filters */}
        {filters.length > 0 && (
          <div className="space-y-2">
            {filters.map(filter => (
              <div key={filter.id} className="flex gap-2 items-start p-3 border rounded-lg">
                <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-2">
                  <Select
                    value={filter.column}
                    onChange={(e) => updateFilter(filter.id, { column: e.target.value, value: '' })}
                  >
                    <option value="">Select column...</option>
                    {getColumnOptions().map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                  <Select
                    value={filter.operator}
                    onChange={(e) => updateFilter(filter.id, { operator: e.target.value as FilterOperator, value: '' })}
                  >
                    {FILTER_OPERATORS.map(op => (
                      <option key={op.value} value={op.value}>{op.label}</option>
                    ))}
                  </Select>
                  <div className="flex-1">
                    {getValueInput(filter)}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeFilter(filter.id)}
                  className="mt-1"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Add New Filter */}
        <div className="flex gap-2 items-end p-3 border rounded-lg bg-muted/50">
          <Select
            value={newFilter.column || ''}
            onChange={(e) => setNewFilter({ ...newFilter, column: e.target.value, value: '' })}
            className="flex-1"
          >
            <option value="">Select column...</option>
            {getColumnOptions().map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </Select>
          <Select
            value={newFilter.operator || 'equals'}
            onChange={(e) => setNewFilter({ ...newFilter, operator: e.target.value as FilterOperator, value: '' })}
          >
            {FILTER_OPERATORS.map(op => (
              <option key={op.value} value={op.value}>{op.label}</option>
            ))}
          </Select>
          {FILTER_OPERATORS.find(op => op.value === newFilter.operator)?.requiresValue && (
            <Input
              type="text"
              placeholder="Value"
              value={newFilter.value?.toString() || ''}
              onChange={(e) => setNewFilter({ ...newFilter, value: e.target.value })}
              className="flex-1"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  addFilter();
                }
              }}
            />
          )}
          <Button onClick={addFilter} size="sm">
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </div>

        {filters.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">
            No filters applied. Add filters to narrow down your report data.
          </p>
        )}
      </CardContent>
    </Card>
  );
}


