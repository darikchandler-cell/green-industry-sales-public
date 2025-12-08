'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Plus, Trash2, Store as StoreIcon } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { toast } from 'sonner';
import type { Store } from '@/lib/types';
import type { HetznerStoreAssociation } from '@/lib/types';

interface StoreAssociationsManagerProps {
  credentialId: number;
  credentialName: string;
  onClose: () => void;
}

interface APIResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

async function fetchAssociations(credentialId: number): Promise<HetznerStoreAssociation[]> {
  const response = await fetch(`/api/hetzner/credential-store-associations?credentialId=${credentialId}`);
  const result: APIResponse<HetznerStoreAssociation[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch store associations');
  }
  return result.data;
}

async function fetchStores(): Promise<Store[]> {
  const response = await fetch('/api/stores');
  const result: APIResponse<Store[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch stores');
  }
  return result.data;
}

async function createAssociation(credentialId: number, storeId: number): Promise<void> {
  const response = await fetch('/api/hetzner/credential-store-associations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credentialId, storeId }),
  });
  const result: APIResponse<unknown> = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Failed to create association');
  }
}

async function deleteAssociation(id: number): Promise<void> {
  const response = await fetch(`/api/hetzner/credential-store-associations/${id}`, {
    method: 'DELETE',
  });
  const result: APIResponse<unknown> = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Failed to delete association');
  }
}

export function StoreAssociationsManager({
  credentialId,
  credentialName,
  onClose,
}: StoreAssociationsManagerProps) {
  const queryClient = useQueryClient();
  const [selectedStoreId, setSelectedStoreId] = useState<number | ''>('');

  const { data: associations, isLoading: associationsLoading } = useQuery({
    queryKey: ['hetzner-associations', credentialId],
    queryFn: () => fetchAssociations(credentialId),
  });

  const { data: stores, isLoading: storesLoading } = useQuery({
    queryKey: ['stores'],
    queryFn: fetchStores,
    staleTime: 0, // Always fetch fresh data
    gcTime: 0, // Don't cache (React Query v5 renamed cacheTime to gcTime)
  });

  const createMutation = useMutation({
    mutationFn: (storeId: number) => createAssociation(credentialId, storeId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hetzner-associations', credentialId] });
      queryClient.invalidateQueries({ queryKey: ['stores'] }); // Invalidate stores cache
      toast.success('Store association created');
      setSelectedStoreId('');
    },
    onError: (error: Error) => {
      toast.error('Failed to create association', {
        description: error.message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAssociation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hetzner-associations', credentialId] });
      toast.success('Store association removed');
    },
    onError: (error: Error) => {
      toast.error('Failed to delete association', {
        description: error.message,
      });
    },
  });

  // Get stores that are not already associated, are active, and are WooCommerce or Vendure only
  // Hetzner infrastructure costs only apply to self-hosted platforms
  const HETZNER_ELIGIBLE_PLATFORMS = ['woocommerce', 'vendure'];
  const availableStores = stores?.filter(
    (store) => 
      store.isActive && 
      HETZNER_ELIGIBLE_PLATFORMS.includes(store.platform.toLowerCase()) &&
      !associations?.some((assoc) => assoc.storeId === store.id)
  ) || [];

  const handleAdd = () => {
    if (selectedStoreId && typeof selectedStoreId === 'number') {
      createMutation.mutate(selectedStoreId);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card border border-border rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div>
            <h2 className="text-xl font-semibold">Manage Store Associations</h2>
            <p className="text-sm text-muted-foreground mt-1">
              {credentialName}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Infrastructure costs will be divided equally among linked stores for P&L reports.
              <br />
              <span className="text-muted-foreground/70">Limited to WooCommerce and Vendure stores (self-hosted platforms).</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Add New Association */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Add Store Association</h3>
            <div className="flex gap-2">
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value ? parseInt(e.target.value) : '')}
                className="flex-1 px-3 py-2 border rounded-md bg-background"
                disabled={availableStores.length === 0 || createMutation.isPending}
                aria-label="Select store to associate"
              >
                <option value="">Select a store...</option>
                {availableStores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name} ({store.platform})
                  </option>
                ))}
              </select>
              <button
                onClick={handleAdd}
                disabled={!selectedStoreId || createMutation.isPending || availableStores.length === 0}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
            {availableStores.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {associations && associations.length > 0 
                  ? 'All eligible stores are already associated with this Hetzner account.'
                  : 'No eligible stores available. Hetzner associations are limited to WooCommerce and Vendure stores.'}
              </p>
            )}
          </div>

          {/* Current Associations */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Associated Stores</h3>
            {associationsLoading ? (
              <LoadingSpinner centered={false} size={24} text="Loading..." />
            ) : associations && associations.length > 0 ? (
              <div className="space-y-2">
                {associations.map((assoc) => {
                  const store = stores?.find((s) => s.id === assoc.storeId);
                  const costShare = associations.length > 0 ? Math.round(100 / associations.length) : 100;
                  return (
                    <div
                      key={assoc.id}
                      className="flex items-center justify-between p-3 border border-border rounded-lg"
                    >
                      <div className="flex items-center gap-3">
                        <StoreIcon className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <div className="font-medium">
                            {assoc.storeName || store?.name || `Store ${assoc.storeId}`}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {assoc.storeCode || store?.code || ''} • {assoc.storePlatform || store?.platform || ''} • {costShare}% of costs
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => deleteMutation.mutate(assoc.id)}
                        disabled={deleteMutation.isPending}
                        className="p-2 text-destructive hover:text-destructive/80 transition-colors disabled:opacity-50"
                        title="Remove association"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No stores associated with this Hetzner account.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

