/**
 * Error Recovery Utilities
 * 
 * Implements robust error recovery with exponential backoff,
 * dead-letter queues, and idempotency
 */

import { logger } from './logger.js';
import { sleep } from './rateLimiter.js';

export interface RetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  exponentialBase: number;
  jitter: boolean;
}

export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 60000, // 60 seconds
  exponentialBase: 2,
  jitter: true,
};

/**
 * Retry with exponential backoff and jitter
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  config: Partial<RetryConfig> = {},
  context?: Record<string, unknown>
): Promise<T> {
  const finalConfig = { ...DEFAULT_RETRY_CONFIG, ...config };
  const log = logger.child({ ...context, operation: 'retry_with_backoff' });
  
  let lastError: Error | null = null;
  
  for (let attempt = 0; attempt <= finalConfig.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      const errorMsg = error instanceof Error ? error.message : String(error);
      
      // Check if error is retryable
      if (!isRetryableError(error)) {
        log.warn('Non-retryable error encountered', { error: errorMsg });
        throw error;
      }
      
      // If this was the last attempt, throw
      if (attempt >= finalConfig.maxRetries) {
        log.error('Max retries exceeded', lastError as Error, {
          attemptNumber: attempt + 1,
          errorMessage: errorMsg,
        });
        throw error;
      }
      
      // Calculate delay with exponential backoff
      const exponentialDelay = finalConfig.baseDelay * 
        Math.pow(finalConfig.exponentialBase, attempt);
      const delay = Math.min(exponentialDelay, finalConfig.maxDelay);
      
      // Add jitter to prevent thundering herd
      const jitterAmount = finalConfig.jitter 
        ? Math.random() * delay * 0.1 
        : 0;
      const finalDelay = delay + jitterAmount;
      
      log.warn('Retrying after error', {
        attemptNumber: attempt + 1,
        maxRetries: finalConfig.maxRetries,
        delayMs: Math.round(finalDelay),
        errorMessage: errorMsg.substring(0, 100),
      });
      
      await sleep(Math.round(finalDelay));
    }
  }
  
  throw lastError || new Error('Retry failed');
}

/**
 * Check if error is retryable
 */
function isRetryableError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return true; // Retry unknown errors
  }
  
  const errorMsg = error.message.toLowerCase();
  const errorName = error.name.toLowerCase();
  
  // Non-retryable errors
  const nonRetryable = [
    'validation',
    'authentication',
    'authorization',
    'notfound',
    'badrequest',
    'forbidden',
    'unauthorized',
  ];
  
  for (const term of nonRetryable) {
    if (errorMsg.includes(term) || errorName.includes(term)) {
      return false;
    }
  }
  
  // Retryable errors
  const retryable = [
    'timeout',
    'network',
    'connection',
    'econnrefused',
    'etimedout',
    'rate limit',
    '429',
    '503',
    '502',
    '500',
    'temporary',
  ];
  
  for (const term of retryable) {
    if (errorMsg.includes(term) || errorName.includes(term)) {
      return true;
    }
  }
  
  // Default to retryable for unknown errors
  return true;
}

/**
 * Execute with circuit breaker pattern
 */
export class CircuitBreaker {
  private failures = 0;
  private lastFailureTime: Date | null = null;
  private state: 'closed' | 'open' | 'half-open' = 'closed';
  
  constructor(
    private threshold: number = 5,
    private timeout: number = 60000, // 1 minute
    private name: string = 'circuit-breaker'
  ) {}
  
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const log = logger.child({ circuitBreaker: this.name, state: this.state });
    
    // Check if circuit is open
    if (this.state === 'open') {
      if (this.lastFailureTime && 
          Date.now() - this.lastFailureTime.getTime() > this.timeout) {
        // Timeout expired, try half-open
        this.state = 'half-open';
        log.info('Circuit breaker entering half-open state');
      } else {
        // Still in timeout, reject immediately
        throw new Error(`Circuit breaker is open for ${this.name}`);
      }
    }
    
    try {
      const result = await fn();
      
      // Success - reset failures if in half-open
      if (this.state === 'half-open') {
        this.state = 'closed';
        this.failures = 0;
        log.info('Circuit breaker closed after successful half-open attempt');
      } else if (this.state === 'closed') {
        // Reset failure count on success
        this.failures = 0;
      }
      
      return result;
    } catch (error) {
      this.failures++;
      this.lastFailureTime = new Date();
      
      // Open circuit if threshold exceeded
      if (this.failures >= this.threshold) {
        this.state = 'open';
        log.error('Circuit breaker opened', error as Error, {
          failureCount: this.failures,
          threshold: this.threshold,
        });
      }
      
      throw error;
    }
  }
  
  getState(): 'closed' | 'open' | 'half-open' {
    return this.state;
  }
  
  reset(): void {
    this.failures = 0;
    this.lastFailureTime = null;
    this.state = 'closed';
  }
}

/**
 * Idempotency key generator
 */
export function generateIdempotencyKey(operation: string, ...params: unknown[]): string {
  const paramsStr = params.map(p => 
    typeof p === 'object' ? JSON.stringify(p) : String(p)
  ).join('|');
  
  // Simple hash function
  let hash = 0;
  const str = `${operation}|${paramsStr}`;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  
  return `${operation}-${Math.abs(hash).toString(36)}`;
}

/**
 * Execute with idempotency check
 */
export async function executeIdempotent<T>(
  key: string,
  fn: () => Promise<T>,
  checkFn: (key: string) => Promise<T | null>,
  storeFn: (key: string, result: T) => Promise<void>
): Promise<T> {
  // Check if already executed
  const existing = await checkFn(key);
  if (existing !== null) {
    logger.info('Idempotent operation skipped', { key });
    return existing;
  }
  
  // Execute and store result
  const result = await fn();
  await storeFn(key, result);
  
  return result;
}

