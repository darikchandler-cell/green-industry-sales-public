'use client';

import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select } from '@/components/ui/select';
import {
  Plus,
  Search,
  Edit2,
  Loader2,
  DollarSign,
  Package,
  ChevronDown,
  ChevronRight,
  Check,
  X,
  Trash2,
} from 'lucide-react';
import type { APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';

interface VendorPrice {
  id: number;
  vendor: string;
  cogsPrice: number;
  effectiveFrom: Date;
  source: string;
}

interface GroupedSku {
  normalizedSku: string;
  title: string | null;
  lowestPrice: number;
  vendorCount: number;
  vendors: VendorPrice[];
}

interface GroupedResponse {
  items: GroupedSku[];
  total: number;
}

// Normalize SKU function (matches backend)
function normalizeSku(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function fetchGroupedPricing(
  search?: string,
  page: number = 0,
  limit: number = 50
): Promise<GroupedResponse> {
  const params = new URLSearchParams();
  params.set('limit', limit.toString());
  params.set('offset', (page * limit).toString());
  if (search) params.set('search', search);

  const response = await fetch(`/api/cogs/grouped?${params}`);
  const result: APIResponse<GroupedResponse> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch COGS pricing');
  }
  return result.data;
}

async function fetchVendors(): Promise<string[]> {
  const response = await fetch('/api/cogs/vendors');
  const result = await response.json();
  if (!result.success || !result.data) {
    throw new Error('Failed to fetch vendors');
  }
  return result.data;
}

async function createPricing(data: {
  sku: string;
  vendor: string;
  cogsPrice: number;
}): Promise<{ id: number; normalizedSku: string }> {
  const response = await fetch('/api/cogs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to create pricing');
  }
  return result.data;
}

async function updatePricing(
  id: number,
  cogsPrice: number
): Promise<{ id: number }> {
  const response = await fetch(`/api/cogs/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cogsPrice }),
  });
  const result = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to update pricing');
  }
  return result.data;
}

async function deleteSku(normalizedSku: string): Promise<{ deletedCount: number }> {
  const response = await fetch(`/api/cogs?sku=${encodeURIComponent(normalizedSku)}`, {
    method: 'DELETE',
  });
  const result = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to delete SKU');
  }
  return result.data;
}

async function deletePricing(id: number): Promise<{ id: number }> {
  const response = await fetch(`/api/cogs/${id}`, {
    method: 'DELETE',
  });
  const result = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to delete pricing');
  }
  return result.data;
}

// SKU Card Component
function SkuCard({
  sku,
  vendors,
  onAddVendor,
  onUpdatePrice,
  onDelete,
  onDeletePricing,
  isUpdating,
  isDeleting,
}: {
  sku: GroupedSku;
  vendors: string[];
  onAddVendor: (normalizedSku: string, vendor: string, price: number) => void;
  onUpdatePrice: (id: number, price: number) => void;
  onDelete: (normalizedSku: string) => void;
  onDeletePricing: (id: number) => void;
  isUpdating: boolean;
  isDeleting: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [newVendor, setNewVendor] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const existingVendors = new Set(sku.vendors.map((v) => v.vendor));
  const availableVendors = vendors.filter((v) => !existingVendors.has(v));

  const handleSaveEdit = (id: number) => {
    const price = parseFloat(editPrice);
    if (!isNaN(price) && price > 0) {
      onUpdatePrice(id, price);
      setEditingId(null);
      setEditPrice('');
    }
  };

  const handleAddVendor = () => {
    const price = parseFloat(newPrice);
    if (newVendor && !isNaN(price) && price > 0) {
      onAddVendor(sku.normalizedSku, newVendor, price);
      setShowAddVendor(false);
      setNewVendor('');
      setNewPrice('');
    }
  };

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = () => {
    onDelete(sku.normalizedSku);
    setShowDeleteConfirm(false);
  };

  return (
    <Card className="overflow-hidden">
      {/* Delete confirmation dialog */}
      {showDeleteConfirm && (
        <div className="px-4 py-3 bg-red-50 dark:bg-red-950/20 border-b border-red-200 dark:border-red-900/50">
          <div className="flex items-center justify-between">
            <div className="text-sm">
              <span className="font-medium text-red-800 dark:text-red-200">
                Delete SKU {sku.normalizedSku}?
              </span>
              <span className="text-red-600 dark:text-red-400 ml-2">
                This will remove {sku.vendorCount} pricing record{sku.vendorCount !== 1 ? 's' : ''}.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="destructive"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <Trash2 className="h-3 w-3 mr-1" />
                )}
                Delete
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowDeleteConfirm(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-muted/50 transition-colors text-left"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          )}
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-semibold text-sm">
              {sku.normalizedSku}
            </span>
            {sku.title && (
              <span className="text-muted-foreground text-sm truncate hidden md:inline">
                — {sku.title}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <Badge variant="outline" className="font-mono hidden md:inline-flex">
            {sku.vendorCount} vendor{sku.vendorCount !== 1 ? 's' : ''}
          </Badge>
          <Badge className="bg-green-500/10 text-green-600 border-green-500/20 font-mono">
            ${Number(sku.lowestPrice).toFixed(2)}
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDeleteClick}
            className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </button>

      {isExpanded && (
        <div className="border-t bg-muted/20">
          <div className="p-4 space-y-2">
            {sku.vendors.map((vp) => (
              <div
                key={vp.id}
                className="flex items-center justify-between py-2 px-3 bg-background rounded-md border"
              >
                <div className="flex items-center gap-3">
                  <Badge variant="secondary">{vp.vendor}</Badge>
                  {editingId === vp.id ? (
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">$</span>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        className="w-24 h-8"
                        autoFocus
                      />
                    </div>
                  ) : (
                    <span className="font-mono font-medium">
                      ${Number(vp.cogsPrice).toFixed(2)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {editingId === vp.id ? (
                    <>
                      <span className="text-xs text-muted-foreground mr-2">
                        {new Date(vp.effectiveFrom).toLocaleDateString()}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleSaveEdit(vp.id)}
                        disabled={isUpdating}
                        className="h-7 w-7 p-0"
                      >
                        {isUpdating ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Check className="h-3 w-3 text-green-600" />
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingId(null);
                          setEditPrice('');
                        }}
                        className="h-7 w-7 p-0"
                      >
                        <X className="h-3 w-3 text-red-500" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingId(vp.id);
                          setEditPrice(vp.cogsPrice.toString());
                        }}
                        className="h-7 w-7 p-0"
                      >
                        <Edit2 className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onDeletePricing(vp.id)}
                        disabled={isDeleting}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}

            {/* Add vendor form */}
            {showAddVendor ? (
              <div className="flex items-center gap-2 py-2 px-3 bg-background rounded-md border border-dashed border-primary/50">
                <Select
                  value={newVendor}
                  onChange={(e) => setNewVendor(e.target.value)}
                  className="w-40"
                >
                  <option value="">Select vendor</option>
                  {availableVendors.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </Select>
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground">$</span>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-24 h-9"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={handleAddVendor}
                  disabled={!newVendor || !newPrice || isUpdating}
                >
                  {isUpdating ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Check className="h-3 w-3" />
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setShowAddVendor(false);
                    setNewVendor('');
                    setNewPrice('');
                  }}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAddVendor(true)}
                className="w-full border border-dashed"
              >
                <Plus className="h-3 w-3 mr-2" />
                Add Vendor Price
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

export function CogsClient() {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSku, setNewSku] = useState('');
  const [newVendor, setNewVendor] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const limit = 50;
  const queryClient = useQueryClient();

  // Compute normalized SKU preview
  const normalizedSkuPreview = useMemo(() => normalizeSku(newSku), [newSku]);

  const { data, isLoading } = useQuery({
    queryKey: ['cogsPricingGrouped', search, page],
    queryFn: () => fetchGroupedPricing(search || undefined, page, limit),
  });

  const { data: vendors = [] } = useQuery({
    queryKey: ['cogsVendors'],
    queryFn: fetchVendors,
  });

  const createMutation = useMutation({
    mutationFn: createPricing,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cogsPricingGrouped'] });
      queryClient.invalidateQueries({ queryKey: ['cogsVendors'] });
      setShowAddForm(false);
      setNewSku('');
      setNewVendor('');
      setNewPrice('');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, cogsPrice }: { id: number; cogsPrice: number }) =>
      updatePricing(id, cogsPrice),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cogsPricingGrouped'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSku,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cogsPricingGrouped'] });
    },
  });

  const deletePricingMutation = useMutation({
    mutationFn: deletePricing,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cogsPricingGrouped'] });
    },
  });

  const handleDeleteSku = (normalizedSku: string) => {
    deleteMutation.mutate(normalizedSku);
  };

  const handleDeletePricing = (id: number) => {
    deletePricingMutation.mutate(id);
  };

  const handleAddNew = () => {
    const price = parseFloat(newPrice);
    if (!newSku.trim() || !newVendor || isNaN(price) || price <= 0) return;
    createMutation.mutate({
      sku: newSku,
      vendor: newVendor,
      cogsPrice: price,
    });
  };

  const handleAddVendorToSku = (
    normalizedSku: string,
    vendor: string,
    price: number
  ) => {
    createMutation.mutate({
      sku: normalizedSku,
      vendor,
      cogsPrice: price,
    });
  };

  const handleUpdatePrice = (id: number, price: number) => {
    updateMutation.mutate({ id, cogsPrice: price });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-[24px] font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            <span className="md:hidden">COGS</span>
            <span className="hidden md:inline">COGS Management</span>
          </h2>
        </div>
        <Button onClick={() => setShowAddForm(!showAddForm)}>
          <Plus className="h-4 w-4 mr-2" />
          Add New SKU
        </Button>
      </div>

      {showAddForm && (
        <Card className="border-primary/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Add New SKU with Pricing
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="md:col-span-1">
                <label className="text-sm font-medium mb-2 block">SKU</label>
                <Input
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  placeholder="e.g., P2C-400"
                />
                {newSku && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Normalized:{' '}
                    <span className="font-mono text-primary">
                      {normalizedSkuPreview || '—'}
                    </span>
                  </p>
                )}
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">Vendor</label>
                <Select
                  value={newVendor}
                  onChange={(e) => setNewVendor(e.target.value)}
                >
                  <option value="">Select vendor</option>
                  {vendors.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">
                  COGS Price ($)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div className="flex items-end gap-2">
                <Button
                  onClick={handleAddNew}
                  disabled={
                    !newSku.trim() ||
                    !newVendor ||
                    !newPrice ||
                    createMutation.isPending
                  }
                  className="flex-1"
                >
                  {createMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4 mr-2" />
                  )}
                  Add
                </Button>
                <Button variant="outline" onClick={() => setShowAddForm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
            {createMutation.isError && (
              <p className="text-red-500 text-sm mt-2">
                {createMutation.error instanceof Error
                  ? createMutation.error.message
                  : 'Failed to create pricing'}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              SKU Pricing
            </CardTitle>
            <div className="relative">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Search SKU or title..."
                className="pl-8 w-full md:w-64"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : data && data.items.length > 0 ? (
            <>
              <div className="space-y-2">
                {data.items.map((sku) => (
                  <SkuCard
                    key={sku.normalizedSku}
                    sku={sku}
                    vendors={vendors}
                    onAddVendor={handleAddVendorToSku}
                    onUpdatePrice={handleUpdatePrice}
                    onDelete={handleDeleteSku}
                    onDeletePricing={handleDeletePricing}
                    isUpdating={
                      createMutation.isPending || updateMutation.isPending
                    }
                    isDeleting={deleteMutation.isPending || deletePricingMutation.isPending}
                  />
                ))}
              </div>
              {updateMutation.isError && (
                <p className="text-red-500 text-sm mt-2">
                  {updateMutation.error instanceof Error
                    ? updateMutation.error.message
                    : 'Failed to update pricing'}
                </p>
              )}
              {deleteMutation.isError && (
                <p className="text-red-500 text-sm mt-2">
                  {deleteMutation.error instanceof Error
                    ? deleteMutation.error.message
                    : 'Failed to delete SKU'}
                </p>
              )}
              {deletePricingMutation.isError && (
                <p className="text-red-500 text-sm mt-2">
                  {deletePricingMutation.error instanceof Error
                    ? deletePricingMutation.error.message
                    : 'Failed to delete pricing'}
                </p>
              )}
              <div className="flex items-center justify-between mt-4">
                <div className="text-sm text-muted-foreground">
                  {data.items.length} of {data.total} SKUs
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
          ) : (
            <div className="text-center py-12">
              <Package className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground">
                {search
                  ? 'No SKUs found matching your search'
                  : 'No COGS pricing configured yet'}
              </p>
              {!search && (
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => setShowAddForm(true)}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Your First SKU
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
