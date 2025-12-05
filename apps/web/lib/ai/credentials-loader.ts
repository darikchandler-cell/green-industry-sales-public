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
        
        // Trim whitespace and remove quotes from API keys
        let trimmedKey = apiKey?.trim();
        
        // Remove surrounding quotes if present (single or double)
        if (trimmedKey && ((trimmedKey.startsWith('"') && trimmedKey.endsWith('"')) || 
            (trimmedKey.startsWith("'") && trimmedKey.endsWith("'")))) {
          trimmedKey = trimmedKey.slice(1, -1).trim();
          console.warn(`${cred.provider_type} key from database had quotes removed`);
        }
        
        // Validate OpenAI key format if it's OpenAI
        if (cred.provider_type === 'openai' && trimmedKey) {
          if (!trimmedKey.startsWith('sk-')) {
            const firstChars = trimmedKey.substring(0, Math.min(20, trimmedKey.length));
            console.warn(`OpenAI key from database does not start with "sk-" (invalid format). First characters: "${firstChars}"`);
          }
          if (trimmedKey.length < 20) {
            console.warn(`OpenAI key from database is too short (${trimmedKey.length} chars). Preview: ${trimmedKey.length > 11 ? `${trimmedKey.substring(0, 7)}...${trimmedKey.substring(trimmedKey.length - 4)}` : '***'}`);
          }
          if (apiKey && apiKey !== trimmedKey) {
            console.warn(`OpenAI key from database had whitespace/quotes removed. Original length: ${apiKey.length}, Cleaned length: ${trimmedKey.length}`);
          }
        }
        
        switch (cred.provider_type) {
          case 'openai':
            result.openaiApiKey = trimmedKey || undefined;
            break;
          case 'groq':
            result.groqApiKey = trimmedKey || undefined;
            break;
          case 'huggingface':
            result.huggingfaceApiKey = trimmedKey || undefined;
            break;
          case 'gemini':
            result.geminiApiKey = trimmedKey || undefined;
            break;
        }
      } catch (decryptError) {
        console.error(`Error decrypting ${cred.provider_type} credential:`, decryptError);
        // Clear cache on decryption error to force reload
        cachedCredentials = null;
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
    // Trim whitespace and remove quotes from env key
    let trimmed = envKey.trim();
    
    // Remove surrounding quotes if present (common issue in .env files)
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || 
        (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
      trimmed = trimmed.slice(1, -1).trim();
      console.warn(`${provider.toUpperCase()}_API_KEY from environment had quotes removed`);
    }
    
    if (trimmed !== envKey) {
      console.warn(`${provider.toUpperCase()}_API_KEY from environment had whitespace/quotes removed`);
    }
    return trimmed || undefined;
  }

  // Then check database (already trimmed in loadAICredentialsFromDB)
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

