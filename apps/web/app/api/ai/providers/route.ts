/**
 * AI Provider Availability Check API
 * GET /api/ai/providers - Check which AI providers are available and working
 */

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { decryptCredentials } from '@/lib/encryption';

type AIProvider = 'ollama' | 'huggingface' | 'groq' | 'openai' | 'gemini';

interface ProviderStatus {
  id: AIProvider;
  name: string;
  available: boolean;
  error?: string;
}

const PROVIDER_NAMES: Record<AIProvider, string> = {
  ollama: 'Ollama',
  groq: 'Groq',
  huggingface: 'Hugging Face',
  openai: 'OpenAI',
  gemini: 'Gemini',
};

async function checkOllama(): Promise<{ available: boolean; error?: string }> {
  const ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
  
  try {
    // Check if Ollama is running by trying to list models
    const response = await fetch(`${ollamaUrl}/api/tags`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      // Add timeout to prevent hanging
      signal: (() => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(), 3000);
        return controller.signal;
      })(),
    });

    if (!response.ok) {
      return {
        available: false,
        error: `Ollama returned status ${response.status}`,
      };
    }

    const data = await response.json();
    // Check if any models are available
    if (!data.models || data.models.length === 0) {
      return {
        available: false,
        error: 'No models installed. Run: ollama pull llama3',
      };
    }

    return { available: true };
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError' || error.message.includes('timeout') || error.message.includes('aborted')) {
        return {
          available: false,
          error: 'Connection timeout. Make sure Ollama is running: ollama serve',
        };
      }
      if (error.message.includes('ECONNREFUSED') || error.message.includes('fetch failed')) {
        return {
          available: false,
          error: 'Cannot connect to Ollama. Start it with: ollama serve',
        };
      }
      return {
        available: false,
        error: error.message,
      };
    }
    return {
      available: false,
      error: 'Unknown error checking Ollama',
    };
  }
}

async function checkGroq(): Promise<{ available: boolean; error?: string }> {
  // First check environment variable
  let apiKey = process.env.GROQ_API_KEY;
  
  // If not in env, check database credentials
  if (!apiKey) {
    try {
      const credential = await query<{
        encrypted_data: string;
      }>(
        `SELECT encrypted_data FROM credentials 
         WHERE provider_type = 'groq' AND is_active = true 
         ORDER BY created_at DESC LIMIT 1`,
        []
      );
      
      if (credential && credential.length > 0) {
        const decrypted = await decryptCredentials(credential[0].encrypted_data);
        apiKey = decrypted.apiKey as string | undefined;
      }
    } catch (error) {
      // Ignore database errors, just check env
    }
  }
  
  if (!apiKey) {
    return {
      available: false,
      error: 'GROQ_API_KEY not set',
    };
  }

  try {
    // Test Groq API with a minimal request
    const response = await fetch('https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: (() => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(), 5000);
        return controller.signal;
      })(),
    });

    if (response.status === 401) {
      return {
        available: false,
        error: 'Invalid API key',
      };
    }

    if (!response.ok) {
      return {
        available: false,
        error: `Groq API returned status ${response.status}`,
      };
    }

    return { available: true };
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError' || error.message.includes('timeout') || error.message.includes('aborted')) {
        return {
          available: false,
          error: 'Connection timeout',
        };
      }
      return {
        available: false,
        error: error.message,
      };
    }
    return {
      available: false,
      error: 'Unknown error checking Groq',
    };
  }
}

async function checkHuggingFace(): Promise<{ available: boolean; error?: string }> {
  // First check environment variable
  let apiKey = process.env.HUGGINGFACE_API_KEY;
  
  // If not in env, check database credentials
  if (!apiKey) {
    try {
      const credential = await query<{
        encrypted_data: string;
      }>(
        `SELECT encrypted_data FROM credentials 
         WHERE provider_type = 'huggingface' AND is_active = true 
         ORDER BY created_at DESC LIMIT 1`,
        []
      );
      
      if (credential && credential.length > 0) {
        const decrypted = await decryptCredentials(credential[0].encrypted_data);
        apiKey = decrypted.apiKey as string | undefined;
      }
    } catch (error) {
      // Ignore database errors, just check env
    }
  }
  
  if (!apiKey) {
    return {
      available: false,
      error: 'HUGGINGFACE_API_KEY not set',
    };
  }

  try {
    // Test Hugging Face API
    const response = await fetch('https://api-inference.huggingface.co/models/meta-llama/Meta-Llama-3-8B-Instruct', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
      signal: (() => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(), 5000);
        return controller.signal;
      })(),
    });

    if (response.status === 401) {
      return {
        available: false,
        error: 'Invalid API key',
      };
    }

    if (!response.ok && response.status !== 404) {
      return {
        available: false,
        error: `Hugging Face API returned status ${response.status}`,
      };
    }

    return { available: true };
  } catch (error) {
    if (error instanceof Error) {
      return {
        available: false,
        error: error.message,
      };
    }
    return {
      available: false,
      error: 'Unknown error checking Hugging Face',
    };
  }
}

async function checkOpenAI(): Promise<{ available: boolean; error?: string }> {
  // First check environment variable
  let apiKey = process.env.OPENAI_API_KEY;
  let keySource = 'environment';
  
  // If not in env, check database credentials
  if (!apiKey) {
    try {
      const credential = await query<{
        encrypted_data: string;
      }>(
        `SELECT encrypted_data FROM credentials 
         WHERE provider_type = 'openai' AND is_active = true 
         ORDER BY created_at DESC LIMIT 1`,
        []
      );
      
      if (credential && credential.length > 0) {
        try {
          const decrypted = await decryptCredentials(credential[0].encrypted_data);
          apiKey = decrypted.apiKey as string | undefined;
          if (apiKey) {
            keySource = 'database';
            console.log('OpenAI API key loaded from database credentials');
          } else {
            console.warn('OpenAI credential found but apiKey field is missing or empty');
            return {
              available: false,
              error: 'OpenAI credential found but API key is missing',
            };
          }
        } catch (decryptError) {
          console.error('Error decrypting OpenAI credential:', decryptError);
          return {
            available: false,
            error: `Failed to decrypt OpenAI credential: ${decryptError instanceof Error ? decryptError.message : 'Unknown error'}`,
          };
        }
      } else {
        console.log('No OpenAI credential found in database');
      }
    } catch (error) {
      console.error('Error checking database for OpenAI credential:', error);
      // Continue to check env only - don't fail if DB check fails
    }
  }
  
  if (!apiKey) {
    return {
      available: false,
      error: 'OPENAI_API_KEY not set in environment or database',
    };
  }
  
  // Trim whitespace and remove quotes from key
  const originalKey = apiKey;
  apiKey = apiKey.trim();
  
  // Remove surrounding quotes if present (common issue in .env files)
  if ((apiKey.startsWith('"') && apiKey.endsWith('"')) || 
      (apiKey.startsWith("'") && apiKey.endsWith("'"))) {
    apiKey = apiKey.slice(1, -1).trim();
    console.warn(`OpenAI key from ${keySource} had quotes removed`);
  }
  
  if (!apiKey) {
    return {
      available: false,
      error: 'OpenAI API key is empty after trimming whitespace and quotes',
    };
  }
  
  // Validate key format
  if (!apiKey.startsWith('sk-')) {
    const firstChars = apiKey.substring(0, Math.min(20, apiKey.length));
    const preview = apiKey.length > 11 ? `${apiKey.substring(0, 7)}...${apiKey.substring(apiKey.length - 4)}` : firstChars;
    return {
      available: false,
      error: `Invalid OpenAI API key format (does not start with "sk-"). First characters: "${firstChars}". Preview: ${preview}`,
    };
  }
  
  if (apiKey.length < 20) {
    const preview = apiKey.length > 11 ? `${apiKey.substring(0, 7)}...${apiKey.substring(apiKey.length - 4)}` : '***';
    return {
      available: false,
      error: `OpenAI API key is too short (${apiKey.length} chars, expected 50+). Preview: ${preview}`,
    };
  }
  
  // Log if whitespace was trimmed
  if (originalKey !== apiKey) {
    const preview = apiKey.length > 11 ? `${apiKey.substring(0, 7)}...${apiKey.substring(apiKey.length - 4)}` : '***';
    console.warn(`OpenAI key from ${keySource} had whitespace trimmed. Preview: ${preview}`);
  } else {
    const preview = apiKey.length > 11 ? `${apiKey.substring(0, 7)}...${apiKey.substring(apiKey.length - 4)}` : '***';
    console.log(`Testing OpenAI API with key from ${keySource}. Preview: ${preview}`);
  }

  try {
    // Test OpenAI API
    const response = await fetch('https://api.openai.com/v1/models', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: (() => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(), 5000);
        return controller.signal;
      })(),
    });

    if (response.status === 401) {
      const preview = apiKey.length > 11 ? `${apiKey.substring(0, 7)}...${apiKey.substring(apiKey.length - 4)}` : '***';
      return {
        available: false,
        error: `Invalid API key (401 Unauthorized). Key source: ${keySource}, Preview: ${preview}, Length: ${apiKey.length}. Please verify the key is correct and has not expired.`,
      };
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error?.message || errorData.message || response.statusText;
      return {
        available: false,
        error: `OpenAI API returned status ${response.status}: ${errorMessage}`,
      };
    }

    return { available: true };
  } catch (error) {
    if (error instanceof Error) {
      return {
        available: false,
        error: error.message,
      };
    }
    return {
      available: false,
      error: 'Unknown error checking OpenAI',
    };
  }
}

async function checkGemini(): Promise<{ available: boolean; error?: string }> {
  // First check environment variable
  let apiKey = process.env.GEMINI_API_KEY;
  
  // If not in env, check database credentials
  if (!apiKey) {
    try {
      const credential = await query<{
        encrypted_data: string;
      }>(
        `SELECT encrypted_data FROM credentials 
         WHERE provider_type = 'gemini' AND is_active = true 
         ORDER BY created_at DESC LIMIT 1`,
        []
      );
      
      if (credential && credential.length > 0) {
        const decrypted = await decryptCredentials(credential[0].encrypted_data);
        apiKey = decrypted.apiKey as string | undefined;
      }
    } catch (error) {
      // Ignore database errors, just check env
    }
  }
  
  if (!apiKey) {
    return {
      available: false,
      error: 'GEMINI_API_KEY not set',
    };
  }

  try {
    // Test Gemini API with a simple request
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: (() => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(), 5000);
        return controller.signal;
      })(),
    });

    if (response.status === 400) {
      const errorData = await response.json().catch(() => ({}));
      if (errorData.error?.message?.includes('API key')) {
        return {
          available: false,
          error: 'Invalid API key',
        };
      }
    }

    if (!response.ok) {
      return {
        available: false,
        error: `Gemini API returned status ${response.status}`,
      };
    }

    return { available: true };
  } catch (error) {
    if (error instanceof Error) {
      return {
        available: false,
        error: error.message,
      };
    }
    return {
      available: false,
      error: 'Unknown error checking Gemini',
    };
  }
}

export async function GET() {
  try {
    // Check all providers in parallel
    const [ollama, groq, huggingface, openai, gemini] = await Promise.allSettled([
      checkOllama(),
      checkGroq(),
      checkHuggingFace(),
      checkOpenAI(),
      checkGemini(),
    ]);

    // Build providers list - include all configured providers (available or not)
    const providers: ProviderStatus[] = [];
    
    // Always include Ollama (it's free/open source) - show even if not running
    const ollamaStatus = ollama.status === 'fulfilled' ? ollama.value : { available: false, error: ollama.reason?.message || 'Check failed' };
    providers.push({
      id: 'ollama',
      name: PROVIDER_NAMES.ollama,
      available: ollamaStatus.available,
      error: ollamaStatus.available ? undefined : ollamaStatus.error,
    });
    
    // Only include cloud providers if they have credentials configured (show even if API test fails)
    const groqStatus = groq.status === 'fulfilled' ? groq.value : { available: false, error: groq.reason?.message || 'Check failed' };
    let hasGroqCredentials = false;
    try {
      const envKey = process.env.GROQ_API_KEY;
      if (envKey) {
        hasGroqCredentials = true;
      } else {
        const dbCred = await query<{ id: number }>(
          `SELECT id FROM credentials 
           WHERE provider_type = 'groq' AND is_active = true 
           LIMIT 1`,
          []
        );
        hasGroqCredentials = dbCred && dbCred.length > 0;
      }
    } catch {}
    
    // Only show Groq if credentials are configured (don't show if no credentials at all)
    if (hasGroqCredentials) {
      providers.push({
        id: 'groq',
        name: PROVIDER_NAMES.groq,
        available: groqStatus.available,
        error: groqStatus.available ? undefined : groqStatus.error,
      });
    }
    
    const huggingfaceStatus = huggingface.status === 'fulfilled' ? huggingface.value : { available: false, error: huggingface.reason?.message || 'Check failed' };
    let hasHuggingFaceCredentials = false;
    try {
      const envKey = process.env.HUGGINGFACE_API_KEY;
      if (envKey) {
        hasHuggingFaceCredentials = true;
      } else {
        const dbCred = await query<{ id: number }>(
          `SELECT id FROM credentials 
           WHERE provider_type = 'huggingface' AND is_active = true 
           LIMIT 1`,
          []
        );
        hasHuggingFaceCredentials = dbCred && dbCred.length > 0;
      }
    } catch {}
    
    if (huggingfaceStatus.available || hasHuggingFaceCredentials) {
      providers.push({
        id: 'huggingface',
        name: PROVIDER_NAMES.huggingface,
        available: huggingfaceStatus.available,
        error: huggingfaceStatus.available ? undefined : huggingfaceStatus.error,
      });
    }
    
    const openaiStatus = openai.status === 'fulfilled' ? openai.value : { available: false, error: openai.reason?.message || 'Check failed' };
    // Check if OpenAI has credentials configured (even if API test failed)
    let hasOpenAICredentials = false;
    try {
      const envKey = process.env.OPENAI_API_KEY;
      if (envKey) {
        hasOpenAICredentials = true;
      } else {
        const dbCred = await query<{ id: number }>(
          `SELECT id FROM credentials 
           WHERE provider_type = 'openai' AND is_active = true 
           LIMIT 1`,
          []
        );
        hasOpenAICredentials = dbCred && dbCred.length > 0;
      }
    } catch {
      // Ignore errors
    }
    
    // Show OpenAI if it's available OR if credentials are configured
    if (openaiStatus.available || hasOpenAICredentials) {
      providers.push({
        id: 'openai',
        name: PROVIDER_NAMES.openai,
        available: openaiStatus.available,
        error: openaiStatus.available ? undefined : openaiStatus.error,
      });
    }
    
    const geminiStatus = gemini.status === 'fulfilled' ? gemini.value : { available: false, error: gemini.reason?.message || 'Check failed' };
    let hasGeminiCredentials = false;
    try {
      const envKey = process.env.GEMINI_API_KEY;
      if (envKey) {
        hasGeminiCredentials = true;
      } else {
        const dbCred = await query<{ id: number }>(
          `SELECT id FROM credentials 
           WHERE provider_type = 'gemini' AND is_active = true 
           LIMIT 1`,
          []
        );
        hasGeminiCredentials = dbCred && dbCred.length > 0;
      }
    } catch {}
    
    if (geminiStatus.available || hasGeminiCredentials) {
      providers.push({
        id: 'gemini',
        name: PROVIDER_NAMES.gemini,
        available: geminiStatus.available,
        error: geminiStatus.available ? undefined : geminiStatus.error,
      });
    }

    return NextResponse.json({
      success: true,
      providers,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to check providers',
      },
      { status: 500 }
    );
  }
}

