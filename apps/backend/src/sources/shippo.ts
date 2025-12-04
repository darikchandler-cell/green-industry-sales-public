/**
 * Shippo API Integration
 * 
 * Fetches actual shipping costs from Shippo by order ID.
 * Maps shipping costs to orders for accurate margin calculations.
 */

import fetch from 'node-fetch';
import { logger } from '../utils/logger.js';
import { RateLimiter, RATE_LIMITS, withRetry, sleep } from '../utils/rateLimiter.js';

export interface ShippoConfig {
  apiKey: string;
}

export interface ShippoTransaction {
  object_id: string;
  rate: {
    amount: string;
    currency: string;
  };
  status: string;
  tracking_number?: string;
  metadata?: {
    order_id?: string;
    order_number?: string;
  };
}

export interface ShippoOrder {
  order_id: string;
  order_number?: string;
  transactions: ShippoTransaction[];
}

// Shippo rate limit: 2 requests per second
const SHIPPO_RATE_LIMIT = 2;

/**
 * Normalize order ID for matching (handles "copy" variants)
 * Example: "22343 copy" -> "22343", "22343" -> "22343"
 */
function normalizeOrderIdForMatching(orderId: string): string {
  // Remove "copy" and any whitespace, convert to lowercase for matching
  return orderId
    .toLowerCase()
    .replace(/\s+copy\s*/g, '')
    .replace(/\s+/g, '')
    .trim();
}

/**
 * Check if a Shippo transaction matches an order ID
 * Handles "copy" variants like "22343 copy"
 */
function transactionMatchesOrderId(
  transaction: ShippoTransaction,
  orderId: string,
  orderNumber?: string
): boolean {
  const normalizedOrderId = normalizeOrderIdForMatching(orderId);
  const normalizedOrderNumber = orderNumber ? normalizeOrderIdForMatching(orderNumber) : null;
  
  // Check metadata order_id
  if (transaction.metadata?.order_id) {
    const normalizedMetadataId = normalizeOrderIdForMatching(transaction.metadata.order_id);
    if (normalizedMetadataId === normalizedOrderId) {
      return true;
    }
  }
  
  // Check metadata order_number
  if (normalizedOrderNumber && transaction.metadata?.order_number) {
    const normalizedMetadataNumber = normalizeOrderIdForMatching(transaction.metadata.order_number);
    if (normalizedMetadataNumber === normalizedOrderNumber) {
      return true;
    }
  }
  
  // Check if transaction object_id or tracking_number contains the order ID
  // Some Shippo integrations store order ID in these fields
  if (transaction.object_id) {
    const normalizedObjectId = normalizeOrderIdForMatching(transaction.object_id);
    if (normalizedObjectId.includes(normalizedOrderId) || normalizedOrderId.includes(normalizedObjectId)) {
      return true;
    }
  }
  
  return false;
}

/**
 * Search Shippo transactions by order ID or order number
 * Handles "copy" variants (e.g., "22343 copy" matches "22343")
 */
export async function findShippoTransactionsByOrderId(
  config: ShippoConfig,
  orderId: string,
  orderNumber?: string
): Promise<ShippoTransaction[]> {
  const log = logger.child({ platform: 'shippo', operation: 'findTransactions' });
  const rateLimiter = new RateLimiter(SHIPPO_RATE_LIMIT);
  
  await rateLimiter.wait();
  
  // Shippo API: Search transactions by metadata
  // First, try exact match
  const url = new URL('https://api.goshippo.com/transactions/');
  url.searchParams.set('metadata', JSON.stringify({ order_id: orderId }));
  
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
        const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 2000;
        throw new Error(`Rate limit exceeded. Retry after ${waitTime}ms`);
      }
      
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`Shippo API error (${res.status}): ${errorText}`);
      }
      
      return res;
    },
    3,
    1000,
    { platform: 'shippo' }
  );
  
  const data = await response.json() as {
    results: ShippoTransaction[];
    next?: string;
  };
  
  let transactions = data.results || [];
  
  // Filter to only matching transactions (handles "copy" variants)
  transactions = transactions.filter(t => 
    transactionMatchesOrderId(t, orderId, orderNumber)
  );
  
  // If we didn't find exact matches, try searching with normalized order ID
  // (in case Shippo stores "22343 copy" but we're searching for "22343")
  if (transactions.length === 0) {
    const normalizedOrderId = normalizeOrderIdForMatching(orderId);
    
    // Try searching with normalized ID
    const normalizedUrl = new URL('https://api.goshippo.com/transactions/');
    normalizedUrl.searchParams.set('metadata', JSON.stringify({ 
      order_id: normalizedOrderId 
    }));
    
    try {
      await rateLimiter.wait();
      const normalizedResponse = await withRetry(
        async () => {
          const res = await fetch(normalizedUrl.toString(), {
            headers: {
              'Authorization': `ShippoToken ${config.apiKey}`,
              'Content-Type': 'application/json',
            },
          });
          
          if (res.status === 429) {
            const retryAfter = res.headers.get('Retry-After');
            const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 2000;
            throw new Error(`Rate limit exceeded. Retry after ${waitTime}ms`);
          }
          
          if (!res.ok) {
            return null; // Not found, return empty
          }
          
          return res;
        },
        2,
        1000,
        { platform: 'shippo' }
      );
      
      if (normalizedResponse) {
        const normalizedData = await normalizedResponse.json() as {
          results: ShippoTransaction[];
          next?: string;
        };
        
        // Filter normalized results to ensure they match
        const normalizedTransactions = (normalizedData.results || []).filter(t =>
          transactionMatchesOrderId(t, orderId, orderNumber)
        );
        
        transactions = normalizedTransactions;
      }
    } catch (error) {
      log.debug('Normalized search failed, using exact matches only', { error: error instanceof Error ? error.message : 'Unknown' });
    }
  }
  
  log.info('Found Shippo transactions', { 
    orderId, 
    count: transactions.length,
    matched: transactions.length > 0
  });
  
  return transactions;
}

/**
 * Get actual shipping cost for an order
 * Returns the sum of all successful transaction rates and tracking numbers
 */
export async function getShippingCostForOrder(
  config: ShippoConfig,
  orderId: string,
  orderNumber?: string
): Promise<{ cost: number; transactions: ShippoTransaction[]; trackingNumber?: string } | null> {
  const log = logger.child({ platform: 'shippo', orderId });
  
  try {
    const transactions = await findShippoTransactionsByOrderId(
      config,
      orderId,
      orderNumber
    );
    
    if (transactions.length === 0) {
      log.debug('No Shippo transactions found for order', { orderId, orderNumber });
      return null;
    }
    
    // Filter to only transactions that match the order ID (handles "copy" variants)
    const matchingTransactions = transactions.filter(t =>
      transactionMatchesOrderId(t, orderId, orderNumber)
    );
    
    if (matchingTransactions.length === 0) {
      log.debug('No matching Shippo transactions for order', { orderId, orderNumber });
      return null;
    }
    
    // Sum up all successful transaction costs
    // Multiple labels for same order (e.g., "22343" and "22343 copy") should all be included
    const successfulTransactions = matchingTransactions.filter(
      t => t.status === 'SUCCESS' || t.status === 'QUEUED' || t.status === 'WAITING'
    );
    
    if (successfulTransactions.length === 0) {
      log.debug('No successful Shippo transactions for order', { orderId, orderNumber });
      return null;
    }
    
    // Sum all shipping costs from all matching labels
    const totalCost = successfulTransactions.reduce((sum, t) => {
      const amount = parseFloat(t.rate?.amount || '0');
      return sum + amount;
    }, 0);
    
    // Extract tracking number from the first successful transaction
    // If multiple transactions exist, use the first one with a tracking number
    const trackingNumber = successfulTransactions.find(t => t.tracking_number)?.tracking_number;
    
    log.info('Calculated shipping cost', { 
      orderId, 
      orderNumber,
      cost: totalCost,
      transactionCount: successfulTransactions.length,
      totalMatches: matchingTransactions.length,
      trackingNumber
    });
    
    return {
      cost: totalCost,
      transactions: successfulTransactions,
      trackingNumber,
    };
  } catch (error) {
    log.error('Failed to get shipping cost from Shippo', error as Error, { orderId });
    return null;
  }
}

/**
 * Batch fetch shipping costs for multiple orders
 * Uses rate limiting to avoid API bans
 */
export async function batchGetShippingCosts(
  config: ShippoConfig,
  orders: Array<{ orderId: string; orderNumber?: string }>
): Promise<Map<string, number>> {
  const log = logger.child({ platform: 'shippo', operation: 'batchGet' });
  const rateLimiter = new RateLimiter(SHIPPO_RATE_LIMIT);
  const results = new Map<string, number>();
  
  log.info('Batch fetching shipping costs', { orderCount: orders.length });
  
  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    
    try {
      await rateLimiter.wait();
      
      const shippingData = await getShippingCostForOrder(
        config,
        order.orderId,
        order.orderNumber
      );
      
      if (shippingData) {
        results.set(order.orderId, shippingData.cost);
      }
      
      // Small delay between orders
      if (i < orders.length - 1) {
        await sleep(100); // 100ms between orders
      }
    } catch (error) {
      log.error('Failed to get shipping cost', error as Error, { 
        orderId: order.orderId 
      });
      // Continue to next order
    }
  }
  
  log.info('Batch fetch completed', { 
    total: orders.length,
    found: results.size 
  });
  
  return results;
}

