'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { User, Mail, Calendar, Shield, Bot, Key, Save, Eye, EyeOff } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

interface AICredentials {
  openaiApiKey: string | null;
  groqApiKey: string | null;
  huggingfaceApiKey: string | null;
  geminiApiKey: string | null;
}

async function fetchAICredentials(): Promise<AICredentials> {
  const response = await fetch('/api/settings/ai-credentials');
  if (!response.ok) {
    throw new Error('Failed to fetch AI credentials');
  }
  const data = await response.json();
  return data.data;
}

async function updateAICredentials(credentials: Partial<AICredentials>): Promise<void> {
  const response = await fetch('/api/settings/ai-credentials', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to update AI credentials');
  }
}

export function SettingsClient() {
  const { data: session, status } = useSession();
  const queryClient = useQueryClient();
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [formData, setFormData] = useState<AICredentials>({
    openaiApiKey: null,
    groqApiKey: null,
    huggingfaceApiKey: null,
    geminiApiKey: null,
  });

  const { data: aiCredentials, isLoading: loadingCredentials } = useQuery({
    queryKey: ['ai-credentials'],
    queryFn: fetchAICredentials,
  });

  const updateMutation = useMutation({
    mutationFn: updateAICredentials,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-credentials'] });
      toast.success('AI credentials updated successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to update credentials');
    },
  });

  useEffect(() => {
    if (aiCredentials) {
      setFormData(aiCredentials);
    }
  }, [aiCredentials]);

  const handleSave = () => {
    updateMutation.mutate(formData);
  };

  const toggleShowKey = (key: string) => {
    setShowKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  if (status === 'loading') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            User Settings
          </h2>
          <p className="text-muted-foreground mt-1">
            Manage your account settings and preferences
          </p>
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!session?.user) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            User Settings
          </h2>
        </div>
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground text-center">Please sign in to view your settings.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
          User Settings
        </h2>
        <p className="text-muted-foreground mt-1">
          Manage your account settings and preferences
        </p>
      </div>

      {/* User Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Profile Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-lg border">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-gradient-to-r from-primary to-secondary flex items-center justify-center text-white font-bold text-lg">
                {session.user.email?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div>
                <div className="font-semibold">Account</div>
                <div className="text-sm text-muted-foreground">
                  {session.user.email || 'No email'}
                </div>
              </div>
            </div>
            <Badge variant="outline">Active</Badge>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex items-center gap-3 p-3 rounded-lg border">
              <Mail className="h-5 w-5 text-muted-foreground" />
              <div>
                <div className="text-sm font-medium">Email Address</div>
                <div className="text-sm text-muted-foreground">
                  {session.user.email || 'Not set'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-lg border">
              <Shield className="h-5 w-5 text-muted-foreground" />
              <div>
                <div className="text-sm font-medium">Account Type</div>
                <div className="text-sm text-muted-foreground">
                  Administrator
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Session Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Session Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Session Status:</span>
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                Active
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Last Updated:</span>
              <span>{format(new Date(), 'MMM dd, yyyy HH:mm')}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* AI Chat Credentials */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5" />
            AI Chat Credentials
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Configure API keys for AI chat providers. Keys are encrypted and stored securely.
          </p>

          {loadingCredentials ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <>
              {/* OpenAI */}
              <div className="space-y-2">
                <label className="block text-sm font-medium flex items-center gap-2">
                  <Key className="h-4 w-4" />
                  OpenAI API Key
                </label>
                <div className="flex gap-2">
                  <Input
                    type={showKeys.openai ? 'text' : 'password'}
                    value={formData.openaiApiKey || ''}
                    onChange={(e) => setFormData({ ...formData, openaiApiKey: e.target.value || null })}
                    placeholder={formData.openaiApiKey && formData.openaiApiKey.startsWith('****') ? formData.openaiApiKey : 'sk-...'}
                    className="flex-1"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => toggleShowKey('openai')}
                  >
                    {showKeys.openai ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Get your API key from <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">platform.openai.com</a>
                </p>
              </div>

              {/* Groq */}
              <div className="space-y-2">
                <label className="block text-sm font-medium flex items-center gap-2">
                  <Key className="h-4 w-4" />
                  Groq API Key
                </label>
                <div className="flex gap-2">
                  <Input
                    type={showKeys.groq ? 'text' : 'password'}
                    value={formData.groqApiKey || ''}
                    onChange={(e) => setFormData({ ...formData, groqApiKey: e.target.value || null })}
                    placeholder={formData.groqApiKey && formData.groqApiKey.startsWith('****') ? formData.groqApiKey : 'gsk_...'}
                    className="flex-1"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => toggleShowKey('groq')}
                  >
                    {showKeys.groq ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Get your API key from <a href="https://console.groq.com/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">console.groq.com</a>
                </p>
              </div>

              {/* Hugging Face */}
              <div className="space-y-2">
                <label className="block text-sm font-medium flex items-center gap-2">
                  <Key className="h-4 w-4" />
                  Hugging Face API Key
                </label>
                <div className="flex gap-2">
                  <Input
                    type={showKeys.huggingface ? 'text' : 'password'}
                    value={formData.huggingfaceApiKey || ''}
                    onChange={(e) => setFormData({ ...formData, huggingfaceApiKey: e.target.value || null })}
                    placeholder={formData.huggingfaceApiKey && formData.huggingfaceApiKey.startsWith('****') ? formData.huggingfaceApiKey : 'hf_...'}
                    className="flex-1"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => toggleShowKey('huggingface')}
                  >
                    {showKeys.huggingface ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Get your API key from <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">huggingface.co</a>
                </p>
              </div>

              {/* Gemini */}
              <div className="space-y-2">
                <label className="block text-sm font-medium flex items-center gap-2">
                  <Key className="h-4 w-4" />
                  Google Gemini API Key
                </label>
                <div className="flex gap-2">
                  <Input
                    type={showKeys.gemini ? 'text' : 'password'}
                    value={formData.geminiApiKey || ''}
                    onChange={(e) => setFormData({ ...formData, geminiApiKey: e.target.value || null })}
                    placeholder={formData.geminiApiKey && formData.geminiApiKey.startsWith('****') ? formData.geminiApiKey : 'AIza...'}
                    className="flex-1"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => toggleShowKey('gemini')}
                  >
                    {showKeys.gemini ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Get your API key from <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">aistudio.google.com</a>
                </p>
              </div>

              <div className="flex justify-end pt-4 border-t">
                <Button
                  onClick={handleSave}
                  disabled={updateMutation.isPending}
                  className="gap-2"
                >
                  <Save className="h-4 w-4" />
                  {updateMutation.isPending ? 'Saving...' : 'Save Credentials'}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

