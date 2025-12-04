/**
 * AI Credentials Loader
 * Loads AI provider API keys from database if environment variables aren't set
 */

import { query } from '@/lib/db';
import { decryptCredentials } from '@/lib/encryption';

let cachedCredentials: {
  openaiApiKey?: string;
  groqApiKey?: string;
  huggingfaceApiKey?: string;
  geminiApiKey?: string;
} | null = null;

/**
 * Load AI credentials from database (from credentials table)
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
    // Get active AI provider credentials from credentials table
    const credentials = await query<{
      provider_type: string;
      encrypted_data: string;
    }>(
      `SELECT provider_type, encrypted_data FROM credentials 
       WHERE provider_type IN ('openai', 'groq', 'huggingface', 'gemini') 
       AND is_active = true 
       ORDER BY created_at DESC`,
      []
    );

    if (!credentials || credentials.length === 0) {
      return {};
    }

    // Decrypt and combine all AI provider credentials
    const result: {
      openaiApiKey?: string;
      groqApiKey?: string;
      huggingfaceApiKey?: string;
      geminiApiKey?: string;
    } = {};

    for (const cred of credentials) {
      try {
        const decrypted = await decryptCredentials(cred.encrypted_data);
        const apiKey = decrypted.apiKey as string | undefined;
        
        switch (cred.provider_type) {
          case 'openai':
            result.openaiApiKey = apiKey;
            break;
          case 'groq':
            result.groqApiKey = apiKey;
            break;
          case 'huggingface':
            result.huggingfaceApiKey = apiKey;
            break;
          case 'gemini':
            result.geminiApiKey = apiKey;
            break;
        }
      } catch (decryptError) {
        console.error(`Error decrypting ${cred.provider_type} credential:`, decryptError);
      }
    }

    cachedCredentials = result;
    return cachedCredentials;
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

