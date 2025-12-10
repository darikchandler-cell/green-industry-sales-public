'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, Search, Trash2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import type { APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface SkuAlias {
  id: number;
  rawSku: string;
  normalizedSku: string;
  title: string | null;
  createdAt: Date;
}

interface AliasesResponse {
  items: SkuAlias[];
  total: number;
}

async function fetchAliases(search?: string, page: number = 0, limit: number = 50): Promise<AliasesResponse> {
  const params = new URLSearchParams();
  params.set('limit', limit.toString());
  params.set('offset', (page * limit).toString());
  if (search) params.set('search', search);

  const response = await fetch(`/api/sku-aliases?${params}`);
  const result: APIResponse<AliasesResponse> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch SKU aliases');
  }
  return result.data;
}

async function createAlias(rawSku: string, normalizedSku: string): Promise<{ id: number }> {
  const response = await fetch('/api/sku-aliases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawSku, normalizedSku }),
  });
  const result: APIResponse<{ id: number }> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to create alias');
  }
  return result.data;
}

async function deleteAlias(id: number): Promise<void> {
  const response = await fetch(`/api/sku-aliases/${id}`, {
    method: 'DELETE',
  });
  const result: APIResponse<void> = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Failed to delete alias');
  }
}

export function SkuAliasesClient() {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newRawSku, setNewRawSku] = useState('');
  const [newNormalizedSku, setNewNormalizedSku] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<{ open: boolean; aliasId: number | null }>({
    open: false,
    aliasId: null,
  });
  const limit = 50;
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['skuAliases', search, page],
    queryFn: () => fetchAliases(search || undefined, page, limit),
  });

  const createMutation = useMutation({
    mutationFn: () => createAlias(newRawSku, newNormalizedSku),
  });

  // Handle create mutation success
  useEffect(() => {
    if (createMutation.isSuccess) {
      queryClient.invalidateQueries({ queryKey: ['skuAliases'] });
      setShowAddForm(false);
      setNewRawSku('');
      setNewNormalizedSku('');
    }
  }, [createMutation.isSuccess, queryClient]);

  const deleteMutation = useMutation({
    mutationFn: deleteAlias,
  });

  // Handle delete mutation success
  useEffect(() => {
    if (deleteMutation.isSuccess) {
      queryClient.invalidateQueries({ queryKey: ['skuAliases'] });
    }
  }, [deleteMutation.isSuccess, queryClient]);

  const handleAdd = () => {
    if (!newRawSku.trim() || !newNormalizedSku.trim()) return;
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center gap-4">
        <div className="min-w-0">
          <h2 className="text-xl md:text-[24px] font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent truncate">
            <span className="md:hidden">SKU Aliases</span>
            <span className="hidden md:inline">SKU Alias Management</span>
          </h2>
        </div>
        <Button onClick={() => setShowAddForm(!showAddForm)} className="flex-shrink-0">
          <Plus className="h-4 w-4 md:mr-2" />
          <span className="hidden md:inline">Add Alias</span>
        </Button>
      </div>

      {showAddForm && (
        <Card>
          <CardHeader>
            <CardTitle>Add New SKU Alias</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-sm font-medium mb-2 block">Raw SKU</label>
                <Input
                  value={newRawSku}
                  onChange={(e) => setNewRawSku(e.target.value)}
                  placeholder="e.g., P2C-400"
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">Normalized SKU</label>
                <Input
                  value={newNormalizedSku}
                  onChange={(e) => setNewNormalizedSku(e.target.value.toUpperCase())}
                  placeholder="e.g., P2C400"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <Button
                onClick={handleAdd}
                disabled={!newRawSku.trim() || !newNormalizedSku.trim() || createMutation.isPending}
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
            {createMutation.isError && (
              <p className="text-red-500 text-sm mt-2">
                {createMutation.error instanceof Error ? createMutation.error.message : 'Failed to create alias'}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CardTitle className="text-lg md:text-2xl">SKU Aliases</CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:flex-none">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search aliases..."
                  className="pl-8 w-full sm:w-64"
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : data && data.items.length > 0 ? (
            <>
              {/* Mobile Cards */}
              <div className="lg:hidden space-y-3">
                {data.items.map((alias) => (
                  <div key={alias.id} className="border rounded-lg shadow-sm bg-card p-4 space-y-3">
                    {/* Header with SKUs */}
                    <div className="flex items-start justify-between gap-2 pb-2 border-b">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground text-xs">Raw:</span>
                          <CopyableText value={alias.rawSku}>
                            <span className="font-mono text-sm font-medium">{alias.rawSku}</span>
                          </CopyableText>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-muted-foreground text-xs">→</span>
                          <Link
                            href={`/dashboard/skus/${encodeURIComponent(alias.normalizedSku)}`}
                            className="font-mono text-sm text-primary hover:underline"
                          >
                            <CopyableText value={alias.normalizedSku}>
                              {alias.normalizedSku}
                            </CopyableText>
                          </Link>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDeleteConfirm({
                            open: true,
                            aliasId: alias.id,
                          });
                        }}
                        disabled={deleteMutation.isPending}
                        className="flex-shrink-0"
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                    {/* Details */}
                    <div className="space-y-1.5 text-sm">
                      {alias.title && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground text-xs">Title</span>
                          <span className="text-xs truncate max-w-[200px]">{alias.title}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground text-xs">Created</span>
                        <span className="text-xs">{new Date(alias.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 text-xs font-normal">Raw SKU</th>
                      <th className="text-left p-2 text-xs font-normal">Normalized SKU</th>
                      <th className="text-left p-2 text-xs font-normal">Product Title</th>
                      <th className="text-left p-2 text-xs font-normal">Created</th>
                      <th className="text-left p-2 text-xs font-normal">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((alias) => (
                      <tr key={alias.id} className="border-b hover:bg-muted/50 transition-colors">
                        <td className="p-2 font-mono text-sm">
                          <CopyableText value={alias.rawSku}>
                            {alias.rawSku}
                          </CopyableText>
                        </td>
                        <td className="p-2">
                          <Link
                            href={`/dashboard/skus/${encodeURIComponent(alias.normalizedSku)}`}
                            className="font-mono text-sm text-primary hover:underline"
                          >
                            <CopyableText value={alias.normalizedSku}>
                              {alias.normalizedSku}
                            </CopyableText>
                          </Link>
                        </td>
                        <td className="p-2 text-sm">
                          <CopyableText value={alias.title || null}>
                            {alias.title || '—'}
                          </CopyableText>
                        </td>
                        <td className="p-2 text-sm text-muted-foreground">
                          {new Date(alias.createdAt).toLocaleDateString()}
                        </td>
                        <td className="p-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setDeleteConfirm({
                                open: true,
                                aliasId: alias.id,
                              });
                            }}
                            disabled={deleteMutation.isPending}
                          >
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-between mt-4 gap-3">
                <div className="text-sm text-muted-foreground order-2 sm:order-1">
                  Showing {data.items.length} of {data.total} aliases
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
          ) : (
            <p className="text-muted-foreground text-center py-8">
              {search ? 'No aliases found matching your search' : 'No SKU aliases found'}
            </p>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={deleteConfirm.open}
        onOpenChange={(open) => setDeleteConfirm({ ...deleteConfirm, open })}
        onConfirm={() => {
          if (deleteConfirm.aliasId) {
            deleteMutation.mutate(deleteConfirm.aliasId, {
              onSuccess: () => {
                setDeleteConfirm({ ...deleteConfirm, open: false });
              },
            });
          }
        }}
        title="Delete SKU Alias"
        description="Are you sure you want to delete this alias? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

