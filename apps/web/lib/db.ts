/**
 * Database Layer
 * 
 * Provides parameterized query interface and helper functions.
 * ALL SQL is parameterized to prevent injection attacks.
 * 
 * Features:
 * - Connection retry logic with exponential backoff
 * - Health check functionality
 * - Enhanced error diagnostics
 * - Serverless-optimized connection handling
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
let connectionState: 'uninitialized' | 'initializing' | 'ready' | 'error' = 'uninitialized';
let lastConnectionError: Error | null = null;

// Retry configuration
const MAX_RETRIES = 3;
const INITIAL_RETRY_DELAY = 100; // milliseconds
const MAX_RETRY_DELAY = 2000; // milliseconds

/**
 * Sleep utility for retry delays
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Calculate exponential backoff delay
 */
function getRetryDelay(attempt: number): number {
  const delay = INITIAL_RETRY_DELAY * Math.pow(2, attempt);
  return Math.min(delay, MAX_RETRY_DELAY);
}

/**
 * Check if an error is retryable (transient network/connection error)
 */
function isRetryableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  
  const message = error.message.toLowerCase();
  const retryablePatterns = [
    'econnrefused',
    'etimedout',
    'timeout',
    'network',
    'connection',
    'fetch failed',
    'econnreset',
    'enotfound',
  ];
  
  return retryablePatterns.some(pattern => message.includes(pattern));
}

/**
 * Validate and get connection string with detailed error messages
 * Falls back to DATABASE_URL if NEON_DATABASE_URL is not set
 */
function getConnectionString(): string {
  // Try NEON_DATABASE_URL first, then fall back to DATABASE_URL
  let connectionString = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;
  const usedEnvVar = process.env.NEON_DATABASE_URL ? 'NEON_DATABASE_URL' : 'DATABASE_URL';
  
  if (!connectionString) {
    const diagnostics = {
      nodeEnv: process.env.NODE_ENV,
      vercel: !!process.env.VERCEL,
      hasEnvVars: Object.keys(process.env).length > 0,
      // Check for common alternative names
      hasDatabaseUrl: !!process.env.DATABASE_URL,
      hasPostgresUrl: !!process.env.POSTGRES_URL,
      hasNeonDatabaseUrl: !!process.env.NEON_DATABASE_URL,
    };
    
    logger.error('Database connection failed: Missing database URL', undefined, {
      context: 'database',
      diagnostics,
    });
    
    const error = new Error(
      'Database connection string is required. Please set NEON_DATABASE_URL or DATABASE_URL environment variable. ' +
      'Check your environment configuration (Vercel settings or .env.local file).'
    );
    (error as any).code = 'MISSING_ENV_VAR';
    (error as any).diagnostics = diagnostics;
    throw error;
  }
  
  // Validate connection string format
  if (!connectionString.startsWith('postgresql://') && !connectionString.startsWith('postgres://')) {
    const error = new Error(
      `Invalid database URL format. Must start with postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requirestgres://. ` +
      `Received: ${connectionString.substring(0, 20)}...`
    );
    (error as any).code = 'INVALID_CONNECTION_STRING';
    logger.error('Database connection failed: Invalid connection string format', error, {
      context: 'database',
      hasConnectionString: true,
      connectionStringLength: connectionString.length,
      connectionStringPrefix: connectionString.substring(0, 20),
      usedEnvVar,
    });
    throw error;
  }
  
  // Log which environment variable was used (for debugging)
  if (usedEnvVar === 'DATABASE_URL' && process.env.NODE_ENV === 'development') {
    logger.info('Using DATABASE_URL fallback (NEON_DATABASE_URL not set)', {
      context: 'database',
    });
  }
  
  return connectionString;
}

/**
 * Initialize database connection
 * Neon serverless is stateless, so we just create the client
 * No need for connection testing - errors will surface on first query
 */
async function initializeConnection(): Promise<ReturnType<typeof neon>> {
  // Return cached connection if available
  if (connectionState === 'ready' && sql) {
    return sql;
  }
  
  // Get connection string (will throw if missing/invalid)
  const connectionString = getConnectionString();
  
  // Create Neon client (stateless, no actual connection is made)
  // Errors will only occur when we actually execute a query
  try {
    // In development, allow caching for better performance
    // In production, use no-store for fresh data
    const isDevelopment = process.env.NODE_ENV === 'development';
    sql = neon(connectionString, {
      fetchOptions: {
        cache: isDevelopment ? 'default' : 'no-store',
      },
    });
    
    connectionState = 'ready';
    lastConnectionError = null;
    
    logger.info('Database client initialized', {
      context: 'database',
      connectionStringPresent: true,
    });
    
    return sql;
  } catch (error) {
    connectionState = 'error';
    lastConnectionError = error instanceof Error ? error : new Error(String(error));
    
    const enhancedError = new Error(
      `Failed to create database client: ${lastConnectionError.message}`
    );
    (enhancedError as any).code = 'CONNECTION_FAILED';
    (enhancedError as any).originalError = lastConnectionError;
    
    logger.error('Database client initialization failed', enhancedError, {
      context: 'database',
    });
    
    throw enhancedError;
  }
}

/**
 * Get or initialize the database connection
 * Uses singleton pattern optimized for Next.js serverless functions
 */
function getDatabase(): ReturnType<typeof neon> {
  if (!sql || connectionState !== 'ready') {
    // For synchronous access, we'll initialize on first query
    // This maintains backward compatibility
    throw new Error(
      'Database not initialized. Use ensureDatabaseConnection() before querying, ' +
      'or call query() which will initialize automatically.'
    );
  }
  return sql;
}

/**
 * Ensure database connection is ready
 * Call this before executing queries for better error handling
 * For Neon serverless, this just ensures the client is created
 */
export async function ensureDatabaseConnection(): Promise<ReturnType<typeof neon>> {
  try {
    return await initializeConnection();
  } catch (error) {
    // Reset state to allow retry on next call
    if (connectionState === 'error') {
      connectionState = 'uninitialized';
      sql = null;
    }
    throw error;
  }
}

/**
 * Get database connection (synchronous, throws if not ready)
 * For backward compatibility - prefer ensureDatabaseConnection()
 */
export function getDatabaseSync(): ReturnType<typeof neon> {
  return getDatabase();
}

/**
 * Initialize database with explicit connection string
 */
export function initDatabase(connectionString: string): void {
  sql = neon(connectionString);
  connectionState = 'ready';
  lastConnectionError = null;
  logger.info('Database connection initialized', { context: 'database' });
}

/**
 * Test database connection health
 */
export async function testConnection(): Promise<{
  healthy: boolean;
  error?: string;
  diagnostics?: Record<string, unknown>;
}> {
  try {
    const db = await ensureDatabaseConnection();
    // Actually test with a query (this is where connection errors will surface)
    await db('SELECT 1 as health_check');
    return {
      healthy: true,
      diagnostics: {
        connectionState,
        hasConnectionString: !!(process.env.NEON_DATABASE_URL || process.env.DATABASE_URL),
        hasNeonDatabaseUrl: !!process.env.NEON_DATABASE_URL,
        hasDatabaseUrl: !!process.env.DATABASE_URL,
        nodeEnv: process.env.NODE_ENV,
      },
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    // Reset state on test failure to allow retry
    connectionState = 'uninitialized';
    sql = null;
    
    return {
      healthy: false,
      error: errorMessage,
      diagnostics: {
        connectionState,
        lastError: lastConnectionError?.message,
        hasConnectionString: !!(process.env.NEON_DATABASE_URL || process.env.DATABASE_URL),
        hasNeonDatabaseUrl: !!process.env.NEON_DATABASE_URL,
        hasDatabaseUrl: !!process.env.DATABASE_URL,
        nodeEnv: process.env.NODE_ENV,
        errorCode: (error as any)?.code,
      },
    };
  }
}

/**
 * Execute a parameterized query with automatic connection initialization and retry
 */
export async function query<T = unknown>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  let db: ReturnType<typeof neon>;
  
  try {
    // Ensure connection is ready
    db = await ensureDatabaseConnection();
  } catch (error) {
    // Connection initialization failed
    const errorMessage = error instanceof Error ? error.message : 'Failed to initialize database connection';
    logger.error('Database connection failed before query', error instanceof Error ? error : undefined, {
      context: 'database',
    });
    
    const enhancedError = new Error(`Database connection failed: ${errorMessage}`);
    if (error instanceof Error && error.stack) {
      enhancedError.stack = error.stack;
    }
    (enhancedError as any).code = (error as any)?.code || 'CONNECTION_FAILED';
    throw enhancedError;
  }
  
  // Execute query with retry logic for transient errors
  let lastError: Error | null = null;
  
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const result = await db(text, params);
      return result as T[];
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      const isRetryable = isRetryableError(error);
      const isLastAttempt = attempt === MAX_RETRIES - 1;
      
      if (!isRetryable || isLastAttempt) {
        break;
      }
      
      logger.warn('Database query failed, retrying', {
        context: 'database',
        attempt: attempt + 1,
        maxRetries: MAX_RETRIES,
        error: lastError ? {
          name: lastError.name,
          message: lastError.message,
          stack: lastError.stack,
        } : undefined,
      });
      
      // Wait before retry
      const delay = getRetryDelay(attempt);
      await sleep(delay);
      
      // Reset connection if it's a connection error
      if (isRetryableError(error)) {
        connectionState = 'uninitialized';
        sql = null;
        try {
          db = await ensureDatabaseConnection();
        } catch (reconnectError) {
          // If reconnection fails, break and throw original error
          break;
        }
      }
    }
  }
  
  // Log the full error for debugging
  const errorDetails = lastError instanceof Error ? {
    name: lastError.name,
    message: lastError.message,
    stack: lastError.stack,
  } : { error: String(lastError) };
  
  logger.error('Database query failed after retries', lastError instanceof Error ? lastError : undefined, {
    context: 'database',
    errorDetails,
    attempts: MAX_RETRIES,
    // Don't log the actual query to avoid leaking sensitive data
  });
  
  // Re-throw with more context for debugging
  const errorMessage = lastError instanceof Error ? lastError.message : 'Unknown database error';
  const enhancedError = new Error(`Database query failed: ${errorMessage}`);
  if (lastError instanceof Error && lastError.stack) {
    enhancedError.stack = lastError.stack;
  }
  (enhancedError as any).code = (lastError as any)?.code || 'QUERY_FAILED';
  throw enhancedError;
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

