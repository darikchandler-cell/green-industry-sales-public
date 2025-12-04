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
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            SKU Alias Management
          </h2>
          <p className="text-muted-foreground mt-1">
            Manage raw SKU to normalized SKU mappings
          </p>
        </div>
        <Button onClick={() => setShowAddForm(!showAddForm)}>
          <Plus className="h-4 w-4 mr-2" />
          Add Alias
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
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>SKU Aliases</CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search aliases..."
                  className="pl-8 w-64"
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
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2">Raw SKU</th>
                      <th className="text-left p-2">Normalized SKU</th>
                      <th className="text-left p-2">Product Title</th>
                      <th className="text-left p-2">Created</th>
                      <th className="text-right p-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((alias) => (
                      <tr key={alias.id} className="border-b hover:bg-muted/50 transition-colors">
                        <td className="p-2 font-mono text-sm text-foreground">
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
                        <td className="p-2 text-foreground">
                          <CopyableText value={alias.title || null}>
                            {alias.title || '—'}
                          </CopyableText>
                        </td>
                        <td className="p-2 text-sm text-muted-foreground">
                          {new Date(alias.createdAt).toLocaleDateString()}
                        </td>
                        <td className="p-2 text-right">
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
              <div className="flex items-center justify-between mt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {data.items.length} of {data.total} aliases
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

