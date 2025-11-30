/**
 * Rate Limiter
 * 
 * Ensures API calls respect rate limits to avoid bans.
 */

import { logger } from './logger.js';

export class RateLimiter {
  private lastRequest: number = 0;
  private readonly minInterval: number; // milliseconds between requests
  private readonly requestsPerSecond: number;

  constructor(requestsPerSecond: number) {
    this.requestsPerSecond = requestsPerSecond;
    this.minInterval = 1000 / requestsPerSecond;
  }

  /**
   * Wait if necessary to respect rate limit
   */
  async wait(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequest;
    
    if (timeSinceLastRequest < this.minInterval) {
      const waitTime = this.minInterval - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.lastRequest = Date.now();
  }

  /**
   * Get current requests per second
   */
  getRate(): number {
    return this.requestsPerSecond;
  }
}

/**
 * Sleep utility
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Retry with exponential backoff
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000,
  context?: Record<string, any>
): Promise<T> {
  const log = logger.child({ ...context, operation: 'retry' });
  let lastError: Error | null = null;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      // Check if it's a rate limit error
      const errorMsg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
      const isRateLimit = 
        errorMsg.includes('429') ||
        errorMsg.includes('rate limit') ||
        errorMsg.includes('too many requests') ||
        errorMsg.includes('quota') ||
        errorMsg.includes('throttle');
      
      if (isRateLimit && attempt < maxRetries) {
        // Exponential backoff with jitter for rate limits
        const delay = baseDelay * Math.pow(2, attempt) + Math.random() * 1000;
        log.warn(`Rate limited, retrying in ${Math.round(delay)}ms`, { 
          attempt: attempt + 1,
          maxRetries,
          error: errorMsg.substring(0, 100),
        });
        await sleep(delay);
        continue;
      }
      
      // For other errors, shorter retry with linear backoff
      if (attempt < maxRetries && !isRateLimit) {
        const delay = baseDelay * (attempt + 1);
        log.warn(`Request failed, retrying in ${delay}ms`, {
          attempt: attempt + 1,
          maxRetries,
          error: errorMsg.substring(0, 100),
        });
        await sleep(delay);
        continue;
      }
      
      // Last attempt failed or non-retryable error
      throw error;
    }
  }
  
  throw lastError || new Error('Max retries exceeded');
}

/**
 * Platform-specific rate limits (requests per second)
 */
export const RATE_LIMITS = {
  woocommerce: 2,      // Conservative: 2 req/sec = 120/min
  shopify: 2,         // Shopify: 2 req/sec = 120/min (bucket refills at 40/sec)
  amazon: 0.5,        // Amazon SP-API: Very strict, 0.5 req/sec = 30/min
  walmart: 1,         // Walmart: 1 req/sec = 60/min
} as const;

/**
 * Date chunking sizes (days per chunk)
 */
export const CHUNK_SIZE_DAYS = {
  woocommerce: 30,    // 30 days per chunk
  shopify: 30,        // 30 days per chunk
  amazon: 7,          // 7 days per chunk (more conservative)
  walmart: 14,        // 14 days per chunk
} as const;

