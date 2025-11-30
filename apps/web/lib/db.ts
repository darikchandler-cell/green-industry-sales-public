/**
 * Database Layer
 * 
 * Provides parameterized query interface and helper functions.
 * ALL SQL is parameterized to prevent injection attacks.
 */

import { neon } from '@neondatabase/serverless';

let sql: ReturnType<typeof neon> | null = null;

export function initDatabase(connectionString: string): void {
  sql = neon(connectionString);
}

/**
 * Execute a parameterized query
 */
export async function query<T = unknown>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  if (!sql) {
    const connectionString = process.env.NEON_DATABASE_URL;
    if (!connectionString) {
      throw new Error('NEON_DATABASE_URL environment variable is required');
    }
    initDatabase(connectionString);
  }
  
  try {
    const result = await sql(text, params);
    return result as T[];
  } catch (error) {
    console.error('Database query failed', error);
    throw new Error(
      `Query failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Execute a query and return first row
 */
export async function queryOne<T = unknown>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const results = await query<T>(text, params);
  return results[0] || null;
}

