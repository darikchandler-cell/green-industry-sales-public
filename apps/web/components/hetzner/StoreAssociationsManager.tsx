'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Server, Loader2, Check } from 'lucide-react';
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
  credentialName?: string;
  credentialCode?: string;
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

// Fetch ALL associations across all credentials to check for global store usage
async function fetchAllAssociations(): Promise<ServerStoreAssociation[]> {
  const response = await fetch('/api/hetzner/store-associations');
  const result: APIResponse<ServerStoreAssociation[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch all associations');
  }
  return result.data;
}

interface AddAssociationParams {
  credentialId: number;
  serverId: string;
  serverName: string;
  serverIp: string | null;
  storeId: number;
}

async function addAssociation(params: AddAssociationParams): Promise<void> {
  const response = await fetch('/api/hetzner/store-associations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const result: APIResponse<unknown> = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Failed to add association');
  }
}

async function removeAssociation(associationId: number): Promise<void> {
  const response = await fetch(`/api/hetzner/store-associations/${associationId}`, {
    method: 'DELETE',
  });
  const result: APIResponse<unknown> = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Failed to remove association');
  }
}

export function StoreAssociationsManager({
  credentialId,
  credentialName,
  onClose,
}: StoreAssociationsManagerProps) {
  const queryClient = useQueryClient();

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

  // Fetch ALL associations across all credentials to check global store usage
  const { data: allAssociations } = useQuery({
    queryKey: ['hetzner-all-associations'],
    queryFn: fetchAllAssociations,
  });

  const addMutation = useMutation({
    mutationFn: addAssociation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hetzner-servers', credentialId] });
      queryClient.invalidateQueries({ queryKey: ['hetzner-server-associations', credentialId] });
      queryClient.invalidateQueries({ queryKey: ['hetzner-all-associations'] });
      toast.success('Store added');
    },
    onError: (error: Error) => {
      toast.error('Failed to add store', {
        description: error.message,
      });
    },
  });

  const removeMutation = useMutation({
    mutationFn: removeAssociation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hetzner-servers', credentialId] });
      queryClient.invalidateQueries({ queryKey: ['hetzner-server-associations', credentialId] });
      queryClient.invalidateQueries({ queryKey: ['hetzner-all-associations'] });
      toast.success('Store removed');
    },
    onError: (error: Error) => {
      toast.error('Failed to remove store', {
        description: error.message,
      });
    },
  });

  // Filter stores to only WooCommerce and Vendure (self-hosted platforms)
  const HETZNER_ELIGIBLE_PLATFORMS = ['woocommerce', 'vendure'];
  const eligibleStores = stores?.filter(
    (store) => store.isActive && HETZNER_ELIGIBLE_PLATFORMS.includes(store.platform.toLowerCase())
  ) || [];

  // Get associations for a specific server
  const getServerAssociations = (serverId: string): ServerStoreAssociation[] => {
    return associations?.filter(a => a.serverId === serverId) || [];
  };

  // Check if a store is assigned to a specific server
  const isStoreAssigned = (serverId: string, storeId: number): boolean => {
    return getServerAssociations(serverId).some(a => a.storeId === storeId);
  };

  // Check if a store is assigned to ANY other server (across ALL credentials, not just current)
  const isStoreUsedByOtherServer = (currentServerId: string, storeId: number): { used: boolean; serverName: string | null } => {
    // Check all associations across all credentials
    const otherAssoc = allAssociations?.find(a => a.storeId === storeId && a.serverId !== currentServerId);
    if (otherAssoc) {
      const serverLabel = otherAssoc.serverName || `Server ${otherAssoc.serverId}`;
      // Include credential name if it's from a different credential
      const credLabel = otherAssoc.credentialId !== credentialId 
        ? ` (${otherAssoc.credentialName || 'another account'})` 
        : '';
      return { used: true, serverName: `${serverLabel}${credLabel}` };
    }
    return { used: false, serverName: null };
  };

  // Get association ID for a specific server-store pair
  const getAssociationId = (serverId: string, storeId: number): number | null => {
    const assoc = getServerAssociations(serverId).find(a => a.storeId === storeId);
    return assoc?.id ?? null;
  };

  const handleToggleStore = (server: HetznerServerFromAPI, store: Store) => {
    const serverId = String(server.id);
    const isAssigned = isStoreAssigned(serverId, store.id);

    if (isAssigned) {
      // Remove association
      const assocId = getAssociationId(serverId, store.id);
      if (assocId) {
        removeMutation.mutate(assocId);
      }
    } else {
      // Add association
      addMutation.mutate({
        credentialId,
        serverId,
        serverName: server.name,
        serverIp: server.ip,
        storeId: store.id,
      });
    }
  };

  const isLoading = serversLoading || storesLoading;
  const isMutating = addMutation.isPending || removeMutation.isPending;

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
              Assign stores to each Hetzner server for P&L cost allocation.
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
            <div className="space-y-4">
              {/* Summary */}
              <div className="bg-muted/50 rounded-lg p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Total Monthly Cost</span>
                  <span className="font-semibold">
                    €{serversData?.totalMonthlyEUR.toFixed(2)} (~${serversData?.totalMonthlyUSD.toFixed(2)} USD)
                  </span>
                </div>
              </div>

              {/* Server List */}
              {serversData?.servers.map((server) => {
                const serverId = String(server.id);
                const serverAssociations = getServerAssociations(serverId);
                const assignedStoreCount = serverAssociations.length;

                return (
                  <div
                    key={server.id}
                    className="border border-border rounded-lg overflow-hidden"
                  >
                    {/* Server Header */}
                    <div className="bg-muted/30 p-4 flex items-start gap-3">
                      <Server className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-medium">{server.name}</div>
                          <div className="text-sm font-medium text-primary">
                            €{server.monthlyEUR.toFixed(2)}/mo
                          </div>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {server.ip || 'No IPv4'} • {server.type} • {server.specs.cores} vCPU • {server.specs.memory}GB RAM • {server.location.city}
                        </div>
                        {assignedStoreCount > 0 && (
                          <div className="text-xs text-primary mt-1">
                            Cost split: ${(server.monthlyUSD / assignedStoreCount).toFixed(2)}/store ({assignedStoreCount} {assignedStoreCount === 1 ? 'store' : 'stores'})
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Store Selection */}
                    <div className="p-4 space-y-2">
                      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                        Assign to Stores
                      </div>
                      {eligibleStores.length === 0 ? (
                        <div className="text-sm text-muted-foreground">
                          No eligible stores available (WooCommerce/Vendure only)
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {eligibleStores.map((store) => {
                            const isAssigned = isStoreAssigned(serverId, store.id);
                            const usedByOther = isStoreUsedByOtherServer(serverId, store.id);
                            const isDisabled = isMutating || (usedByOther.used && !isAssigned);

                            return (
                              <button
                                key={store.id}
                                onClick={() => !usedByOther.used && handleToggleStore(server, store)}
                                disabled={isDisabled}
                                title={usedByOther.used ? `Already assigned to ${usedByOther.serverName}` : undefined}
                                className={`
                                  flex items-center gap-3 p-3 rounded-lg border text-left transition-all
                                  ${isAssigned
                                    ? 'border-primary bg-primary/10 text-foreground'
                                    : usedByOther.used
                                    ? 'border-border bg-muted/30 text-muted-foreground/50 cursor-not-allowed'
                                    : 'border-border hover:border-muted-foreground/50 text-muted-foreground hover:text-foreground'
                                  }
                                  ${isMutating ? 'opacity-50 cursor-not-allowed' : usedByOther.used ? '' : 'cursor-pointer'}
                                `}
                              >
                                <div className={`
                                  w-5 h-5 rounded border flex items-center justify-center flex-shrink-0
                                  ${isAssigned 
                                    ? 'bg-primary border-primary text-primary-foreground' 
                                    : usedByOther.used
                                    ? 'border-muted-foreground/20 bg-muted/50'
                                    : 'border-muted-foreground/30'
                                  }
                                `}>
                                  {isAssigned && <Check className="h-3 w-3" />}
                                  {isMutating && <Loader2 className="h-3 w-3 animate-spin" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className={`font-medium truncate ${usedByOther.used && !isAssigned ? 'line-through' : ''}`}>
                                    {store.name}
                                  </div>
                                  <div className="text-xs opacity-70">
                                    {usedByOther.used && !isAssigned 
                                      ? `Used by ${usedByOther.serverName}`
                                      : store.platform
                                    }
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
