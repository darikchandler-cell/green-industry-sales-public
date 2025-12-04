/**
 * AI Provider Availability Check API
 * GET /api/ai/providers - Check which AI providers are available and working
 */

import { NextResponse } from 'next/server';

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
  const apiKey = process.env.GROQ_API_KEY;
  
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
  const apiKey = process.env.HUGGINGFACE_API_KEY;
  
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
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    return {
      available: false,
      error: 'OPENAI_API_KEY not set',
    };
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
      return {
        available: false,
        error: 'Invalid API key',
      };
    }

    if (!response.ok) {
      return {
        available: false,
        error: `OpenAI API returned status ${response.status}`,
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
  const apiKey = process.env.GEMINI_API_KEY;
  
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

    const providers: ProviderStatus[] = [
      {
        id: 'ollama',
        name: PROVIDER_NAMES.ollama,
        available: ollama.status === 'fulfilled' ? ollama.value.available : false,
        error: ollama.status === 'fulfilled' ? ollama.value.error : ollama.reason?.message || 'Check failed',
      },
      {
        id: 'groq',
        name: PROVIDER_NAMES.groq,
        available: groq.status === 'fulfilled' ? groq.value.available : false,
        error: groq.status === 'fulfilled' ? groq.value.error : groq.reason?.message || 'Check failed',
      },
      {
        id: 'huggingface',
        name: PROVIDER_NAMES.huggingface,
        available: huggingface.status === 'fulfilled' ? huggingface.value.available : false,
        error: huggingface.status === 'fulfilled' ? huggingface.value.error : huggingface.reason?.message || 'Check failed',
      },
      {
        id: 'openai',
        name: PROVIDER_NAMES.openai,
        available: openai.status === 'fulfilled' ? openai.value.available : false,
        error: openai.status === 'fulfilled' ? openai.value.error : openai.reason?.message || 'Check failed',
      },
      {
        id: 'gemini',
        name: PROVIDER_NAMES.gemini,
        available: gemini.status === 'fulfilled' ? gemini.value.available : false,
        error: gemini.status === 'fulfilled' ? gemini.value.error : gemini.reason?.message || 'Check failed',
      },
    ];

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

