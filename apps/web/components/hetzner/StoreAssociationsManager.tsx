'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Server, Store as StoreIcon, Loader2 } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { toast } from 'sonner';
import type { Store } from '@/lib/types';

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

interface HetznerServerFromAPI {
  credentialId: number;
  credentialName: string;
  id: number;
  name: string;
  ip: string | null;
  type: string;
  description: string;
  specs: {
    cores: number;
    memory: number;
    disk: number;
  };
  datacenter: string;
  location: {
    name: string;
    city: string;
    country: string;
  };
  status: string;
  created: string;
  monthlyEUR: number;
  monthlyUSD: number;
  storeAssignment: {
    storeId: number | null;
    storeName: string | null;
    allocationPercent: number;
  } | null;
}

interface ServerStoreAssociation {
  id: number;
  uuid: string;
  credentialId: number;
  serverId: string;
  serverName: string | null;
  serverIp: string | null;
  storeId: number | null;
  allocationPercent: number;
  notes: string | null;
  storeName?: string;
}

interface ServersAPIResponse {
  credentials: Array<{ id: number; name: string; code: string }>;
  servers: HetznerServerFromAPI[];
  totalMonthlyEUR: number;
  totalMonthlyUSD: number;
}

async function fetchServers(credentialId: number): Promise<ServersAPIResponse> {
  const response = await fetch(`/api/hetzner/servers?credentialId=${credentialId}`);
  const result: APIResponse<ServersAPIResponse> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch servers');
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

async function fetchAssociations(credentialId: number): Promise<ServerStoreAssociation[]> {
  const response = await fetch(`/api/hetzner/store-associations?credentialId=${credentialId}`);
  const result: APIResponse<ServerStoreAssociation[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch associations');
  }
  return result.data;
}

interface SaveAssociationParams {
  credentialId: number;
  serverId: string;
  serverName: string;
  serverIp: string | null;
  storeId: number | null;
}

async function saveAssociation(params: SaveAssociationParams): Promise<void> {
  const response = await fetch('/api/hetzner/store-associations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const result: APIResponse<unknown> = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Failed to save association');
  }
}

export function StoreAssociationsManager({
  credentialId,
  credentialName,
  onClose,
}: StoreAssociationsManagerProps) {
  const queryClient = useQueryClient();
  const [pendingChanges, setPendingChanges] = useState<Record<string, number | null>>({});

  const { data: serversData, isLoading: serversLoading, error: serversError } = useQuery({
    queryKey: ['hetzner-servers', credentialId],
    queryFn: () => fetchServers(credentialId),
  });

  const { data: stores, isLoading: storesLoading } = useQuery({
    queryKey: ['stores'],
    queryFn: fetchStores,
    staleTime: 0,
    gcTime: 0,
  });

  const { data: associations } = useQuery({
    queryKey: ['hetzner-server-associations', credentialId],
    queryFn: () => fetchAssociations(credentialId),
  });

  const saveMutation = useMutation({
    mutationFn: saveAssociation,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['hetzner-servers', credentialId] });
      queryClient.invalidateQueries({ queryKey: ['hetzner-server-associations', credentialId] });
      toast.success('Server association saved');
      // Clear pending change for this server
      setPendingChanges(prev => {
        const next = { ...prev };
        delete next[variables.serverId];
        return next;
      });
    },
    onError: (error: Error) => {
      toast.error('Failed to save association', {
        description: error.message,
      });
    },
  });

  // Filter stores to only WooCommerce and Vendure (self-hosted platforms)
  const HETZNER_ELIGIBLE_PLATFORMS = ['woocommerce', 'vendure'];
  const eligibleStores = stores?.filter(
    (store) => store.isActive && HETZNER_ELIGIBLE_PLATFORMS.includes(store.platform.toLowerCase())
  ) || [];

  // Create a map of server associations
  const associationMap = new Map<string, ServerStoreAssociation>();
  associations?.forEach(a => {
    associationMap.set(a.serverId, a);
  });

  const handleStoreChange = (server: HetznerServerFromAPI, storeId: number | null) => {
    setPendingChanges(prev => ({
      ...prev,
      [String(server.id)]: storeId,
    }));

    // Auto-save on change
    saveMutation.mutate({
      credentialId,
      serverId: String(server.id),
      serverName: server.name,
      serverIp: server.ip,
      storeId,
    });
  };

  const getSelectedStoreId = (server: HetznerServerFromAPI): number | null => {
    const serverId = String(server.id);
    if (serverId in pendingChanges) {
      return pendingChanges[serverId];
    }
    const assoc = associationMap.get(serverId);
    return assoc?.storeId ?? null;
  };

  const isLoading = serversLoading || storesLoading;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card border border-border rounded-lg shadow-lg max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div>
            <h2 className="text-xl font-semibold">Server Store Assignments</h2>
            <p className="text-sm text-muted-foreground mt-1">
              {credentialName}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Assign each Hetzner server to a store for P&L cost allocation.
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

        <div className="p-6 overflow-y-auto flex-1">
          {isLoading ? (
            <LoadingSpinner centered text="Loading servers..." />
          ) : serversError ? (
            <div className="text-center py-8 text-destructive">
              <p>Failed to load servers</p>
              <p className="text-sm text-muted-foreground mt-1">
                {serversError instanceof Error ? serversError.message : 'Unknown error'}
              </p>
            </div>
          ) : serversData?.servers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Server className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No servers found for this Hetzner account.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Summary */}
              <div className="bg-muted/50 rounded-lg p-4 mb-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Total Monthly Cost</span>
                  <span className="font-semibold">
                    €{serversData?.totalMonthlyEUR.toFixed(2)} (~${serversData?.totalMonthlyUSD.toFixed(2)} USD)
                  </span>
                </div>
              </div>

              {/* Server List */}
              {serversData?.servers.map((server) => {
                const selectedStoreId = getSelectedStoreId(server);
                const isSaving = saveMutation.isPending && saveMutation.variables?.serverId === String(server.id);

                return (
                  <div
                    key={server.id}
                    className="border border-border rounded-lg p-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <Server className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium truncate">{server.name}</div>
                          <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                            <div>{server.ip || 'No IPv4'} • {server.type}</div>
                            <div>{server.specs.cores} vCPU • {server.specs.memory}GB RAM • {server.specs.disk}GB SSD</div>
                            <div>{server.location.city}, {server.location.country}</div>
                          </div>
                          <div className="text-sm font-medium text-primary mt-2">
                            €{server.monthlyEUR.toFixed(2)}/mo (~${server.monthlyUSD.toFixed(2)} USD)
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        {isSaving && (
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        )}
                        <div className="flex items-center gap-2">
                          <StoreIcon className="h-4 w-4 text-muted-foreground" />
                          <select
                            value={selectedStoreId ?? ''}
                            onChange={(e) => {
                              const value = e.target.value;
                              handleStoreChange(server, value ? parseInt(value) : null);
                            }}
                            disabled={isSaving}
                            className="px-3 py-2 border rounded-md bg-background min-w-[200px] disabled:opacity-50"
                            aria-label={`Select store for ${server.name}`}
                          >
                            <option value="">No store assigned</option>
                            {eligibleStores.map((store) => (
                              <option key={store.id} value={store.id}>
                                {store.name} ({store.platform})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {eligibleStores.length === 0 && (
                <div className="text-sm text-muted-foreground bg-muted/30 rounded-lg p-4">
                  <strong>Note:</strong> No eligible stores available. Hetzner server assignments are limited to WooCommerce and Vendure stores.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
