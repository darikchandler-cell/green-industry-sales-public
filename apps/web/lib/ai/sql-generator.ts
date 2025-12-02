/**
 * SQL Generator - Supports multiple AI providers
 * Converts natural language questions to SQL queries
 * 
 * Supported providers (all have free tiers):
 * - ollama: Local, completely free (recommended for development)
 * - huggingface: 1,000 requests/month free
 * - groq: ~14,400 requests/day free
 * - openai: $5 free credit
 * - gemini: 15 req/min, 1,500 req/day free
 */

import { HfInference } from '@huggingface/inference';
import { DATABASE_SCHEMA, validateSQLQuery } from './schema-context';

type AIProvider = 'ollama' | 'huggingface' | 'groq' | 'openai' | 'gemini';

const AI_PROVIDER = (process.env.AI_PROVIDER || 'ollama') as AIProvider;
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Model defaults per provider
const DEFAULT_MODELS: Record<AIProvider, string> = {
  ollama: 'llama3',
  huggingface: 'meta-llama/Meta-Llama-3-8B-Instruct',
  groq: 'llama-3.1-8b-instant',
  openai: 'gpt-3.5-turbo',
  gemini: 'gemini-pro',
};

let hf: HfInference | null = null;

if (HF_API_KEY && AI_PROVIDER === 'huggingface') {
  hf = new HfInference(HF_API_KEY);
}

export interface SQLGenerationResult {
  sql: string;
  explanation: string;
  error?: string;
}

function buildPrompt(question: string): string {
  return `You are a SQL expert. Given the following database schema, convert the user's question into a PostgreSQL SELECT query.

${DATABASE_SCHEMA}

User Question: ${question}

Generate a valid PostgreSQL SELECT query that answers this question. 
- Use proper JOINs when needed
- Use proper GROUP BY when aggregating
- Use ORDER BY and LIMIT when asking for "top" or "best"
- Return only the SQL query, no explanations or markdown
- End the query properly (no semicolon needed)
- Make sure the query is safe and read-only (SELECT only)

SQL Query:`;
}

async function generateWithOllama(question: string, model: string): Promise<string> {
  const prompt = buildPrompt(question);
  
  const response = await fetch(`${OLLAMA_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
      options: {
        temperature: 0.1,
        num_predict: 200,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Ollama API error: ${response.statusText}. Make sure Ollama is running: brew install ollama && ollama serve && ollama pull ${model}`);
  }

  const data = await response.json();
  return data.response?.trim() || '';
}

async function generateWithHuggingFace(question: string, model: string): Promise<string> {
  if (!hf) {
    throw new Error('Hugging Face not configured. Set HUGGINGFACE_API_KEY.');
  }

  const prompt = buildPrompt(question);
  const response = await hf.textGeneration({
    model,
    inputs: prompt,
    parameters: {
      max_new_tokens: 200,
      temperature: 0.1,
      return_full_text: false,
    },
  });

  return response.generated_text.trim();
}

async function generateWithGroq(question: string, model: string): Promise<string> {
  if (!GROQ_API_KEY) {
    throw new Error('Groq not configured. Set GROQ_API_KEY.');
  }

  const prompt = buildPrompt(question);
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are a SQL expert. Generate only valid PostgreSQL SELECT queries.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 200,
    }),
  });

  if (!response.ok) {
    throw new Error(`Groq API error: ${response.statusText}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function generateWithOpenAI(question: string, model: string): Promise<string> {
  if (!OPENAI_API_KEY) {
    throw new Error('OpenAI not configured. Set OPENAI_API_KEY.');
  }

  const prompt = buildPrompt(question);
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are a SQL expert. Generate only valid PostgreSQL SELECT queries.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 200,
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI API error: ${response.statusText}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function generateWithGemini(question: string, model: string): Promise<string> {
  if (!GEMINI_API_KEY) {
    throw new Error('Gemini not configured. Set GEMINI_API_KEY.');
  }

  const prompt = buildPrompt(question);
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        parts: [{ text: prompt }],
      }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 200,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini API error: ${response.statusText}`);
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
}

export async function generateSQL(question: string): Promise<SQLGenerationResult> {
  const model = process.env.AI_CHAT_MODEL || DEFAULT_MODELS[AI_PROVIDER];

  // Check provider configuration
  if (AI_PROVIDER === 'huggingface' && !HF_API_KEY) {
    return {
      sql: '',
      explanation: 'AI chat is not configured. Please set HUGGINGFACE_API_KEY environment variable, or use Ollama (free, local).',
      error: 'AI not configured',
    };
  }

  if (AI_PROVIDER === 'groq' && !GROQ_API_KEY) {
    return {
      sql: '',
      explanation: 'Groq not configured. Set GROQ_API_KEY or switch to Ollama (free, local).',
      error: 'AI not configured',
    };
  }

  if (AI_PROVIDER === 'openai' && !OPENAI_API_KEY) {
    return {
      sql: '',
      explanation: 'OpenAI not configured. Set OPENAI_API_KEY or switch to Ollama (free, local).',
      error: 'AI not configured',
    };
  }

  if (AI_PROVIDER === 'gemini' && !GEMINI_API_KEY) {
    return {
      sql: '',
      explanation: 'Gemini not configured. Set GEMINI_API_KEY or switch to Ollama (free, local).',
      error: 'AI not configured',
    };
  }

  try {
    let rawSQL: string;

    switch (AI_PROVIDER) {
      case 'ollama':
        rawSQL = await generateWithOllama(question, model);
        break;
      case 'huggingface':
        rawSQL = await generateWithHuggingFace(question, model);
        break;
      case 'groq':
        rawSQL = await generateWithGroq(question, model);
        break;
      case 'openai':
        rawSQL = await generateWithOpenAI(question, model);
        break;
      case 'gemini':
        rawSQL = await generateWithGemini(question, model);
        break;
      default:
        throw new Error(`Unknown AI provider: ${AI_PROVIDER}`);
    }

    // Clean up the SQL (remove markdown code blocks if present)
    let sql = rawSQL.replace(/```sql\n?/gi, '').replace(/```\n?/g, '').trim();
    
    // Extract SQL if it's wrapped in explanations
    // Try to find complete SELECT statement (including FROM, WHERE, GROUP BY, ORDER BY, LIMIT)
    const sqlMatch = sql.match(/SELECT[\s\S]*?(?:FROM[\s\S]*?)(?:\s+(?:WHERE|GROUP\s+BY|ORDER\s+BY|LIMIT|HAVING)[\s\S]*?)?(?:LIMIT\s+\d+)?;?$/i);
    if (sqlMatch) {
      sql = sqlMatch[0].trim().replace(/;+$/, '');
    } else {
      // Fallback: try to get everything up to double newline or end
      const fallbackMatch = sql.match(/SELECT[\s\S]*?(?=\n\n|$)/i);
      if (fallbackMatch) {
        sql = fallbackMatch[0].trim();
      }
    }
    
    // Ensure SQL ends properly (remove trailing semicolons for validation)
    sql = sql.replace(/;+$/, '').trim();

    // Validate the generated SQL
    const validation = validateSQLQuery(sql);
    if (!validation.valid) {
      return {
        sql: '',
        explanation: `Generated SQL is invalid: ${validation.error}`,
        error: validation.error,
      };
    }

    return {
      sql,
      explanation: `Generated SQL query to answer: "${question}"`,
    };
  } catch (error) {
    console.error(`Error generating SQL with ${AI_PROVIDER}:`, error);
    return {
      sql: '',
      explanation: `Failed to generate SQL: ${error instanceof Error ? error.message : 'Unknown error'}`,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

