/**
 * SQL Generator using Hugging Face Inference API
 * Converts natural language questions to SQL queries
 */

import { HfInference } from '@huggingface/inference';
import { DATABASE_SCHEMA, validateSQLQuery } from './schema-context';

const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
const HF_MODEL = process.env.AI_CHAT_MODEL || 'meta-llama/Meta-Llama-3-8B-Instruct';

let hf: HfInference | null = null;

if (HF_API_KEY) {
  hf = new HfInference(HF_API_KEY);
}

export interface SQLGenerationResult {
  sql: string;
  explanation: string;
  error?: string;
}

export async function generateSQL(question: string): Promise<SQLGenerationResult> {
  if (!hf) {
    return {
      sql: '',
      explanation: 'AI chat is not configured. Please set HUGGINGFACE_API_KEY environment variable.',
      error: 'AI not configured',
    };
  }

  try {
    const prompt = `You are a SQL expert. Given the following database schema, convert the user's question into a PostgreSQL SELECT query.

${DATABASE_SCHEMA}

User Question: ${question}

Generate a valid PostgreSQL SELECT query that answers this question. 
- Use proper JOINs when needed
- Use parameterized queries with $1, $2, etc. for dates
- Format dates as TIMESTAMPTZ
- Return only the SQL query, no explanations
- Make sure the query is safe and read-only (SELECT only)

SQL Query:`;

    const response = await hf.textGeneration({
      model: HF_MODEL,
      inputs: prompt,
      parameters: {
        max_new_tokens: 200,
        temperature: 0.1,
        return_full_text: false,
      },
    });

    let sql = response.generated_text.trim();

    // Clean up the SQL (remove markdown code blocks if present)
    sql = sql.replace(/```sql\n?/gi, '').replace(/```\n?/g, '').trim();
    
    // Extract SQL if it's wrapped in explanations
    const sqlMatch = sql.match(/SELECT[\s\S]*?(?=\n\n|\n[A-Z]|$)/i);
    if (sqlMatch) {
      sql = sqlMatch[0].trim();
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
    console.error('Error generating SQL:', error);
    return {
      sql: '',
      explanation: `Failed to generate SQL: ${error instanceof Error ? error.message : 'Unknown error'}`,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

