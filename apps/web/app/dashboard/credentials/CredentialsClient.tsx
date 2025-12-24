'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import {
  Plus,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  Save,
  X,
  Key,
  Globe,
  ShoppingBag,
  Store,
  Package,
  Truck,
  CreditCard,
  RefreshCw,
  Circle,
  AlertCircle,
  TrendingUp,
  Link2,
  Bot,
  ExternalLink,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { Select } from '@/components/ui/select';
import { toast } from 'sonner';
import { StoreAssociationsManager } from '@/components/google-ads/StoreAssociationsManager';
import { StoreAssociationsManager as ShippoStoreAssociationsManager } from '@/components/shippo/StoreAssociationsManager';
import { StoreAssociationsManager as HetznerStoreAssociationsManager } from '@/components/hetzner/StoreAssociationsManager';

interface Credential {
  id: number;
  uuid: string;
  providerType: 'woocommerce' | 'shopify' | 'walmart' | 'amazon' | 'shippo' | 'stripe' | 'google-ads' | 'openai' | 'groq' | 'huggingface' | 'gemini' | 'hetzner';
  name: string;
  code: string;
  isActive: boolean;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  credentials?: Record<string, unknown>;
  decryptionError?: string | null;
}

interface ConnectionStatus {
  connected: boolean;
  error?: string;
  lastChecked?: string;
  testing?: boolean;
}

interface APIResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

async function fetchCredentials(): Promise<Credential[]> {
  const response = await fetch('/api/credentials');
  const result: APIResponse<Credential[]> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch credentials');
  }
  return result.data;
}

async function fetchCredential(id: number): Promise<Credential> {
  const response = await fetch(`/api/credentials/${id}`);
  const result: APIResponse<Credential> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch credential');
  }
  return result.data;
}

async function createCredential(data: {
  providerType: string;
  name: string;
  code: string;
  credentials: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  isActive?: boolean;
}): Promise<Credential> {
  const response = await fetch('/api/credentials', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result: APIResponse<Credential> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to create credential');
  }
  return result.data;
}

async function updateCredential(
  id: number,
  data: {
    name?: string;
    code?: string;
    credentials?: Record<string, unknown>;
    metadata?: Record<string, unknown> | null;
    isActive?: boolean;
  }
): Promise<{ id: number }> {
  const response = await fetch(`/api/credentials/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result: APIResponse<{ id: number }> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to update credential');
  }
  return result.data;
}

async function deleteCredential(id: number): Promise<void> {
  const response = await fetch(`/api/credentials/${id}`, {
    method: 'DELETE',
  });
  const result: APIResponse<unknown> = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Failed to delete credential');
  }
}

async function testConnection(id: number): Promise<ConnectionStatus> {
  const response = await fetch(`/api/credentials/${id}/test`, {
    method: 'POST',
  });
  const result: APIResponse<ConnectionStatus> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to test connection');
  }
  return result.data;
}

async function triggerSync(): Promise<{ success: boolean; message: string; data?: any }> {
  const response = await fetch('/api/sync/trigger', {
    method: 'POST',
  });
  const result: APIResponse<{ totalOrders: number; totalItems: number; totalErrors: number; summaries: any[] }> = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Failed to trigger sync');
  }
  const message = result.data 
    ? `Sync started. Processing ${result.data.totalOrders} orders...`
    : 'Sync triggered';
  return { success: true, message, data: result.data };
}

const providerIcons: Record<string, typeof Globe> = {
  woocommerce: ShoppingBag,
  shopify: Store,
  walmart: Package,
  amazon: Package,
  shippo: Truck,
  stripe: CreditCard,
  'google-ads': TrendingUp,
  openai: Bot,
  groq: Bot,
  huggingface: Bot,
  gemini: Bot,
};

const providerColors: Record<string, string> = {
  woocommerce: 'bg-blue-500',
  shopify: 'bg-green-500',
  walmart: 'bg-blue-600',
  amazon: 'bg-orange-500',
  shippo: 'bg-teal-500',
  stripe: 'bg-emerald-500',
  'google-ads': 'bg-blue-400',
  openai: 'bg-green-600',
  groq: 'bg-purple-500',
  huggingface: 'bg-yellow-500',
  gemini: 'bg-blue-500',
};

// Helper function to get placeholder text based on provider type
function getPlaceholderName(providerType: string): string {
  const placeholders: Record<string, string> = {
    woocommerce: 'My WooCommerce Store',
    shopify: 'My Shopify Store',
    walmart: 'My Walmart Store',
    amazon: 'My Amazon Store',
    shippo: 'Shippo Account',
    stripe: 'Stripe Account',
    'google-ads': 'Google Ads Account',
    openai: 'OpenAI API Key',
    groq: 'Groq API Key',
    huggingface: 'Hugging Face API Key',
    gemini: 'Google Gemini API Key',
    hetzner: 'Hetzner Cloud Account',
  };
  return placeholders[providerType] || 'Store Name';
}

function getPlaceholderCode(providerType: string): string {
  const placeholders: Record<string, string> = {
    woocommerce: 'my-woocommerce-store',
    shopify: 'my-shopify-store',
    walmart: 'my-walmart-store',
    amazon: 'my-amazon-store',
    shippo: 'shippo-account',
    stripe: 'stripe-account',
    'google-ads': 'google-ads-account',
    openai: 'openai',
    groq: 'groq',
    huggingface: 'huggingface',
    gemini: 'gemini',
    hetzner: 'hetzner-cloud',
  };
  return placeholders[providerType] || 'store-code';
}

// Helper function to get required fields for each provider
function getRequiredFields(providerType: string): {
  credentials: string[];
  metadata: string[];
} {
  const requiredFields: Record<string, { credentials: string[]; metadata: string[] }> = {
    woocommerce: {
      credentials: ['consumerKey', 'consumerSecret'],
      metadata: ['baseUrl'],
    },
    shopify: {
      credentials: ['accessToken'],
      metadata: ['shop'],
    },
    walmart: {
      credentials: ['clientId', 'clientSecret'],
      metadata: ['environment'],
    },
    amazon: {
      credentials: ['clientId', 'clientSecret', 'refreshToken', 'awsAccessKeyId', 'awsSecretAccessKey', 'iamRoleArn'],
      metadata: ['region', 'marketplaceIds'],
    },
    shippo: {
      credentials: ['apiKey'],
      metadata: [],
    },
    stripe: {
      credentials: ['apiKey'],
      metadata: [],
    },
    'google-ads': {
      credentials: ['clientId', 'clientSecret', 'refreshToken', 'developerToken'],
      metadata: [],
    },
    openai: {
      credentials: ['apiKey'],
      metadata: [],
    },
    groq: {
      credentials: ['apiKey'],
      metadata: [],
    },
    huggingface: {
      credentials: ['apiKey'],
      metadata: [],
    },
    gemini: {
      credentials: ['apiKey'],
      metadata: [],
    },
    hetzner: {
      credentials: ['apiToken'],
      metadata: [],
    },
  };
  return requiredFields[providerType] || { credentials: [], metadata: [] };
}

// Helper function to validate required fields
function validateRequiredFields(
  providerType: string,
  credentials: Record<string, unknown>,
  metadata: Record<string, unknown>
): { valid: boolean; errors: string[] } {
  const required = getRequiredFields(providerType);
  const errors: string[] = [];

  // Check required credentials
  for (const field of required.credentials) {
    const value = credentials[field];
    if (!value || (typeof value === 'string' && value.trim() === '')) {
      errors.push(`${field} is required`);
    }
  }

  // Check required metadata
  for (const field of required.metadata) {
    const value = metadata[field];
    if (!value || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.length === 0)) {
      errors.push(`${field} is required`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function CredentialsClient() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [connectionStatuses, setConnectionStatuses] = useState<Record<number, ConnectionStatus>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<{ open: boolean; credentialId: number | null; credentialName: string }>({
    open: false,
    credentialId: null,
    credentialName: '',
  });
  const [storeAssociationsOpen, setStoreAssociationsOpen] = useState<number | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const testedCredentialsRef = useRef<Set<number>>(new Set());
  const [formData, setFormData] = useState<{
    providerType: string;
    name: string;
    code: string;
    credentials: Record<string, unknown>;
    metadata: Record<string, unknown>;
    isActive: boolean;
  }>({
    providerType: 'woocommerce',
    name: '',
    code: '',
    credentials: {},
    metadata: {},
    isActive: true,
  });
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  const { data: credentials, isLoading, error: credentialsError } = useQuery({
    queryKey: ['credentials'],
    queryFn: fetchCredentials,
    retry: 2,
  });

  // Debug logging
  useEffect(() => {
    if (credentials) {
      console.log('Credentials loaded:', credentials.length, 'items');
    }
    if (credentialsError) {
      console.error('Credentials fetch error:', credentialsError);
    }
  }, [credentials, credentialsError]);

  // Scroll to form when editing starts
  useEffect(() => {
    if (editingId && formRef.current) {
      // Wait a bit for form to render, then scroll
      const timer = setTimeout(() => {
        if (formRef.current) {
          formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [editingId]);

  // Handle OAuth callback
  useEffect(() => {
    const oauthSuccess = searchParams.get('oauth_success');
    const oauthError = searchParams.get('error');
    const credentialId = searchParams.get('credentialId');

    if (oauthSuccess === '1') {
      // OAuth successful - tokens are stored in cookie
      // User needs to complete the form (name, code, developer token)
      setFormData({
        ...formData,
        providerType: 'google-ads',
      });
      setShowCreateForm(true);
      toast.success('Google OAuth successful!', {
        description: 'Please enter a name, code, and developer token to complete setup. OAuth tokens are stored securely.',
      });
      // Clean URL
      window.history.replaceState({}, '', '/dashboard/credentials');
    } else if (oauthError) {
      toast.error('OAuth failed', {
        description: oauthError === 'oauth_not_configured' 
          ? 'Google OAuth is not configured. Please set GOOGLE_ADS_CLIENT_ID and GOOGLE_ADS_CLIENT_SECRET environment variables.'
          : oauthError === 'token_exchange_failed'
          ? 'Failed to exchange authorization code for tokens. Please try again.'
          : oauthError === 'missing_tokens'
          ? 'OAuth completed but tokens were not received. Please try again.'
          : oauthError,
      });
      // Clean URL
      window.history.replaceState({}, '', '/dashboard/credentials');
    } else if (credentialId && searchParams.get('success') === 'oauth_connected') {
      toast.success('Google OAuth connected successfully!');
      queryClient.invalidateQueries({ queryKey: ['credentials'] });
      // Clean URL
      window.history.replaceState({}, '', '/dashboard/credentials');
    }
  }, [searchParams, queryClient]);

  // Test connections when credentials load (silent background tests, no toasts)
  useEffect(() => {
    if (credentials && credentials.length > 0) {
      const activeCreds = credentials.filter(cred => cred.isActive);
      
      activeCreds.forEach((cred) => {
        // Skip if already tested in this session
        if (testedCredentialsRef.current.has(cred.id)) {
          return;
        }
        
        // Only test if no status exists or if it's been more than 5 minutes since last check
        const existingStatus = connectionStatuses[cred.id];
        const shouldTest = !existingStatus || 
          (existingStatus.lastChecked && 
           Date.now() - new Date(existingStatus.lastChecked).getTime() > 5 * 60 * 1000);
        
        if (shouldTest) {
          // Mark as being tested
          testedCredentialsRef.current.add(cred.id);
          
          // Test connection in background (silent - no toasts)
          testConnection(cred.id)
            .then((status) => {
              setConnectionStatuses((prev) => ({
                ...prev,
                [cred.id]: status,
              }));
            })
            .catch((error) => {
              // Silent failure for automatic tests
              setConnectionStatuses((prev) => ({
                ...prev,
                [cred.id]: { 
                  connected: false, 
                  error: error instanceof Error ? error.message : 'Test failed',
                  lastChecked: new Date().toISOString(),
                },
              }));
            })
            .finally(() => {
              // Remove from tested set after a delay to allow re-testing after 5 minutes
              setTimeout(() => {
                testedCredentialsRef.current.delete(cred.id);
              }, 5 * 60 * 1000);
            });
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credentials?.length]); // Only depend on length to prevent re-triggering on every credential update

  const { data: viewingCredential } = useQuery({
    queryKey: ['credential', viewingId],
    queryFn: () => viewingId ? fetchCredential(viewingId) : null,
    enabled: !!viewingId,
  });

  // Fetch full credential data when editing
  const { data: editingCredential, isLoading: isLoadingEditingCredential } = useQuery({
    queryKey: ['credential', editingId],
    queryFn: () => editingId ? fetchCredential(editingId) : null,
    enabled: !!editingId,
  });

  // Prevent scroll to top when form appears
  useEffect(() => {
    if (editingId || showCreateForm) {
      // Save current scroll position
      const scrollY = window.scrollY;
      
      // Restore scroll position after render
      requestAnimationFrame(() => {
        window.scrollTo({ top: scrollY, behavior: 'instant' });
      });
    }
  }, [editingId, showCreateForm]);

  // Reset form when creating new credential
  useEffect(() => {
    if (showCreateForm && !editingId) {
      setFormData({
        providerType: 'woocommerce',
        name: '',
        code: '',
        credentials: {},
        metadata: {},
        isActive: true,
      });
      setValidationErrors([]);
    }
  }, [showCreateForm, editingId]);

  // Populate form when editing credential data is loaded
  useEffect(() => {
    if (editingCredential && editingId) {
      const scrollY = window.scrollY;
      
      // Ensure metadata has defaults for Amazon if missing
      const metadata = editingCredential.metadata || {};
      if (editingCredential.providerType === 'amazon') {
        if (!metadata.region) {
          metadata.region = 'us-east-1';
        }
        if (!metadata.marketplaceIds || (Array.isArray(metadata.marketplaceIds) && metadata.marketplaceIds.length === 0)) {
          metadata.marketplaceIds = ['ATVPDKIKX0DER'];
        }
      }
      
      setFormData({
        providerType: editingCredential.providerType,
        name: editingCredential.name,
        code: editingCredential.code,
        credentials: editingCredential.credentials || {},
        metadata: metadata,
        isActive: editingCredential.isActive,
      });
      
      // Show warning if decryption failed
      if (editingCredential.decryptionError) {
        console.warn('Decryption error when editing:', editingCredential.decryptionError);
      }
      
      // Restore scroll position after form data is set
      requestAnimationFrame(() => {
        window.scrollTo({ top: scrollY, behavior: 'instant' });
      });
    }
  }, [editingCredential, editingId]);

  const syncMutation = useMutation({
    mutationFn: triggerSync,
  });

  // Handle sync mutation success/error
  useEffect(() => {
    if (syncMutation.isSuccess && syncMutation.data) {
      toast.success('Sync triggered!', {
        description: syncMutation.data.message || 'Orders are being synced. Check back in a few moments.',
        duration: 5000,
      });
      // Invalidate sync status queries
      queryClient.invalidateQueries({ queryKey: ['syncStatus'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    }
    if (syncMutation.isError && syncMutation.error) {
      toast.error('Failed to trigger sync', {
        description: syncMutation.error instanceof Error ? syncMutation.error.message : 'Unknown error',
        duration: 5000,
      });
    }
  }, [syncMutation.isSuccess, syncMutation.isError, syncMutation.data, syncMutation.error, queryClient]);

  const createMutation = useMutation({
    mutationFn: createCredential,
  });

  // Handle create mutation success
  useEffect(() => {
    if (createMutation.isSuccess && createMutation.data) {
      queryClient.invalidateQueries({ queryKey: ['credentials'] });
      setShowCreateForm(false);
      setValidationErrors([]);
      setFormData({
        providerType: 'woocommerce',
        name: '',
        code: '',
        credentials: {},
        metadata: {},
        isActive: true,
      });
      // Auto-trigger sync after creating credentials
      toast.info('Credential saved. Starting sync...', { duration: 3000 });
      syncMutation.mutate();
      // Reset mutation to prevent re-triggering
      createMutation.reset();
    }
  }, [createMutation.isSuccess, createMutation.data, queryClient, syncMutation]);

  // Handle create mutation error
  useEffect(() => {
    if (createMutation.isError && createMutation.error) {
      const errorMessage = createMutation.error instanceof Error 
        ? createMutation.error.message 
        : 'Failed to create credential';
      setValidationErrors([errorMessage]);
      toast.error('Failed to create credential', {
        description: errorMessage,
        duration: 5000,
      });
      // Don't reset mutation here - let user see the error and try again
    }
  }, [createMutation.isError, createMutation.error]);

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => updateCredential(id, data),
  });

  // Handle update mutation success
  useEffect(() => {
    if (updateMutation.isSuccess && updateMutation.variables) {
      queryClient.invalidateQueries({ queryKey: ['credentials'] });
      queryClient.invalidateQueries({ queryKey: ['credential'] });
      setEditingId(null);
      setValidationErrors([]);
      // Auto-trigger sync after updating credentials (only if credentials were actually updated)
      // Check if credentials were provided and not empty
      const hasCredentials = updateMutation.variables.data.credentials && 
        Object.keys(updateMutation.variables.data.credentials).length > 0;
      if (hasCredentials) {
        toast.info('Credential updated. Starting sync...', { duration: 3000 });
        syncMutation.mutate();
      } else {
        toast.success('Credential updated successfully');
      }
      // Reset mutation to prevent re-triggering
      updateMutation.reset();
    }
  }, [updateMutation.isSuccess, updateMutation.variables, queryClient, syncMutation]);

  const deleteMutation = useMutation({
    mutationFn: deleteCredential,
  });

  // Handle delete mutation success
  useEffect(() => {
    if (deleteMutation.isSuccess) {
      queryClient.invalidateQueries({ queryKey: ['credentials'] });
    }
  }, [deleteMutation.isSuccess, queryClient]);

  const groupedCredentials = credentials?.reduce((acc, cred) => {
    if (!acc[cred.providerType]) {
      acc[cred.providerType] = [];
    }
    acc[cred.providerType].push(cred);
    return acc;
  }, {} as Record<string, Credential[]>) || {};


  const handleEdit = (credential: Credential) => {
    // Set editing ID, which will trigger the query to fetch full credential data
    setEditingId(credential.id);
    // Clear create form state when editing
    setShowCreateForm(false);
    
    // Scroll to form after a brief delay to allow form to render
    setTimeout(() => {
      if (formRef.current) {
        formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  const handleSave = async () => {
    // Validate required fields
    const validation = validateRequiredFields(
      formData.providerType,
      formData.credentials,
      formData.metadata
    );

    if (!validation.valid) {
      setValidationErrors(validation.errors);
      toast.error('Please fill in all required fields', {
        description: validation.errors.join(', '),
        duration: 5000,
      });
      return;
    }

    // Clear validation errors
    setValidationErrors([]);

    // Validate name and code
    if (!formData.name.trim()) {
      setValidationErrors(['Name is required']);
      toast.error('Name is required');
      return;
    }

    if (!formData.code.trim()) {
      setValidationErrors(['Code is required']);
      toast.error('Code is required');
      return;
    }

    // If creating a new Google Ads credential, check for OAuth tokens
    if (!editingId && formData.providerType === 'google-ads') {
      try {
        const tokensResponse = await fetch('/api/google-ads/oauth/tokens');
        const tokensResult = await tokensResponse.json();
        
        if (tokensResult.success && tokensResult.data?.hasTokens) {
          // OAuth tokens are stored in cookie - they'll be merged automatically by the API
          toast.info('Using OAuth tokens from Google Sign-In', { duration: 2000 });
        }
      } catch (error) {
        // OAuth data not found or expired - user can still enter manually
        console.log('No OAuth data found, using manual entry');
      }
    }
    
    if (editingId) {
      updateMutation.mutate({
        id: editingId,
        data: formData,
      });
    } else {
      createMutation.mutate(formData);
    }
  };

  const handleCancel = () => {
    // Save scroll position before canceling
    const scrollY = window.scrollY;
    
    setEditingId(null);
    setShowCreateForm(false);
    setValidationErrors([]);
    setFormData({
      providerType: 'woocommerce',
      name: '',
      code: '',
      credentials: {},
      metadata: {},
      isActive: true,
    });
    
    // Restore scroll position
    setTimeout(() => {
      window.scrollTo({ top: scrollY, behavior: 'instant' });
    }, 0);
  };

  // Helper function to render label with required indicator
  const renderLabel = (label: string, fieldName: string, providerType: string, isMetadata = false) => {
    const required = getRequiredFields(providerType);
    const isRequired = isMetadata 
      ? required.metadata.includes(fieldName)
      : required.credentials.includes(fieldName);
    
    return (
      <label className="block text-sm font-medium mb-1">
        {label}
        {isRequired && <span className="text-red-500 ml-1">*</span>}
      </label>
    );
  };

  const renderCredentialFields = (providerType: string) => {
    switch (providerType) {
      case 'woocommerce':
        return (
          <>
            <div>
              {renderLabel('Base URL', 'baseUrl', providerType, true)}
              <input
                type="text"
                value={(formData.metadata?.baseUrl as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    metadata: { ...formData.metadata, baseUrl: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="https://example.com"
              />
            </div>
            <div>
              {renderLabel('Consumer Key', 'consumerKey', providerType)}
              <input
                type="password"
                value={(formData.credentials?.consumerKey as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, consumerKey: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="ck_..."
              />
            </div>
            <div>
              {renderLabel('Consumer Secret', 'consumerSecret', providerType)}
              <input
                type="password"
                value={(formData.credentials?.consumerSecret as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, consumerSecret: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="cs_..."
              />
            </div>
          </>
        );
      case 'shopify':
        return (
          <>
            <div>
              {renderLabel('Shop Domain', 'shop', providerType, true)}
              <input
                type="text"
                value={(formData.metadata?.shop as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    metadata: { ...formData.metadata, shop: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="example.myshopify.com"
              />
            </div>
            <div>
              {renderLabel('Access Token', 'accessToken', providerType)}
              <input
                type="password"
                value={(formData.credentials?.accessToken as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, accessToken: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="shpat_..."
              />
            </div>
          </>
        );
      case 'walmart':
        return (
          <>
            <div>
              {renderLabel('Client ID', 'clientId', providerType)}
              <input
                type="text"
                value={(formData.credentials?.clientId as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, clientId: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
              />
            </div>
            <div>
              {renderLabel('Client Secret', 'clientSecret', providerType)}
              <input
                type="password"
                value={(formData.credentials?.clientSecret as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, clientSecret: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
              />
            </div>
            <div>
              {renderLabel('Environment', 'environment', providerType, true)}
              <Select
                value={(formData.metadata?.environment as string) || 'production'}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    metadata: { ...formData.metadata, environment: e.target.value },
                  })
                }
                className="w-full"
              >
                <option value="sandbox">Sandbox</option>
                <option value="production">Production</option>
              </Select>
            </div>
          </>
        );
      case 'amazon':
        // Get region and marketplaceIds from metadata, with defaults for North America
        const currentRegion = (formData.metadata?.region as string) || 'us-east-1';
        const currentMarketplaceIds = (formData.metadata?.marketplaceIds as string[]) || ['ATVPDKIKX0DER'];
        const marketplaceIdsString = Array.isArray(currentMarketplaceIds) 
          ? currentMarketplaceIds.join(', ') 
          : (typeof currentMarketplaceIds === 'string' ? currentMarketplaceIds : 'ATVPDKIKX0DER');
        
        return (
          <>
            <div>
              {renderLabel('Client ID', 'clientId', providerType)}
              <input
                type="text"
                value={(formData.credentials?.clientId as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, clientId: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
              />
            </div>
            <div>
              {renderLabel('Client Secret', 'clientSecret', providerType)}
              <input
                type="password"
                value={(formData.credentials?.clientSecret as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, clientSecret: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
              />
            </div>
            <div>
              {renderLabel('Refresh Token', 'refreshToken', providerType)}
              <input
                type="password"
                value={(formData.credentials?.refreshToken as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, refreshToken: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
              />
            </div>
            <div className="border-t pt-4 mt-4">
              <h3 className="text-sm font-semibold mb-3 text-muted-foreground">AWS Credentials (Required for SP-API)</h3>
              <div>
                {renderLabel('AWS Access Key ID', 'awsAccessKeyId', providerType)}
                <input
                  type="text"
                  value={(formData.credentials?.awsAccessKeyId as string) || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      credentials: { ...formData.credentials, awsAccessKeyId: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 border rounded-md bg-background"
                  placeholder="AKIA..."
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Required for AWS Signature V4 signing
                </p>
              </div>
              <div className="mt-3">
                {renderLabel('AWS Secret Access Key', 'awsSecretAccessKey', providerType)}
                <input
                  type="password"
                  value={(formData.credentials?.awsSecretAccessKey as string) || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      credentials: { ...formData.credentials, awsSecretAccessKey: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 border rounded-md bg-background"
                  placeholder="Secret key..."
                />
              </div>
              <div className="mt-3">
                {renderLabel('IAM Role ARN', 'iamRoleArn', providerType)}
                <input
                  type="text"
                  value={(formData.credentials?.iamRoleArn as string) || (formData.metadata?.iamRoleArn as string) || ''}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFormData({
                      ...formData,
                      credentials: { ...formData.credentials, iamRoleArn: value },
                      metadata: { ...formData.metadata, iamRoleArn: value },
                    });
                  }}
                  className="w-full px-3 py-2 border rounded-md bg-background"
                  placeholder="arn:aws:iam::123456789012:role/SellingPartnerAPIRole"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  IAM role ARN for SP-API access. Must be authorized in Amazon Seller Central.
                </p>
              </div>
            </div>
            <div>
              {renderLabel('Region', 'region', providerType, true)}
              <Select
                value={currentRegion}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    metadata: { ...formData.metadata, region: e.target.value },
                  })
                }
                className="w-full"
              >
                <option value="us-east-1">US East (N. Virginia) - us-east-1</option>
                <option value="us-west-2">US West (Oregon) - us-west-2</option>
                <option value="eu-west-1">Europe (Ireland) - eu-west-1</option>
                <option value="eu-central-1">Europe (Frankfurt) - eu-central-1</option>
                <option value="ap-southeast-1">Asia Pacific (Singapore) - ap-southeast-1</option>
                <option value="ap-northeast-1">Asia Pacific (Tokyo) - ap-northeast-1</option>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">
                Select the AWS region for your Amazon SP-API endpoint. North America stores typically use us-east-1.
              </p>
            </div>
            <div>
              {renderLabel('Marketplace IDs', 'marketplaceIds', providerType, true)}
              <input
                type="text"
                value={marketplaceIdsString}
                onChange={(e) => {
                  // Parse comma-separated values and trim whitespace
                  const ids = e.target.value
                    .split(',')
                    .map(id => id.trim())
                    .filter(id => id.length > 0);
                  setFormData({
                    ...formData,
                    metadata: { ...formData.metadata, marketplaceIds: ids },
                  });
                }}
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="ATVPDKIKX0DER"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Comma-separated marketplace IDs. US: ATVPDKIKX0DER, Canada: A2EUQ1WTGCTBG2, Mexico: A1AM78C64UM0Y8
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Seller ID (Optional)</label>
              <input
                type="text"
                value={(formData.metadata?.sellerId as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    metadata: { ...formData.metadata, sellerId: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
              />
            </div>
          </>
        );
      case 'shippo':
        return (
          <div>
            {renderLabel('API Key', 'apiKey', providerType)}
            <input
              type="password"
              value={(formData.credentials?.apiKey as string) || ''}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  credentials: { ...formData.credentials, apiKey: e.target.value },
                })
              }
              className="w-full px-3 py-2 border rounded-md bg-background"
              placeholder="shippo_live_..."
            />
          </div>
        );
      case 'stripe':
        return (
          <div>
            {renderLabel('API Key', 'apiKey', providerType)}
            <input
              type="password"
              value={(formData.credentials?.apiKey as string) || ''}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  credentials: { ...formData.credentials, apiKey: e.target.value },
                })
              }
              className="w-full px-3 py-2 border rounded-md bg-background"
              placeholder="sk_live_..."
            />
          </div>
        );
      case 'google-ads':
        return (
          <>
            <div className="mb-4 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-blue-900 dark:text-blue-100 mb-1">
                    Connect with Google (Recommended)
                  </h4>
                  <p className="text-xs text-blue-700 dark:text-blue-300">
                    Use Google Sign-In for easier, more secure authentication. Tokens refresh automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const response = await fetch(
                        `/api/google-ads/oauth/authorize${editingId ? `?credentialId=${editingId}` : ''}`
                      );
                      const result = await response.json();
                      if (result.success && result.authUrl) {
                        window.location.href = result.authUrl;
                      } else {
                        toast.error('Failed to initiate OAuth', {
                          description: result.error || 'Unknown error',
                        });
                      }
                    } catch (error) {
                      toast.error('Failed to connect with Google', {
                        description: error instanceof Error ? error.message : 'Unknown error',
                      });
                    }
                  }}
                  className="px-4 py-2 bg-white dark:bg-gray-800 border border-blue-300 dark:border-blue-700 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors text-sm font-medium text-blue-700 dark:text-blue-300"
                >
                  Connect with Google
                </button>
              </div>
            </div>
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">Or enter manually</span>
              </div>
            </div>
            <div className="mt-4">
              {renderLabel('Client ID', 'clientId', providerType)}
              <input
                type="text"
                value={(formData.credentials?.clientId as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, clientId: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="Google Ads Client ID"
              />
            </div>
            <div>
              {renderLabel('Client Secret', 'clientSecret', providerType)}
              <input
                type="password"
                value={(formData.credentials?.clientSecret as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, clientSecret: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="Google Ads Client Secret"
              />
            </div>
            <div>
              {renderLabel('Refresh Token', 'refreshToken', providerType)}
              <input
                type="password"
                value={(formData.credentials?.refreshToken as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, refreshToken: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="Google Ads Refresh Token"
              />
            </div>
            <div>
              {renderLabel('Developer Token', 'developerToken', providerType)}
              <input
                type="password"
                value={(formData.credentials?.developerToken as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    credentials: { ...formData.credentials, developerToken: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="Google Ads Developer Token"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Customer ID (Optional)</label>
              <input
                type="text"
                value={(formData.metadata?.customerId as string) || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    metadata: { ...formData.metadata, customerId: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder="Google Ads Customer ID (e.g., 123-456-7890)"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Optional: Default customer ID for this account. Can be overridden per store association.
              </p>
            </div>
          </>
        );
      case 'openai':
        return (
          <div>
            {renderLabel('API Key', 'apiKey', providerType)}
            <input
              type="password"
              value={(formData.credentials?.apiKey as string) || ''}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  credentials: { ...formData.credentials, apiKey: e.target.value },
                })
              }
              className="w-full px-3 py-2 border rounded-md bg-background"
              placeholder="sk-..."
            />
            <p className="text-xs text-muted-foreground mt-1">
              Get your API key from <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">platform.openai.com</a>
            </p>
          </div>
        );
      case 'groq':
        return (
          <div>
            {renderLabel('API Key', 'apiKey', providerType)}
            <input
              type="password"
              value={(formData.credentials?.apiKey as string) || ''}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  credentials: { ...formData.credentials, apiKey: e.target.value },
                })
              }
              className="w-full px-3 py-2 border rounded-md bg-background"
              placeholder="gsk_..."
            />
            <p className="text-xs text-muted-foreground mt-1">
              Get your API key from <a href="https://console.groq.com/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">console.groq.com</a>
            </p>
          </div>
        );
      case 'huggingface':
        return (
          <div>
            {renderLabel('API Key', 'apiKey', providerType)}
            <input
              type="password"
              value={(formData.credentials?.apiKey as string) || ''}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  credentials: { ...formData.credentials, apiKey: e.target.value },
                })
              }
              className="w-full px-3 py-2 border rounded-md bg-background"
              placeholder="hf_..."
            />
            <p className="text-xs text-muted-foreground mt-1">
              Get your API key from <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">huggingface.co</a>
            </p>
          </div>
        );
      case 'gemini':
        return (
          <div>
            {renderLabel('API Key', 'apiKey', providerType)}
            <input
              type="password"
              value={(formData.credentials?.apiKey as string) || ''}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  credentials: { ...formData.credentials, apiKey: e.target.value },
                })
              }
              className="w-full px-3 py-2 border rounded-md bg-background"
              placeholder="AIza..."
            />
            <p className="text-xs text-muted-foreground mt-1">
              Get your API key from <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">aistudio.google.com</a>
            </p>
          </div>
        );
      case 'hetzner':
        return (
          <div>
            {renderLabel('API Token', 'apiToken', providerType)}
            <input
              type="password"
              value={(formData.credentials?.apiToken as string) || ''}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  credentials: { ...formData.credentials, apiToken: e.target.value },
                })
              }
              className="w-full px-3 py-2 border rounded-md bg-background"
              placeholder="Enter your Hetzner Cloud API token"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Get your API token from <a href="https://console.hetzner.cloud/projects" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Hetzner Cloud Console</a> → Security → API Tokens
            </p>
          </div>
        );
      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <LoadingSpinner text="Loading credentials..." />
    );
  }

  if (credentialsError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] space-y-4 p-8">
        <div className="text-destructive font-medium text-lg">Failed to load credentials</div>
        <div className="text-sm text-muted-foreground">
          {credentialsError instanceof Error ? credentialsError.message : 'Unknown error'}
        </div>
        <button
          onClick={() => queryClient.invalidateQueries({ queryKey: ['credentials'] })}
          className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[24px] font-bold">Credentials</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="flex items-center justify-center px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/90 transition-colors disabled:opacity-50"
            aria-label={syncMutation.isPending ? 'Syncing...' : 'Sync Now'}
          >
            <RefreshCw className={`h-5 w-5 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => setShowCreateForm(true)}
            className="flex items-center justify-center px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
            aria-label="Add Credential"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Create/Edit Form */}
      {(showCreateForm || editingId) && (
        <div ref={formRef} className="bg-card border border-border rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold">
              {editingId ? 'Edit Credential' : 'Create New Credential'}
            </h2>
            <button
              onClick={handleCancel}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {editingId && isLoadingEditingCredential ? (
            <div className="flex items-center justify-center py-8">
              <div className="flex items-center gap-2 text-muted-foreground">
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Loading credential data...</span>
              </div>
            </div>
          ) : (
          <div className="space-y-4">
            {editingId && editingCredential?.decryptionError && (
              <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
                <p className="text-sm text-yellow-800 dark:text-yellow-200 font-medium mb-2">
                  ⚠️ Decryption Failed
                </p>
                <p className="text-xs text-yellow-700 dark:text-yellow-300 mb-2">
                  {editingCredential.decryptionError}
                </p>
                <p className="text-xs text-yellow-700 dark:text-yellow-300">
                  <strong>Solution:</strong> Re-enter your credentials below. They will be re-encrypted with the current encryption key.
                </p>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium mb-1">Provider Type</label>
              <Select
                value={formData.providerType}
                onChange={(e) => {
                  const newProviderType = e.target.value;
                  setValidationErrors([]);
                  // Set defaults for Amazon when switching to it
                  if (newProviderType === 'amazon' && !editingId) {
                    setFormData({ 
                      ...formData, 
                      providerType: newProviderType, 
                      credentials: {}, 
                      metadata: { 
                        region: 'us-east-1',
                        marketplaceIds: ['ATVPDKIKX0DER'],
                      },
                    });
                  } else {
                    setFormData({ ...formData, providerType: newProviderType, credentials: {}, metadata: {} });
                  }
                }}
                className="w-full"
                disabled={!!editingId}
              >
                <option value="amazon">Amazon</option>
                <option value="gemini">Gemini</option>
                <option value="google-ads">Google Ads</option>
                <option value="groq">Groq</option>
                <option value="hetzner">Hetzner Cloud</option>
                <option value="huggingface">Hugging Face</option>
                <option value="openai">OpenAI</option>
                <option value="shippo">Shippo</option>
                <option value="shopify">Shopify</option>
                <option value="stripe">Stripe</option>
                <option value="walmart">Walmart</option>
                <option value="woocommerce">WooCommerce</option>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Name<span className="text-red-500 ml-1">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => {
                  setFormData({ ...formData, name: e.target.value });
                  setValidationErrors([]);
                }}
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder={getPlaceholderName(formData.providerType)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Code<span className="text-red-500 ml-1">*</span>
              </label>
              <input
                type="text"
                value={formData.code}
                onChange={(e) => {
                  setFormData({ ...formData, code: e.target.value });
                  setValidationErrors([]);
                }}
                className="w-full px-3 py-2 border rounded-md bg-background"
                placeholder={getPlaceholderCode(formData.providerType)}
              />
            </div>
            {validationErrors.length > 0 && (
              <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                <p className="text-sm text-red-800 dark:text-red-200 font-medium mb-2">
                  ⚠️ Missing Required Fields
                </p>
                <ul className="list-disc list-inside text-xs text-red-700 dark:text-red-300 space-y-1">
                  {validationErrors.map((error, index) => (
                    <li key={index}>{error}</li>
                  ))}
                </ul>
              </div>
            )}
            {renderCredentialFields(formData.providerType)}
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="isActive"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="rounded"
              />
              <label htmlFor="isActive" className="text-sm font-medium">
                Active
              </label>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={createMutation.isPending || updateMutation.isPending || !!(editingId && isLoadingEditingCredential)}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {(createMutation.isPending || updateMutation.isPending) ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save
                  </>
                )}
              </button>
              <button
                onClick={handleCancel}
                className="px-4 py-2 border border-border rounded-lg hover:bg-muted transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
          )}
        </div>
      )}

      {/* Credentials List by Provider */}
      {credentials && credentials.length > 0 && Object.keys(groupedCredentials).length === 0 && (
        <div className="bg-card border border-border rounded-lg p-6">
          <div className="text-center text-muted-foreground">
            <p>Credentials found but unable to display. Check console for errors.</p>
            <p className="text-xs mt-2">Count: {credentials.length}</p>
          </div>
        </div>
      )}
      {Object.entries(groupedCredentials).map(([providerType, creds]) => {
        const Icon = providerIcons[providerType] || Globe;
        const colorClass = providerColors[providerType] || 'bg-gray-500';

        return (
          <div key={providerType} className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${colorClass} text-white`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-xl font-semibold capitalize">{providerType.replace('-', ' ')}</h2>
                <span className="text-sm text-muted-foreground">({creds.length})</span>
              </div>
              <button
                onClick={() => {
                  // Pre-select this provider type and open create form
                  const defaultMetadata = providerType === 'amazon' 
                    ? { region: 'us-east-1', marketplaceIds: ['ATVPDKIKX0DER'] }
                    : {};
                  setFormData({
                    providerType,
                    name: '',
                    code: '',
                    credentials: {},
                    metadata: defaultMetadata,
                    isActive: true,
                  });
                  setShowCreateForm(true);
                  // Scroll to form after a brief delay
                  setTimeout(() => {
                    if (formRef.current) {
                      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }, 100);
                }}
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                title={`Add ${providerType.replace('-', ' ')} credential`}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              {creds.map((cred) => {
                const status = connectionStatuses[cred.id];
                const handleTestConnection = async () => {
                  setConnectionStatuses((prev) => ({
                    ...prev,
                    [cred.id]: { ...prev[cred.id], testing: true },
                  }));
                  try {
                    const result = await testConnection(cred.id);
                    setConnectionStatuses((prev) => ({
                      ...prev,
                      [cred.id]: { ...result, testing: false },
                    }));
                    
                    // Show sync status confirmation for Amazon connections
                    if (cred.providerType === 'amazon' && result.connected) {
                      // Check for recent orders to confirm sync is working
                      try {
                        // First, get the store ID by code
                        const storesResponse = await fetch('/api/stores');
                        const storesResult = await storesResponse.json();
                        const store = storesResult.success && storesResult.data
                          ? storesResult.data.find((s: { code: string; platform: string }) => 
                              s.code === cred.code && s.platform === 'amazon')
                          : null;
                        
                        if (store) {
                          // Check for orders from this store
                          const ordersResponse = await fetch(`/api/orders?storeId=${store.id}&limit=5`);
                          const ordersResult = await ordersResponse.json();
                          const orderCount = ordersResult.success && ordersResult.data?.items 
                            ? ordersResult.data.items.length 
                            : 0;
                          
                          if (orderCount > 0) {
                            toast.success('Amazon connection successful!', {
                              description: `Found ${orderCount} recent orders. Data is syncing correctly.`,
                              duration: 5000,
                            });
                          } else {
                            toast.success('Amazon connection successful!', {
                              description: 'Connection verified. Orders will sync automatically on the next sync run (typically nightly).',
                              duration: 5000,
                            });
                          }
                        } else {
                          toast.success('Amazon connection successful!', {
                            description: 'Connection verified. Orders will sync automatically on the next sync run (typically nightly).',
                            duration: 5000,
                          });
                        }
                      } catch (err) {
                        // If we can't check orders, just show connection success
                        toast.success('Amazon connection successful!', {
                          description: 'Connection verified. Orders will sync automatically on the next sync run (typically nightly).',
                          duration: 5000,
                        });
                      }
                    } else if (result.connected) {
                      toast.success('Connection successful!', {
                        description: 'Your credentials are working correctly.',
                        duration: 3000,
                      });
                    }
                  } catch (error) {
                    setConnectionStatuses((prev) => ({
                      ...prev,
                      [cred.id]: {
                        connected: false,
                        error: error instanceof Error ? error.message : 'Test failed',
                        testing: false,
                      },
                    }));
                    toast.error('Connection test failed', {
                      description: error instanceof Error ? error.message : 'Unknown error',
                      duration: 5000,
                    });
                  }
                };

                return (
                  <div
                    key={cred.id}
                    data-credential-id={cred.id}
                    className="flex flex-col md:flex-row md:items-center justify-between p-4 border border-border rounded-lg hover:bg-muted/50 transition-colors gap-4"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {/* Status Dot */}
                        {cred.isActive && (
                          <div className="flex items-center gap-1.5">
                            {status?.testing ? (
                              <div title="Testing connection...">
                                <RefreshCw className="h-3 w-3 text-muted-foreground animate-spin" />
                              </div>
                            ) : status?.connected === true ? (
                              <div title="Connected">
                                <Circle className="h-3 w-3 fill-green-500 text-green-500" />
                              </div>
                            ) : status?.connected === false ? (
                              <div title={`Disconnected: ${status.error || 'Unknown error'}`}>
                                <AlertCircle className="h-3 w-3 text-red-500" />
                              </div>
                            ) : (
                              <div className="h-3 w-3 rounded-full bg-gray-400" title="Not tested" />
                            )}
                          </div>
                        )}
                        <h3 className="font-medium">{cred.name}</h3>
                        {!cred.isActive && (
                          <span className="text-xs px-2 py-1 bg-muted rounded">Inactive</span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">Code: {cred.code}</p>
                      {cred.metadata && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {(() => {
                            let value = ((cred.metadata as any)?.baseUrl || (cred.metadata as any)?.shop || '') as string;
                            if (!value) return null;
                            
                            value = value.trim();
                            
                            const isUrl = value.startsWith('http://') || value.startsWith('https://');
                            const isDomain = !isUrl && value.includes('.') && !value.includes(' ');
                            
                            if (isUrl || isDomain) {
                              const href = isUrl ? value : `https://${value}`;
                              return (
                                <a 
                                  href={href} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="hover:underline hover:text-primary transition-colors inline-flex items-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {value}
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              );
                            }
                            return value;
                          })()}
                        </p>
                      )}
                      {cred.decryptionError && (
                        <p className="text-xs text-red-500 mt-1 font-medium">
                          ⚠️ {cred.decryptionError}
                        </p>
                      )}
                      {status?.connected === false && status.error && (
                        <div className="w-full mt-1">
                          <p className="text-xs text-red-500">Connection Error: {status.error}</p>
                        </div>
                      )}
                      {status?.connected === true && (
                        <p className="text-xs text-green-600 mt-1">Connected</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {(() => {
                        let value = ((cred.metadata as any)?.baseUrl || (cred.metadata as any)?.shop || '') as string;
                        if (!value) return null;
                        
                        value = value.trim();
                        
                        const isUrl = value.startsWith('http://') || value.startsWith('https://');
                        const isDomain = !isUrl && value.includes('.') && !value.includes(' ');
                        
                        if (isUrl || isDomain) {
                          const href = isUrl ? value : `https://${value}`;
                          return (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 text-muted-foreground hover:text-foreground transition-colors"
                              title="Open in browser"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          );
                        }
                        return null;
                      })()}
                      {(cred.providerType === 'google-ads' || cred.providerType === 'shippo' || cred.providerType === 'hetzner') && (
                        <button
                          onClick={() => setStoreAssociationsOpen(cred.id)}
                          className="p-2 text-muted-foreground hover:text-foreground transition-colors"
                          title="Manage store associations"
                        >
                          <Link2 className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={handleTestConnection}
                        disabled={status?.testing || !!cred.decryptionError}
                        className="p-2 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title={status?.testing ? "Testing connection..." : cred.decryptionError ? "Cannot test: Decryption failed" : "Test connection"}
                      >
                        <RefreshCw className={`h-4 w-4 ${status?.testing ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        onClick={() => setViewingId(viewingId === cred.id ? null : cred.id)}
                        disabled={!!cred.decryptionError}
                        className="p-2 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title={cred.decryptionError ? "Cannot view: Decryption failed" : "View credentials"}
                      >
                        {viewingId === cred.id ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        onClick={() => handleEdit(cred)}
                        className="p-2 text-muted-foreground hover:text-foreground transition-colors"
                        title="Edit (you can re-enter credentials if decryption failed)"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => {
                          setDeleteConfirm({
                            open: true,
                            credentialId: cred.id,
                            credentialName: cred.name,
                          });
                        }}
                        className="p-2 text-destructive hover:text-destructive/80 transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* View Credentials Modal */}
            {viewingId && viewingCredential && viewingCredential.id === viewingId && (
              <div className="mt-4 p-4 bg-muted rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-medium">Credentials for {viewingCredential.name}</h4>
                  <button
                    onClick={() => setViewingId(null)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {viewingCredential.decryptionError ? (
                  <div className="space-y-2">
                    <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded">
                      <p className="text-sm text-red-600 dark:text-red-400 font-medium mb-2">
                        ⚠️ Decryption Failed
                      </p>
                      <p className="text-xs text-red-600 dark:text-red-400 mb-3">
                        {viewingCredential.decryptionError}
                      </p>
                      <p className="text-xs text-red-600 dark:text-red-400">
                        <strong>Solution:</strong> Click the Edit button to re-enter your credentials. 
                        Make sure CREDENTIALS_ENCRYPTION_KEY is set correctly in your production environment.
                      </p>
                    </div>
                  </div>
                ) : viewingCredential.credentials && Object.keys(viewingCredential.credentials).length > 0 ? (
                  <div className="space-y-2">
                    {Object.entries(viewingCredential.credentials).map(([key, value]) => (
                      <div key={key} className="flex items-center gap-2">
                        <span className="text-sm font-medium w-32">{key}:</span>
                        <code className="flex-1 text-xs bg-background px-2 py-1 rounded">
                          {String(value).replace(/./g, '•')}
                        </code>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground">No credentials available. Click Edit to add them.</div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {!isLoading && credentials && credentials.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <Key className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No credentials configured yet.</p>
          <p className="text-sm mt-2">Click "Add Credential" to get started.</p>
        </div>
      )}

      {!isLoading && credentials && credentials.length > 0 && Object.keys(groupedCredentials).length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <p>Credentials found but unable to group by provider type.</p>
        </div>
      )}

      {storeAssociationsOpen && credentials && (() => {
        const cred = credentials.find(c => c.id === storeAssociationsOpen);
        if (!cred) return null;
        
        if (cred.providerType === 'google-ads') {
          return (
            <StoreAssociationsManager
              credentialId={cred.id}
              credentialName={cred.name}
              onClose={() => setStoreAssociationsOpen(null)}
            />
          );
        }
        
        if (cred.providerType === 'shippo') {
          return (
            <ShippoStoreAssociationsManager
              credentialId={cred.id}
              credentialName={cred.name}
              onClose={() => setStoreAssociationsOpen(null)}
            />
          );
        }
        
        if (cred.providerType === 'hetzner') {
          return (
            <HetznerStoreAssociationsManager
              credentialId={cred.id}
              credentialName={cred.name}
              onClose={() => setStoreAssociationsOpen(null)}
            />
          );
        }
        
        return null;
      })()}

      <ConfirmDialog
        open={deleteConfirm.open}
        onOpenChange={(open) => setDeleteConfirm({ ...deleteConfirm, open })}
        onConfirm={() => {
          if (deleteConfirm.credentialId) {
            deleteMutation.mutate(deleteConfirm.credentialId, {
              onSuccess: () => {
                setDeleteConfirm({ ...deleteConfirm, open: false });
              },
            });
          }
        }}
        title="Delete Credential"
        description={`Are you sure you want to delete "${deleteConfirm.credentialName}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

