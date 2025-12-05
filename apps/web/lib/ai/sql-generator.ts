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

/**
 * Validate and trim an OpenAI API key
 * Returns the trimmed key and validation info
 */
function validateAndTrimOpenAIKey(key: string | undefined, source: string): {
  key: string | null;
  isValid: boolean;
  error?: string;
  preview: string;
} {
  if (!key) {
    return {
      key: null,
      isValid: false,
      error: 'Key is missing or empty',
      preview: 'N/A',
    };
  }

  // Trim whitespace and remove quotes (common issue in .env files)
  let trimmed = key.trim();
  
  // Remove surrounding quotes if present (single or double)
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || 
      (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    trimmed = trimmed.slice(1, -1).trim();
    console.warn(`OpenAI key from ${source} had quotes removed`);
  }

  if (!trimmed) {
    return {
      key: null,
      isValid: false,
      error: 'Key is empty after trimming whitespace and quotes',
      preview: 'N/A',
    };
  }

  // Show first few characters for debugging if format is wrong
  const firstChars = trimmed.substring(0, Math.min(20, trimmed.length));
  
  // Validate format (OpenAI keys start with 'sk-' and are typically 50+ chars)
  if (!trimmed.startsWith('sk-')) {
    return {
      key: trimmed,
      isValid: false,
      error: `Key does not start with "sk-" (invalid format). First characters: "${firstChars}"`,
      preview: trimmed.length > 11 ? `${trimmed.substring(0, 7)}...${trimmed.substring(trimmed.length - 4)}` : firstChars,
    };
  }

  if (trimmed.length < 20) {
    return {
      key: trimmed,
      isValid: false,
      error: `Key is too short (${trimmed.length} chars, expected 50+)`,
      preview: trimmed.length > 11 ? `${trimmed.substring(0, 7)}...${trimmed.substring(trimmed.length - 4)}` : '***',
    };
  }

  // Check if original had whitespace or quotes
  const hadWhitespace = key !== key.trim();
  const hadQuotes = (key.trim().startsWith('"') && key.trim().endsWith('"')) || 
                    (key.trim().startsWith("'") && key.trim().endsWith("'"));

  return {
    key: trimmed,
    isValid: true,
    error: hadWhitespace || hadQuotes 
      ? `Key had ${hadWhitespace ? 'whitespace' : ''}${hadWhitespace && hadQuotes ? ' and ' : ''}${hadQuotes ? 'quotes' : ''} (cleaned)`
      : undefined,
    preview: trimmed.length > 11 ? `${trimmed.substring(0, 7)}...${trimmed.substring(trimmed.length - 4)}` : '***',
  };
}

// Model defaults per provider
const DEFAULT_MODELS: Record<AIProvider, string> = {
  ollama: 'llama3',
  huggingface: 'meta-llama/Meta-Llama-3-8B-Instruct',
  groq: 'llama-3.1-8b-instant',
  openai: 'gpt-4o-mini', // Updated to newer, cheaper model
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
1. For simple queries (like "how many orders"), use: SELECT COUNT(*) FROM orders (NO aliases needed - NEVER use "FROM orders o")
2. For revenue queries, ALWAYS calculate from orders.total_gross, NEVER use customers.total_revenue (it may be stale)
3. For customer revenue, JOIN customers c ON orders.customer_id = c.id, then SUM(orders.total_gross)
4. ALWAYS filter orders by status: WHERE orders.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
5. For SKU queries, use order_items table with normalized_sku, JOIN to orders for status filtering
6. For "best customer" or "top customer", calculate revenue from orders, not customers.total_revenue
7. For "most sold SKU", use order_items.quantity JOIN orders with status filter
8. For "best store" or "top performing store", JOIN stores to orders: FROM stores s JOIN orders o ON s.id = o.store_id

MANDATORY JOIN SYNTAX (CRITICAL - PostgreSQL requires explicit JOINs):
- ALWAYS use explicit JOIN syntax: FROM table1 alias1 JOIN table2 alias2 ON alias1.column = alias2.column
- NEVER use old-style comma joins: FROM table1, table2 WHERE ... (THIS WILL CAUSE ERRORS!)
- Store to orders: FROM stores s JOIN orders o ON s.id = o.store_id
- Customer to orders: FROM customers c JOIN orders o ON c.id = o.customer_id
- Order items to orders: FROM order_items oi JOIN orders o ON oi.order_id = o.id

MANDATORY SQL STRUCTURE:
- EVERY query MUST start with SELECT
- EVERY query MUST have a FROM clause that defines the primary table
- For SIMPLE queries (single table, no joins), NEVER use table aliases. Example: "SELECT COUNT(*) FROM orders" (NOT "SELECT COUNT(*) FROM orders o")
- If you use an alias like "o" in SELECT (e.g., "o.total_gross"), you MUST define it in FROM: "FROM orders o"
- For COMPLEX queries (with JOINs), if you use table aliases (like "c" for customers or "o" for orders), they MUST be defined in the FROM or JOIN clause
- Example simple (CORRECT): "SELECT COUNT(*) FROM orders"
- Example simple (WRONG): "SELECT COUNT(*) FROM orders o" - don't use alias if not needed
- Example complex (CORRECT): "SELECT c.id, SUM(o.total_gross) FROM customers c JOIN orders o ON c.id = o.customer_id" - notice "c" and "o" are defined in FROM/JOIN
- NEVER reference a table alias that hasn't been defined in FROM or JOIN
- If you write "FROM orders o", you MUST use "o" in SELECT/WHERE, OR remove the alias entirely

EXAMPLE QUERIES:
- Best store: SELECT s.name, s.platform, SUM(o.total_gross) AS total_revenue FROM stores s JOIN orders o ON s.id = o.store_id WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered') GROUP BY s.id, s.name, s.platform ORDER BY total_revenue DESC LIMIT 1
- Best customer: SELECT c.email, c.first_name, c.last_name, SUM(o.total_gross) AS total_revenue FROM customers c JOIN orders o ON c.id = o.customer_id WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered') GROUP BY c.id, c.email, c.first_name, c.last_name ORDER BY total_revenue DESC LIMIT 1

Generate a valid PostgreSQL SELECT query that answers this question.
- For simple questions, use direct table names without aliases
- Use proper explicit JOINs when needed (NEVER comma-separated tables)
- Always filter orders by status when using orders table
- Calculate revenue from orders.total_gross, not customers.total_revenue
- Return only the SQL query, no explanations, no markdown code blocks
- Make sure the query is safe and read-only (SELECT only)
- Always include necessary GROUP BY clauses for aggregate functions
- If the question asks for "top N" or "bottom N" or "best", use LIMIT

SQL Query:`;
}

/**
 * Extract SQL from AI response
 * Handles markdown code blocks and explanations
 * Note: Alias validation is done separately in generateSQL()
 */
function extractAndValidateSQL(rawResult: string): string {
  let result = rawResult.trim();
  
  // Remove markdown code blocks if present
  result = result.replace(/```sql\n?/gi, '').replace(/```\n?/g, '').trim();
  
  // Groq/Ollama sometimes adds explanations - extract just the SQL
  if (result.includes('SELECT')) {
    const selectStart = result.toUpperCase().indexOf('SELECT');
    result = result.substring(selectStart);
    
    // Find the end of the SQL query more reliably
    // Look for common SQL terminators or end of string
    let sqlEnd = result.length;
    
    // Try to find where SQL ends (semicolon, double newline, or start of explanation)
    const semicolonIndex = result.indexOf(';');
    const doubleNewlineIndex = result.indexOf('\n\n');
    const explanationPattern = /\n[A-Z][A-Z\s]{3,}/; // Pattern for explanation text starting
    const explanationMatch = result.match(explanationPattern);
    const explanationIndex = explanationMatch ? explanationMatch.index! : -1;
    
    // Find the earliest valid end point
    const endPoints = [semicolonIndex, doubleNewlineIndex, explanationIndex].filter(idx => idx > 0);
    if (endPoints.length > 0) {
      sqlEnd = Math.min(...endPoints);
    }
    
    result = result.substring(0, sqlEnd).trim();
    
    // Clean up: remove trailing semicolons and extra whitespace
    result = result.replace(/;+$/, '').trim();
    
    // Validate that FROM clause exists and has a table name
    // Use normalized version for pattern matching (handles multi-line SQL)
    const normalizedForParsing = result.replace(/\s+/g, ' ');
    const upperResult = normalizedForParsing.toUpperCase();
    if (!upperResult.includes('FROM')) {
      throw new Error('Generated SQL is missing FROM clause');
    }
    
    // Check if FROM clause has a table name (not just "FROM" with nothing after)
    // Use more flexible pattern that handles whitespace
    const fromMatch = normalizedForParsing.match(/FROM\s+([a-z_][a-z0-9_]*)/i);
    if (!fromMatch || !fromMatch[1]) {
      throw new Error('Generated SQL FROM clause is incomplete - missing table name');
    }
    
    // Validate that the query appears complete
    // Check for balanced parentheses in WHERE clauses
    const openParens = (result.match(/\(/g) || []).length;
    const closeParens = (result.match(/\)/g) || []).length;
    if (openParens !== closeParens) {
      // Try to fix incomplete WHERE clauses by finding the last complete statement
      // Look for patterns like "WHERE ... IN ('value1', 'value2')" and ensure it's closed
      const whereMatch = normalizedForParsing.match(/WHERE\s+[^)]*IN\s*\([^)]*$/i);
      if (whereMatch) {
        // Query appears to be truncated in a WHERE clause
        // Try to find a complete query by looking backwards from potential end points
        throw new Error(`Generated SQL has unbalanced parentheses (${openParens} open, ${closeParens} close) - query may be truncated`);
      }
      throw new Error(`Generated SQL has unbalanced parentheses (${openParens} open, ${closeParens} close)`);
    }
    
    // Ensure query ends with a valid SQL keyword or is complete
    // Check if query ends properly - should end with LIMIT, or after a complete clause
    const endsWithLimit = /\bLIMIT\s+\d+\s*$/i.test(result);
    const endsWithOrderBy = /\bORDER\s+BY\s+[^\s]+\s*(?:DESC|ASC)?\s*$/i.test(result);
    const endsWithGroupBy = /\bGROUP\s+BY\s+[^\s]+\s*$/i.test(result);
    
    // If query doesn't end with a valid clause, try to find the last complete clause
    if (!endsWithLimit && !endsWithOrderBy && !endsWithGroupBy) {
      // Try to match a complete SQL statement with all clauses
      // Use greedy matching to get the longest complete query
      const completeQueryPattern = /(SELECT\s+[^F]+FROM\s+[^W]+(?:WHERE\s+[^G]+)?(?:GROUP\s+BY\s+[^O]+)?(?:ORDER\s+BY\s+[^L]+)?(?:LIMIT\s+\d+)?)/i;
      const completeMatch = result.match(completeQueryPattern);
      if (completeMatch && completeMatch[1]) {
        // Use the matched portion if it's different (more complete)
        const matched = completeMatch[1].trim();
        // Only use it if it's longer or ends with LIMIT
        if (matched.length > result.length * 0.9 || /\bLIMIT\s+\d+\s*$/i.test(matched)) {
          result = matched;
        }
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
    // First check if Ollama is running by trying to list models
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    const healthCheck = await fetch(`${OLLAMA_URL}/api/tags`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
    }).catch(() => null);
    clearTimeout(timeoutId);

    if (!healthCheck || !healthCheck.ok) {
      throw new Error(`Cannot connect to Ollama at ${OLLAMA_URL}. Please ensure Ollama is running: \`ollama serve\``);
    }

    const modelsData = await healthCheck.json().catch(() => ({ models: [] }));
    if (!modelsData.models || modelsData.models.length === 0) {
      throw new Error(`No models installed in Ollama. Please install a model: \`ollama pull ${model}\``);
    }

    // Check if the requested model is available
    const modelExists = modelsData.models.some((m: any) => m.name === model || m.name.startsWith(model));
    if (!modelExists) {
      throw new Error(`Model "${model}" is not installed. Available models: ${modelsData.models.map((m: any) => m.name).join(', ')}. Install it with: \`ollama pull ${model}\``);
    }

    const generateController = new AbortController();
    // Increased timeout to 60 seconds for local models which can be slower
    const generateTimeoutId = setTimeout(() => generateController.abort(), 60000);
    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: {
          temperature: 0.1,
          num_predict: 400, // Increased to ensure complete queries
          top_p: 0.9,
          top_k: 40,
        },
      }),
      signal: generateController.signal,
    });
    clearTimeout(generateTimeoutId);

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      if (response.status === 404) {
        throw new Error(`Model "${model}" not found. Install it with: \`ollama pull ${model}\``);
      }
      throw new Error(`Ollama API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    let result = data.response?.trim() || '';
    
    if (!result) {
      throw new Error('Ollama returned an empty response. The model may not be responding correctly.');
    }
    
    // Extract and validate SQL similar to Groq
    result = extractAndValidateSQL(result);
    
    return result;
  } catch (error) {
    // Handle abort errors (timeout)
    if (error instanceof Error && (error.name === 'AbortError' || error.message.includes('aborted') || error.message.includes('timeout'))) {
      throw new Error(`Ollama request timed out after 60 seconds. This can happen with larger models or slower systems. Suggestions:\n1. Try a smaller/faster model: \`ollama pull llama3:8b\` or \`ollama pull mistral\`\n2. Check Ollama is running: \`ollama serve\`\n3. Check system resources (RAM/CPU)\n4. Try reducing the prompt complexity`);
    }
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

  // Safety check: ensure the model is a valid Groq model
  const validGroqModels = [
    'llama-3.1-8b-instant', 'llama-3.1-70b-versatile',
    'llama-3.2-3b-instruct', 'llama-3.2-11b-instruct', 'llama-3.2-90b-vision-beta',
    'llama-3.3-70b-versatile', 'llama-3.3-8b-instant',
    'mixtral-8x7b-32768', 'gemma-7b-it',
  ];
  const isValidModel = validGroqModels.some(valid => 
    model === valid || model.startsWith('llama-3.') || model.startsWith('mixtral') || model.startsWith('gemma')
  );
  if (!isValidModel) {
    console.warn(`Invalid Groq model "${model}" passed to generateWithGroq, using default: llama-3.1-8b-instant`);
    model = 'llama-3.1-8b-instant';
  }

  const prompt = buildPrompt(question);
  
  try {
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
            content: `You are a PostgreSQL expert. Generate ONLY valid SELECT queries.

CRITICAL JOIN SYNTAX - USE EXACTLY THIS FORMAT:
- Best store: SELECT s.name, SUM(o.total_gross) AS revenue FROM stores s JOIN orders o ON s.id = o.store_id WHERE o.status IN ('completed','paid','success','processing','shipped','delivered') GROUP BY s.id, s.name ORDER BY revenue DESC LIMIT 1
- Best customer: SELECT c.email, SUM(o.total_gross) AS revenue FROM customers c JOIN orders o ON c.id = o.customer_id WHERE o.status IN ('completed','paid','success','processing','shipped','delivered') GROUP BY c.id, c.email ORDER BY revenue DESC LIMIT 1
- Total orders: SELECT COUNT(*) FROM orders WHERE status IN ('completed','paid','success','processing','shipped','delivered')

RULES:
1. ALWAYS use explicit JOIN: FROM table1 alias1 JOIN table2 alias2 ON condition
2. NEVER use comma joins: FROM table1, table2 WHERE... (WRONG!)
3. Every alias used (like o.column) MUST be defined in FROM or JOIN
4. For simple single-table queries, don't use aliases at all
5. Always filter orders by status

Return ONLY the SQL query - no explanations, no markdown, no comments.` 
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.1,
        max_tokens: 500,
      }),
      signal: (() => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(), 30000);
        return controller.signal;
      })(),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error?.message || errorData.message || response.statusText;
      
      if (response.status === 401) {
        throw new Error('Invalid Groq API key. Please check your GROQ_API_KEY environment variable.');
      }
      if (response.status === 429) {
        throw new Error('Groq API rate limit exceeded. Please try again later or upgrade your plan.');
      }
      if (response.status === 400 || response.status === 404) {
        // Check if it's a model not found error
        if (errorMessage.toLowerCase().includes('model') && (errorMessage.toLowerCase().includes('not exist') || errorMessage.toLowerCase().includes('not found') || errorMessage.toLowerCase().includes('404'))) {
          throw new Error(`Groq model "${model}" not found. Valid Groq models: llama-3.1-8b-instant, llama-3.1-70b-versatile, llama-3.2-3b-instruct, llama-3.2-11b-instruct, mixtral-8x7b-32768. Using default: llama-3.1-8b-instant`);
        }
        throw new Error(`Groq API error: ${errorMessage}. The model "${model}" may not be available. Try "llama-3.1-8b-instant" or "llama-3.1-70b-versatile".`);
      }
      
      throw new Error(`Groq API error (${response.status}): ${errorMessage}`);
    }

    const data = await response.json();
    let result = data.choices?.[0]?.message?.content?.trim() || '';
    
    if (!result) {
      throw new Error('Groq returned an empty response. The API may be experiencing issues.');
    }
    
    // Extract and validate SQL
    result = extractAndValidateSQL(result);
    
    return result;
  } catch (error) {
    // Handle abort errors (timeout)
    if (error instanceof Error && (error.name === 'AbortError' || error.message.includes('aborted') || error.message.includes('timeout'))) {
      throw new Error('Groq API request timed out. Please try again.');
    }
    // Re-throw other errors
    throw error;
  }
}

async function generateWithOpenAI(question: string, model: string): Promise<string> {
  // Safety check: ensure the model is a valid OpenAI model
  // This catches any edge cases where an invalid model (like 'llama3') gets passed
  const validOpenAIModels = [
    'gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-4', 'gpt-4-0613',
    'gpt-3.5-turbo', 'gpt-3.5-turbo-16k', 'gpt-3.5-turbo-0613',
    'o1', 'o1-mini', 'o1-preview',
  ];
  const isValidModel = validOpenAIModels.some(valid => 
    model === valid || model.startsWith('gpt-') || model.startsWith('o1')
  );
  if (!isValidModel) {
    console.warn(`Invalid OpenAI model "${model}" passed to generateWithOpenAI, using default: gpt-4o-mini`);
    model = 'gpt-4o-mini';
  }

  // First check environment variable
  let apiKey = OPENAI_API_KEY;
  let keySource = 'environment';
  
  // If not in env, check database credentials
  if (!apiKey) {
    try {
      const { loadAICredentialsFromDB } = await import('./credentials-loader');
      const credentials = await loadAICredentialsFromDB();
      apiKey = credentials.openaiApiKey;
      if (apiKey) {
        keySource = 'database';
      }
    } catch (error) {
      console.error('Error loading OpenAI credentials from database:', error);
    }
  }
  
  // Validate and trim the key
  const keyValidation = validateAndTrimOpenAIKey(apiKey, keySource);
  
  if (!keyValidation.key || !keyValidation.isValid) {
    const errorMsg = keyValidation.error 
      ? `OpenAI API key validation failed (${keySource}): ${keyValidation.error}`
      : 'OpenAI not configured. Set OPENAI_API_KEY in environment or configure credentials in Settings.';
    throw new Error(errorMsg);
  }

  // Log if whitespace was trimmed
  if (keyValidation.error) {
    console.warn(`OpenAI key from ${keySource} had whitespace trimmed. Preview: ${keyValidation.preview}`);
  } else {
    console.log(`Using OpenAI key from ${keySource}. Preview: ${keyValidation.preview}`);
  }

  // Use the validated and trimmed key
  apiKey = keyValidation.key;

  const prompt = buildPrompt(question);
  
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { 
            role: 'system', 
            content: `You are a PostgreSQL expert. Generate ONLY valid SELECT queries.

CRITICAL JOIN SYNTAX - USE EXACTLY THIS FORMAT:
- Best store: SELECT s.name, SUM(o.total_gross) AS revenue FROM stores s JOIN orders o ON s.id = o.store_id WHERE o.status IN ('completed','paid','success','processing','shipped','delivered') GROUP BY s.id, s.name ORDER BY revenue DESC LIMIT 1
- Best customer: SELECT c.email, SUM(o.total_gross) AS revenue FROM customers c JOIN orders o ON c.id = o.customer_id WHERE o.status IN ('completed','paid','success','processing','shipped','delivered') GROUP BY c.id, c.email ORDER BY revenue DESC LIMIT 1
- Total orders: SELECT COUNT(*) FROM orders WHERE status IN ('completed','paid','success','processing','shipped','delivered')

RULES:
1. ALWAYS use explicit JOIN: FROM table1 alias1 JOIN table2 alias2 ON condition
2. NEVER use comma joins: FROM table1, table2 WHERE... (WRONG!)
3. Every alias used (like o.column) MUST be defined in FROM or JOIN
4. For simple single-table queries, don't use aliases at all
5. Always filter orders by status

Return ONLY the SQL query - no explanations, no markdown, no comments.` 
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.1,
        max_tokens: 500,
      }),
      signal: (() => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(), 30000);
        return controller.signal;
      })(),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error?.message || errorData.message || response.statusText;
      
      if (response.status === 401) {
        const errorDetails = `Key source: ${keySource}, Preview: ${keyValidation.preview}, Length: ${apiKey.length}`;
        throw new Error(`Invalid OpenAI API key (401 Unauthorized). ${errorDetails}. Please verify the key is correct and has not expired.`);
      }
      if (response.status === 429) {
        throw new Error('OpenAI API rate limit exceeded. Please try again later or check your usage limits.');
      }
      if (response.status === 400) {
        throw new Error(`OpenAI API error: ${errorMessage}. The model "${model}" may not be available. Try "gpt-3.5-turbo" or "gpt-4".`);
      }
      
      throw new Error(`OpenAI API error (${response.status}): ${errorMessage}`);
    }

    const data = await response.json();
    let result = data.choices?.[0]?.message?.content?.trim() || '';
    
    if (!result) {
      throw new Error('OpenAI returned an empty response. The API may be experiencing issues.');
    }
    
    // Extract and validate SQL
    result = extractAndValidateSQL(result);
    
    return result;
  } catch (error) {
    // Handle abort errors (timeout)
    if (error instanceof Error && (error.name === 'AbortError' || error.message.includes('aborted') || error.message.includes('timeout'))) {
      throw new Error('OpenAI API request timed out. Please try again.');
    }
    // Re-throw other errors
    throw error;
  }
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
  
  // Use provider-specific model default
  // IMPORTANT: Only use AI_CHAT_MODEL env var if it's appropriate for the selected provider
  // This prevents issues like using 'llama3' (Ollama model) with OpenAI
  let model = DEFAULT_MODELS[providerToUse];
  
  // Only override with AI_CHAT_MODEL if it makes sense for this provider
  const envModel = process.env.AI_CHAT_MODEL;
  if (envModel) {
    // Check if the env model is compatible with the selected provider
    const isOllamaModel = envModel === 'llama3' || envModel.startsWith('llama3:') || envModel === 'mistral' || envModel === 'codellama' || envModel === 'phi';
    const isGroqModel = envModel.startsWith('llama-3.') || envModel.startsWith('mixtral') || envModel.startsWith('gemma');
    const isOpenAIModel = envModel.startsWith('gpt-') || envModel.startsWith('o1') || envModel === 'gpt-4o' || envModel === 'gpt-4o-mini';
    const isGeminiModel = envModel.startsWith('gemini');
    const isHFModel = envModel.includes('/');
    
    // Only use env model if it matches the provider
    if (providerToUse === 'ollama' && isOllamaModel) model = envModel;
    else if (providerToUse === 'groq' && isGroqModel) model = envModel;
    else if (providerToUse === 'openai' && isOpenAIModel) model = envModel;
    else if (providerToUse === 'gemini' && isGeminiModel) model = envModel;
    else if (providerToUse === 'huggingface' && isHFModel) model = envModel;
    // If model doesn't match provider, we keep the default (already set above)
  }
  
  // Validate model name for Groq - ensure it's a valid Groq model
  if (providerToUse === 'groq') {
    // Groq models must match specific names
    const validGroqModels = [
      'llama-3.1-8b-instant',
      'llama-3.1-70b-versatile',
      'llama-3.2-3b-instruct',
      'llama-3.2-11b-instruct',
      'llama-3.2-90b-vision-beta',
      'llama-3.3-70b-versatile',
      'llama-3.3-8b-instant',
      'mixtral-8x7b-32768',
      'gemma-7b-it',
    ];
    
    // Check if the model is a valid Groq model name
    const isValidGroqModel = validGroqModels.some(valid => 
      model === valid || 
      model.startsWith('llama-3.1') || 
      model.startsWith('llama-3.2') || 
      model.startsWith('llama-3.3') ||
      model.startsWith('mixtral') ||
      model.startsWith('gemma')
    );
    
    // If model doesn't look like a Groq model (e.g., it's 'llama3' from Ollama), use default
    if (!isValidGroqModel) {
      console.warn(`Invalid Groq model "${model}", using default: ${DEFAULT_MODELS.groq}`);
      model = DEFAULT_MODELS.groq; // Use default Groq model
    }
  }
  
  // Similar validation for Ollama - if someone sets a Groq model name, use Ollama default
  if (providerToUse === 'ollama' && (model.includes('llama-3.1') || model.includes('llama-3.2') || model.includes('llama-3.3') || model.startsWith('gpt-') || model.startsWith('gemini'))) {
    // Ollama uses 'llama3' not 'llama-3.1-8b-instant' or OpenAI/Gemini models
    console.warn(`Invalid Ollama model "${model}", using default: ${DEFAULT_MODELS.ollama}`);
    model = DEFAULT_MODELS.ollama;
  }
  
  // Validation for OpenAI - ensure it's a valid OpenAI model
  if (providerToUse === 'openai') {
    const validOpenAIModels = [
      'gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-4', 'gpt-4-0613',
      'gpt-3.5-turbo', 'gpt-3.5-turbo-16k', 'gpt-3.5-turbo-0613',
      'o1', 'o1-mini', 'o1-preview',
    ];
    
    const isValidOpenAIModel = validOpenAIModels.some(valid => 
      model === valid || model.startsWith('gpt-') || model.startsWith('o1')
    );
    
    if (!isValidOpenAIModel) {
      console.warn(`Invalid OpenAI model "${model}", using default: ${DEFAULT_MODELS.openai}`);
      model = DEFAULT_MODELS.openai;
    }
  }
  
  // Validation for Gemini - ensure it's a valid Gemini model
  if (providerToUse === 'gemini') {
    const isValidGeminiModel = model.startsWith('gemini') || model.startsWith('models/gemini');
    
    if (!isValidGeminiModel) {
      console.warn(`Invalid Gemini model "${model}", using default: ${DEFAULT_MODELS.gemini}`);
      model = DEFAULT_MODELS.gemini;
    }
  }
  
  // Validation for HuggingFace - ensure it looks like a HF model path
  if (providerToUse === 'huggingface') {
    const isValidHFModel = model.includes('/') || model.startsWith('meta-llama') || model.startsWith('mistralai');
    
    if (!isValidHFModel) {
      console.warn(`Invalid HuggingFace model "${model}", using default: ${DEFAULT_MODELS.huggingface}`);
      model = DEFAULT_MODELS.huggingface;
    }
  }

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

  // Check OpenAI configuration (check both env and database)
  if (providerToUse === 'openai') {
    let hasOpenAIKey = !!OPENAI_API_KEY;
    if (!hasOpenAIKey) {
      try {
        const { loadAICredentialsFromDB } = await import('./credentials-loader');
        const credentials = await loadAICredentialsFromDB();
        hasOpenAIKey = !!credentials.openaiApiKey;
      } catch {
        // Ignore errors
      }
    }
    
    if (!hasOpenAIKey) {
      return {
        sql: '',
        explanation: isProduction
          ? 'OpenAI not configured for production. Please set OPENAI_API_KEY in Vercel environment variables or configure credentials in Settings. Get an API key at https://platform.openai.com/api-keys'
          : 'OpenAI not configured. Set OPENAI_API_KEY in environment or configure credentials in Settings. Get an API key at https://platform.openai.com/api-keys',
        error: 'AI not configured',
      };
    }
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
    // Use simpler, more robust patterns that handle various SQL formats
    
    // Pattern: matches alias.column (e.g., "o.total_gross", "c.id", "ord.status")
    // Supports both single-letter and multi-character aliases
    const usedAliasPattern = /\b([a-z][a-z0-9_]*)\.[a-z_]+/gi;
    const usedAliases = new Set<string>();
    let aliasMatch;
    while ((aliasMatch = usedAliasPattern.exec(sql)) !== null) {
      const alias = aliasMatch[1].toLowerCase();
      // Exclude common SQL functions/keywords that look like aliases
      if (!['count', 'sum', 'avg', 'min', 'max', 'coalesce', 'nullif', 'cast', 'extract', 'date', 'time'].includes(alias)) {
        usedAliases.add(alias);
      }
    }
    
    if (usedAliases.size > 0) {
      // Extract defined aliases from FROM/JOIN clauses
      // Simpler pattern: FROM/JOIN table_name alias (with optional AS)
      // Matches: FROM stores s, JOIN orders o, LEFT JOIN customers c, FROM orders AS ord
      const definedAliases = new Set<string>();
      
      // Pattern 1: FROM table alias or FROM table AS alias
      const fromPattern = /FROM\s+([a-z_]+)\s+(?:AS\s+)?([a-z][a-z0-9_]*)(?=\s|$)/gi;
      while ((aliasMatch = fromPattern.exec(sql)) !== null) {
        if (aliasMatch[2]) {
          definedAliases.add(aliasMatch[2].toLowerCase());
        }
      }
      
      // Pattern 2: JOIN table alias or JOIN table AS alias (handles LEFT/RIGHT/INNER/etc)
      const joinPattern = /JOIN\s+([a-z_]+)\s+(?:AS\s+)?([a-z][a-z0-9_]*)(?=\s|$|ON)/gi;
      while ((aliasMatch = joinPattern.exec(sql)) !== null) {
        if (aliasMatch[2]) {
          definedAliases.add(aliasMatch[2].toLowerCase());
        }
      }
      
      // Check for undefined aliases - but only warn, don't reject
      // Let PostgreSQL do the final validation for edge cases
      const undefinedAliases = Array.from(usedAliases).filter(alias => !definedAliases.has(alias));
      if (undefinedAliases.length > 0) {
        // Log warning but don't reject - PostgreSQL will give better error messages
        console.warn(`Potential undefined aliases detected: ${undefinedAliases.join(', ')}. Defined: ${Array.from(definedAliases).join(', ')}. SQL: ${sql.substring(0, 100)}...`);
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

