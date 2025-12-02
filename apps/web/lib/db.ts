/**
 * Database Layer
 * 
 * Provides parameterized query interface and helper functions.
 * ALL SQL is parameterized to prevent injection attacks.
 */

import { neon } from '@neondatabase/serverless';
import { logger } from './logger';

// Configure Neon for Next.js
// This ensures fetch is available and properly configured for serverless environments
if (typeof globalThis.fetch === 'undefined') {
  // @ts-ignore - Node.js 18+ has fetch, but TypeScript might not know
  globalThis.fetch = fetch;
}

let sql: ReturnType<typeof neon> | null = null;

/**
 * Get or initialize the database connection
 * Uses singleton pattern optimized for Next.js serverless functions
 */
function getDatabase(): ReturnType<typeof neon> {
  if (!sql) {
    const connectionString = process.env.NEON_DATABASE_URL;
    if (!connectionString) {
      const error = new Error('NEON_DATABASE_URL environment variable is required');
      logger.error('Database connection failed: Missing NEON_DATABASE_URL', error, {
        context: 'database',
      });
      throw error;
    }
    
    // Validate connection string format
    if (!connectionString.startsWith('postgresql://') && !connectionString.startsWith('postgres://')) {
      const error = new Error('Invalid NEON_DATABASE_URL format. Must start with postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requirestgres://');
      logger.error('Database connection failed: Invalid connection string format', error, {
        context: 'database',
        hasConnectionString: !!connectionString,
        connectionStringLength: connectionString.length,
      });
      throw error;
    }
    
    try {
      sql = neon(connectionString);
      logger.info('Database connection initialized', { 
        context: 'database',
        connectionStringPresent: true,
      });
    } catch (error) {
      logger.error('Failed to create Neon client', error instanceof Error ? error : undefined, {
        context: 'database',
      });
      throw error;
    }
  }
  return sql;
}

export function initDatabase(connectionString: string): void {
  sql = neon(connectionString);
  logger.info('Database connection initialized', { context: 'database' });
}

/**
 * Execute a parameterized query
 */
export async function query<T = unknown>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const db = getDatabase();
  
  try {
    const result = await db(text, params);
    return result as T[];
  } catch (error) {
    // Log the full error for debugging
    const errorDetails = error instanceof Error ? {
      name: error.name,
      message: error.message,
      stack: error.stack,
    } : { error: String(error) };
    
    logger.error('Database query failed', error instanceof Error ? error : undefined, {
      context: 'database',
      errorDetails,
      // Don't log the actual query to avoid leaking sensitive data
    });
    
    // Re-throw with more context for debugging
    const errorMessage = error instanceof Error ? error.message : 'Unknown database error';
    const enhancedError = new Error(`Database query failed: ${errorMessage}`);
    if (error instanceof Error && error.stack) {
      enhancedError.stack = error.stack;
    }
    throw enhancedError;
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

