/**
 * Shippo Transactions API
 * 
 * Direct API access to fetch transactions by date range
 * for efficient backfilling
 */

import fetch from 'node-fetch';
import { logger } from '../utils/logger.js';
import { RateLimiter, withRetry, sleep } from '../utils/rateLimiter.js';
import { safeParseInt } from '../utils/safeNumberParsing.js';
import type { ShippoConfig, ShippoTransaction } from './shippo.js';

// Shippo rate limit: 2 requests per second
const SHIPPO_RATE_LIMIT = 2;

/**
 * Fetch all Shippo transactions for a date range
 * Shippo API supports filtering by object_created date
 */
export async function fetchShippoTransactionsByDateRange(
  config: ShippoConfig,
  startDate: Date,
  endDate: Date
): Promise<ShippoTransaction[]> {
  const log = logger.child({ platform: 'shippo', operation: 'fetchTransactionsByDateRange' });
  const rateLimiter = new RateLimiter(SHIPPO_RATE_LIMIT);
  
  const allTransactions: ShippoTransaction[] = [];
  let page = 1;
  const resultsPerPage = 100;
  let hasMore = true;
  
  // Format dates for Shippo API (ISO 8601 format)
  const startDateStr = startDate.toISOString().split('T')[0];
  const endDateStr = endDate.toISOString().split('T')[0];
  
  log.info('Fetching Shippo transactions by date range', {
    startDate: startDateStr,
    endDate: endDateStr,
  });
  
  while (hasMore) {
    try {
      await rateLimiter.wait();
      
      const url = new URL('https://api.goshippo.com/transactions/');
      url.searchParams.set('page', page.toString());
      url.searchParams.set('results', resultsPerPage.toString());
      // Shippo supports filtering by object_created date range
      url.searchParams.set('object_created__gte', startDate.toISOString());
      url.searchParams.set('object_created__lte', endDate.toISOString());
      
      const response = await withRetry(
        async () => {
          const res = await fetch(url.toString(), {
            headers: {
              'Authorization': `ShippoToken ${config.apiKey}`,
              'Content-Type': 'application/json',
            },
          });
          
          if (res.status === 429) {
            const retryAfter = res.headers.get('Retry-After');
            const waitTime = retryAfter ? safeParseInt(retryAfter, 2) * 1000 : 2000;
            log.warn('Rate limit exceeded', { retryAfter: waitTime });
            await sleep(waitTime);
            throw new Error(`Rate limit exceeded. Retry after ${waitTime}ms`);
          }
          
          if (!res.ok) {
            const errorText = await res.text();
            log.error('Shippo API error', undefined, {
              status: res.status,
              statusText: res.statusText,
              error: errorText,
            });
            throw new Error(`Shippo API error: ${res.status} ${res.statusText}`);
          }
          
          return res;
        },
        3, // 3 retries
        2000, // 2 second base delay
        { platform: 'shippo' }
      );
      
      const data = await response.json() as {
        results: ShippoTransaction[];
        next?: string;
        count?: number;
      };
      
      if (data.results && data.results.length > 0) {
        allTransactions.push(...data.results);
        log.debug('Fetched transactions page', {
          page,
          transactionsThisPage: data.results.length,
          totalSoFar: allTransactions.length,
          hasNext: !!data.next,
        });
        
        // Check if there's a next page
        hasMore = !!data.next && data.results.length === resultsPerPage;
        page++;
        
        // Small delay between pages
        if (hasMore) {
          await sleep(500); // 500ms between pages
        }
      } else {
        hasMore = false;
      }
    } catch (error) {
      log.error('Failed to fetch transactions page', error as Error, { page });
      // If we've fetched some transactions, continue with what we have
      if (allTransactions.length > 0) {
        log.warn('Continuing with partial results', { 
          transactionsFetched: allTransactions.length,
          lastPage: page 
        });
      }
      hasMore = false;
    }
  }
  
  log.info('Completed fetching Shippo transactions', {
    totalTransactions: allTransactions.length,
    startDate: startDateStr,
    endDate: endDateStr,
  });
  
  return allTransactions;
}

/**
 * Extract order number from Shippo transaction metadata
 * Handles various formats: "Order 49016", "Order #LD1429", etc.
 */
export function extractOrderNumberFromShippoTransaction(
  transaction: ShippoTransaction
): string | null {
  if (!transaction.metadata) {
    return null;
  }
  
  // If metadata is a string
  if (typeof transaction.metadata === 'string') {
    // Pattern 1: "Order #LD1429" or "Order #ABC123" (Shopify with # prefix)
    const shopifyMatch = transaction.metadata.match(/order\s+(#[A-Za-z]+\d+)/i);
    if (shopifyMatch && shopifyMatch[1]) {
      return shopifyMatch[1]; // Returns "#LD1429"
    }
    
    // Pattern 2: "Order 49016" or "Order 22343 copy" (WooCommerce/numeric)
    const numericMatch = transaction.metadata.match(/order\s+(\d+)(?:\s+copy)?/i);
    if (numericMatch && numericMatch[1]) {
      return numericMatch[1];
    }
    
    // Pattern 3: "Order 114-8383047-6661813" (Amazon format)
    const amazonMatch = transaction.metadata.match(/order\s+(\d+-\d+-\d+)/i);
    if (amazonMatch && amazonMatch[1]) {
      return amazonMatch[1];
    }
    
    // Fallback: extract any number
    const numberMatch = transaction.metadata.match(/\d+/);
    if (numberMatch) {
      return numberMatch[0];
    }
  }
  
  // If metadata is an object
  if (typeof transaction.metadata === 'object' && transaction.metadata !== null) {
    const meta = transaction.metadata as { order_id?: string; order_number?: string };
    return meta.order_id || meta.order_number || null;
  }
  
  return null;
}

