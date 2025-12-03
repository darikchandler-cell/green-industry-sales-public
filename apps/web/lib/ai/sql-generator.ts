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

// Detect if we're in production (Vercel, etc.)
// Only consider it production if explicitly on Vercel, not just NODE_ENV=production
// (NODE_ENV=production can be set locally for testing)
const isProduction = process.env.VERCEL === '1';

// Default provider: Ollama for local dev, but cloud provider for production
// In production, Ollama won't work (it's local-only), so we need a cloud provider
function getDefaultProvider(): AIProvider {
  // If explicitly set, use that
  if (process.env.AI_PROVIDER) {
    return process.env.AI_PROVIDER as AIProvider;
  }
  
  // In production, default to Groq (fast, free tier)
  // Check if any cloud provider is configured
  if (isProduction) {
    if (process.env.GROQ_API_KEY) return 'groq';
    if (process.env.GEMINI_API_KEY) return 'gemini';
    if (process.env.OPENAI_API_KEY) return 'openai';
    if (process.env.HUGGINGFACE_API_KEY) return 'huggingface';
    // If none configured, we'll show an error later
    return 'groq'; // Default suggestion
  }
  
  // Local development: default to Ollama
  return 'ollama';
}

// Get provider from environment, with validation
let AI_PROVIDER: AIProvider;
const envProvider = process.env.AI_PROVIDER?.toLowerCase().trim();
if (envProvider && ['ollama', 'huggingface', 'groq', 'openai', 'gemini'].includes(envProvider)) {
  AI_PROVIDER = envProvider as AIProvider;
} else {
  AI_PROVIDER = getDefaultProvider();
}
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
  return `You are a SQL expert. Given the following PostgreSQL database schema, convert the user's question into a PostgreSQL SELECT query.

${DATABASE_SCHEMA}

User Question: ${question}

CRITICAL RULES:
1. For revenue queries, ALWAYS calculate from orders.total_gross, NEVER use customers.total_revenue (it may be stale)
2. For customer revenue, JOIN customers c ON orders.customer_id = c.id, then SUM(orders.total_gross)
3. ALWAYS filter orders by status: WHERE orders.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
4. For SKU queries, use order_items table with normalized_sku, JOIN to orders for status filtering
5. For "best customer" or "top customer", calculate revenue from orders, not customers.total_revenue
6. For "most sold SKU", use order_items.quantity JOIN orders with status filter

MANDATORY SQL STRUCTURE:
- EVERY query MUST start with SELECT
- EVERY query MUST have a FROM clause that defines the primary table
- If you use table aliases (like "c" for customers or "o" for orders), they MUST be defined in the FROM or JOIN clause
- Example: "SELECT c.id, SUM(o.total_gross) FROM customers c JOIN orders o ON c.id = o.customer_id" - notice "c" and "o" are defined in FROM/JOIN
- NEVER reference a table alias that hasn't been defined in FROM or JOIN
- Always use proper JOIN syntax: FROM table1 alias1 JOIN table2 alias2 ON condition

Generate a valid PostgreSQL SELECT query that answers this question.
- Use proper JOINs when needed (customers JOIN orders, order_items JOIN orders)
- Always filter orders by status when using orders table
- Calculate revenue from orders.total_gross, not customers.total_revenue
- Use parameterized queries with $1, $2, etc. for dates (e.g., WHERE placed_at >= $1 AND placed_at <= $2)
- Format dates as TIMESTAMPTZ
- Return only the SQL query, no explanations, no markdown code blocks
- Make sure the query is safe and read-only (SELECT only)
- Always include necessary GROUP BY clauses for aggregate functions
- If the question asks for "top N" or "bottom N", use LIMIT
- If the question implies a date range (e.g., "last month", "this year"), use appropriate date functions and parameterized dates

SQL Query:`;
}

/**
 * Extract and validate SQL from AI response
 * Handles markdown code blocks, explanations, and validates query structure
 */
function extractAndValidateSQL(rawResult: string): string {
  let result = rawResult.trim();
  
  // Remove markdown code blocks if present
  result = result.replace(/```sql\n?/gi, '').replace(/```\n?/g, '').trim();
  
  // Groq/Ollama sometimes adds explanations - extract just the SQL
  if (result.includes('SELECT')) {
    const selectStart = result.toUpperCase().indexOf('SELECT');
    result = result.substring(selectStart);
    
    // Enhanced pattern to capture complete SQL query including FROM, JOIN, WHERE, GROUP BY, ORDER BY, LIMIT
    // Use a comprehensive regex that captures all SQL clauses
    const sqlPattern = /SELECT[\s\S]*?FROM[\s\S]*?(?:JOIN[\s\S]*?)*?(?:WHERE[\s\S]*?)?(?:GROUP\s+BY[\s\S]*?)?(?:ORDER\s+BY[\s\S]*?)?(?:LIMIT\s+\d+)?/i;
    const match = result.match(sqlPattern);
    
    if (match) {
      result = match[0].trim();
      
      // Clean up: remove trailing semicolons and extra whitespace
      result = result.replace(/;+$/, '').trim();
      
      // Validate that FROM clause exists and is complete
      const upperResult = result.toUpperCase();
      if (!upperResult.includes('FROM')) {
        throw new Error('Generated SQL is missing FROM clause');
      }
      
      // Extract table aliases used in the query (pattern: alias.column)
      const aliasPattern = /\b([a-z])\.[a-z_]+/gi;
      const usedAliases = new Set<string>();
      let aliasMatch;
      while ((aliasMatch = aliasPattern.exec(result)) !== null) {
        usedAliases.add(aliasMatch[1].toLowerCase());
      }
      
      // Check that FROM/JOIN clauses define all used aliases
      // Pattern matches: FROM table_name alias, FROM table_name AS alias, JOIN table_name alias, etc.
      // More flexible pattern that handles various formats
      const fromJoinPattern = /(?:FROM|(?:LEFT|RIGHT|INNER|FULL|CROSS)?\s+JOIN)\s+[a-z_]+\s+(?:AS\s+)?([a-z])(?:\s|$|ON)/gi;
      const definedAliases = new Set<string>();
      while ((aliasMatch = fromJoinPattern.exec(result)) !== null) {
        if (aliasMatch[1]) {
          definedAliases.add(aliasMatch[1].toLowerCase());
        }
      }
      
      // Also check for table aliases in JOIN ON clauses: JOIN table alias ON alias.column
      const joinOnPattern = /JOIN\s+[a-z_]+\s+(?:AS\s+)?([a-z])\s+ON/gi;
      while ((aliasMatch = joinOnPattern.exec(result)) !== null) {
        if (aliasMatch[1]) {
          definedAliases.add(aliasMatch[1].toLowerCase());
        }
      }
      
      // Validate all used aliases are defined
      for (const alias of usedAliases) {
        if (!definedAliases.has(alias)) {
          throw new Error(`Table alias "${alias}" is used but not defined in FROM/JOIN clause`);
        }
      }
    } else {
      // Fallback: try simpler pattern that at least captures FROM
      const simpleMatch = result.match(/(SELECT[\s\S]*?FROM[\s\S]*?)(?:;|\n\n|\n[A-Z]{2,}|$)/i);
      if (simpleMatch) {
        result = simpleMatch[1].trim();
      }
      
      // Final validation: ensure FROM clause exists
      if (result && !result.toUpperCase().includes('FROM')) {
        throw new Error('Generated SQL is missing FROM clause');
      }
    }
  } else {
    throw new Error('Generated response does not contain a SELECT statement');
  }
  
  return result;
}

async function generateWithOllama(question: string, model: string): Promise<string> {
  const prompt = buildPrompt(question);
  
  try {
    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: {
          temperature: 0.1,
          num_predict: 300, // Increased for more complete queries
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      throw new Error(`Ollama API error (${response.status}): ${errorText}. Make sure Ollama is running: \`ollama serve\` and the model is installed: \`ollama pull ${model}\``);
    }

    const data = await response.json();
    let result = data.response?.trim() || '';
    
    // Extract and validate SQL similar to Groq
    result = extractAndValidateSQL(result);
    
    return result;
  } catch (error) {
    // Handle network errors (connection refused, fetch failed, etc.)
    if (error instanceof TypeError && (error.message.includes('fetch') || error.message.includes('ECONNREFUSED'))) {
      throw new Error(`Cannot connect to Ollama at ${OLLAMA_URL}. Please ensure Ollama is running: \`ollama serve\` and the model is installed: \`ollama pull ${model}\``);
    }
    // Re-throw other errors (including validation errors from extractAndValidateSQL)
    throw error;
  }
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
        { 
          role: 'system', 
          content: 'You are a SQL expert. Generate ONLY a complete, valid PostgreSQL SELECT query. CRITICAL RULES: 1) For revenue, use SUM(orders.total_gross) with status filter, NEVER customers.total_revenue. 2) For customer revenue, JOIN customers to orders. 3) Always filter orders by status. 4) EVERY query MUST have a FROM clause that defines all table aliases used. 5) If you use table alias "o" for orders, it MUST be defined in FROM/JOIN (e.g., "FROM customers c JOIN orders o ON c.id = o.customer_id"). 6) All table aliases referenced in SELECT, WHERE, GROUP BY, ORDER BY must be defined in FROM/JOIN clauses. Return ONLY the SQL query with no explanations, no markdown code blocks, no comments. The query must be complete and executable.' 
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 300, // Increased for more complete queries
    }),
  });

  if (!response.ok) {
    throw new Error(`Groq API error: ${response.statusText}`);
  }

  const data = await response.json();
  let result = data.choices?.[0]?.message?.content?.trim() || '';
  
  // Extract and validate SQL
  result = extractAndValidateSQL(result);
  
  return result;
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

export async function generateSQL(question: string, requestedProvider?: string): Promise<SQLGenerationResult> {
  // Use requested provider or fall back to default
  const providerToUse = (requestedProvider && ['ollama', 'groq', 'huggingface', 'openai', 'gemini'].includes(requestedProvider))
    ? (requestedProvider as AIProvider)
    : AI_PROVIDER;
  
  const model = process.env.AI_CHAT_MODEL || DEFAULT_MODELS[providerToUse];

  // Check provider configuration
  // Allow Ollama if explicitly requested (user knows what they're doing)
  // Only warn if it's the default in production (but still allow it)
  // Note: In actual Vercel production, Ollama won't work, but we let the error happen naturally

  if (providerToUse === 'huggingface' && !HF_API_KEY) {
    return {
      sql: '',
      explanation: isProduction 
        ? 'AI chat is not configured for production. Please set HUGGINGFACE_API_KEY in Vercel environment variables, or configure another provider (Groq, Gemini, OpenAI).'
        : 'AI chat is not configured. Please set HUGGINGFACE_API_KEY environment variable, or use Ollama (free, local).',
      error: 'AI not configured',
    };
  }

  if (providerToUse === 'groq' && !GROQ_API_KEY) {
    return {
      sql: '',
      explanation: isProduction
        ? 'Groq not configured for production. Please set GROQ_API_KEY in Vercel environment variables. Get a free API key at https://console.groq.com/'
        : 'Groq not configured. Set GROQ_API_KEY or switch to Ollama (free, local).',
      error: 'AI not configured',
    };
  }

  if (providerToUse === 'openai' && !OPENAI_API_KEY) {
    return {
      sql: '',
      explanation: isProduction
        ? 'OpenAI not configured for production. Please set OPENAI_API_KEY in Vercel environment variables. Get an API key at https://platform.openai.com/api-keys'
        : 'OpenAI not configured. Set OPENAI_API_KEY or switch to Ollama (free, local).',
      error: 'AI not configured',
    };
  }

  if (providerToUse === 'gemini' && !GEMINI_API_KEY) {
    return {
      sql: '',
      explanation: isProduction
        ? 'Gemini not configured for production. Please set GEMINI_API_KEY in Vercel environment variables. Get an API key at https://aistudio.google.com/app/apikey'
        : 'Gemini not configured. Set GEMINI_API_KEY or switch to Ollama (free, local).',
      error: 'AI not configured',
    };
  }

  try {
    let rawSQL: string;

    switch (providerToUse) {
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
        throw new Error(`Unknown AI provider: ${providerToUse}`);
    }

    // Clean up the SQL (remove markdown code blocks if present)
    let sql = rawSQL.replace(/```sql\n?/gi, '').replace(/```\n?/g, '').trim();
    
    // Remove any leading/trailing explanation text
    // Look for SQL starting with SELECT
    const selectIndex = sql.toUpperCase().indexOf('SELECT');
    if (selectIndex > 0) {
      sql = sql.substring(selectIndex);
    }
    
    // Extract SQL if it's wrapped in explanations
    // Try multiple patterns to find complete SQL
    let sqlMatch = sql.match(/SELECT[\s\S]*?FROM[\s\S]*?(?:WHERE[\s\S]*?)?(?:GROUP\s+BY[\s\S]*?)?(?:ORDER\s+BY[\s\S]*?)?(?:LIMIT\s+\d+)?;?\s*$/i);
    
    if (!sqlMatch) {
      // Try without requiring all clauses
      sqlMatch = sql.match(/SELECT[\s\S]*?FROM[\s\S]*?;?\s*$/i);
    }
    
    if (!sqlMatch) {
      // Try to find SQL ending at first double newline or end of string
      sqlMatch = sql.match(/SELECT[\s\S]*?(?=\n\n|\n[A-Z]{2,}|$)/i);
    }
    
    if (sqlMatch) {
      sql = sqlMatch[0].trim();
    }
    
    // Ensure SQL ends properly (remove trailing semicolons and whitespace)
    sql = sql.replace(/;+$/, '').trim();
    
    // Validate SQL has required parts
    if (!sql.toUpperCase().includes('SELECT') || !sql.toUpperCase().includes('FROM')) {
      return {
        sql: '',
        explanation: `Generated SQL is incomplete. Raw response: ${rawSQL.substring(0, 200)}...`,
        error: 'Incomplete SQL query - missing SELECT or FROM clause',
      };
    }

    // Validate that all table aliases used are defined in FROM/JOIN clauses
    // Pattern: matches alias.column (e.g., "o.total_gross", "c.id")
    const aliasPattern = /\b([a-z])\.[a-z_]+/gi;
    const usedAliases = new Set<string>();
    let aliasMatch;
    const aliasRegex = new RegExp(aliasPattern.source, aliasPattern.flags);
    while ((aliasMatch = aliasRegex.exec(sql)) !== null) {
      usedAliases.add(aliasMatch[1].toLowerCase());
    }
    
    if (usedAliases.size > 0) {
      // Extract defined aliases from FROM/JOIN clauses
      // Pattern matches: FROM table_name alias, FROM table_name AS alias, JOIN table_name alias, etc.
      // More flexible pattern that handles various formats
      const fromJoinPattern = /(?:FROM|(?:LEFT|RIGHT|INNER|FULL|CROSS)?\s+JOIN)\s+[a-z_]+\s+(?:AS\s+)?([a-z])(?:\s|$|ON)/gi;
      const definedAliases = new Set<string>();
      const fromJoinRegex = new RegExp(fromJoinPattern.source, fromJoinPattern.flags);
      while ((aliasMatch = fromJoinRegex.exec(sql)) !== null) {
        if (aliasMatch[1]) {
          definedAliases.add(aliasMatch[1].toLowerCase());
        }
      }
      
      // Also check for table aliases in JOIN ON clauses: JOIN table alias ON alias.column
      const joinOnPattern = /JOIN\s+[a-z_]+\s+(?:AS\s+)?([a-z])\s+ON/gi;
      const joinOnRegex = new RegExp(joinOnPattern.source, joinOnPattern.flags);
      while ((aliasMatch = joinOnRegex.exec(sql)) !== null) {
        if (aliasMatch[1]) {
          definedAliases.add(aliasMatch[1].toLowerCase());
        }
      }
      
      // Check for undefined aliases
      const undefinedAliases = Array.from(usedAliases).filter(alias => !definedAliases.has(alias));
      if (undefinedAliases.length > 0) {
        return {
          sql: '',
          explanation: `Generated SQL uses table aliases that are not defined in FROM/JOIN clauses: ${undefinedAliases.join(', ')}. Make sure all table aliases are defined in FROM or JOIN clauses. Raw response: ${rawSQL.substring(0, 200)}...`,
          error: `Missing FROM-clause entry for table${undefinedAliases.length > 1 ? 's' : ''}: ${undefinedAliases.join(', ')}`,
        };
      }
    }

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
    console.error(`Error generating SQL with ${providerToUse}:`, error);
    return {
      sql: '',
      explanation: `Failed to generate SQL: ${error instanceof Error ? error.message : 'Unknown error'}`,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

