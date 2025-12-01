/**
 * Database Layer
 * 
 * Provides parameterized query interface and helper functions.
 * ALL SQL is parameterized to prevent injection attacks.
 */

import { neon } from '@neondatabase/serverless';
import { logger } from './logger';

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
    // Ensure sql is initialized after calling initDatabase
    if (!sql) {
      throw new Error('Failed to initialize database connection');
    }
  }
  
  try {
    const result = await sql(text, params);
    return result as T[];
  } catch (error) {
    logger.error('Database query failed', error instanceof Error ? error : undefined, {
      context: 'database',
      // Don't log the actual query to avoid leaking sensitive data
    });
    // Don't leak database structure in error messages
    throw new Error('Database query failed');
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

