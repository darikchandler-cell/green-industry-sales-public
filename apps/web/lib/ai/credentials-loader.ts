/**
 * AI Credentials Loader
 * Loads AI provider API keys from database if environment variables aren't set
 */

import { queryOne } from '@/lib/db';
import { decryptCredentials } from '@/lib/encryption';
import { auth } from '@/lib/auth';

let cachedCredentials: {
  openaiApiKey?: string;
  groqApiKey?: string;
  huggingfaceApiKey?: string;
  geminiApiKey?: string;
} | null = null;

/**
 * Load AI credentials from database for the current user
 */
export async function loadAICredentialsFromDB(): Promise<{
  openaiApiKey?: string;
  groqApiKey?: string;
  huggingfaceApiKey?: string;
  geminiApiKey?: string;
}> {
  // Return cached credentials if available
  if (cachedCredentials) {
    return cachedCredentials;
  }

  try {
    const session = await auth();
    const userId = session?.user?.id ? parseInt(session.user.id as string) : null;

    if (!userId) {
      return {};
    }

    // Check if user_settings table exists
    try {
      const settings = await queryOne<{
        ai_credentials: string | null;
      }>(
        'SELECT ai_credentials FROM user_settings WHERE user_id = $1',
        [userId]
      );

      if (!settings || !settings.ai_credentials) {
        return {};
      }

      // Decrypt credentials
      const decrypted = await decryptCredentials(settings.ai_credentials);
      
      cachedCredentials = {
        openaiApiKey: decrypted.openaiApiKey as string | undefined,
        groqApiKey: decrypted.groqApiKey as string | undefined,
        huggingfaceApiKey: decrypted.huggingfaceApiKey as string | undefined,
        geminiApiKey: decrypted.geminiApiKey as string | undefined,
      };

      return cachedCredentials;
    } catch (tableError) {
      // Table doesn't exist yet
      return {};
    }
  } catch (error) {
    console.error('Error loading AI credentials from database:', error);
    return {};
  }
}

/**
 * Get API key for a specific provider, checking env vars first, then database
 */
export async function getAPIKey(provider: 'openai' | 'groq' | 'huggingface' | 'gemini'): Promise<string | undefined> {
  // First check environment variables
  const envKey = process.env[`${provider.toUpperCase()}_API_KEY`] || 
                 process.env[provider === 'huggingface' ? 'HUGGINGFACE_API_KEY' : `${provider.toUpperCase()}_API_KEY`];
  
  if (envKey) {
    return envKey;
  }

  // Then check database
  const dbCredentials = await loadAICredentialsFromDB();
  
  switch (provider) {
    case 'openai':
      return dbCredentials.openaiApiKey;
    case 'groq':
      return dbCredentials.groqApiKey;
    case 'huggingface':
      return dbCredentials.huggingfaceApiKey;
    case 'gemini':
      return dbCredentials.geminiApiKey;
    default:
      return undefined;
  }
}

/**
 * Clear cached credentials (call after updating)
 */
export function clearAICredentialsCache(): void {
  cachedCredentials = null;
}

