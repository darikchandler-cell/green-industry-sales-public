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
  rate?: string | {  // Can be an ID string or the full rate object
    amount: string;
    currency: string;
  };
  status: string;
  tracking_number?: string;
  metadata?: string | {
    order_id?: string;
    order_number?: string;
  };
  shipment?: string; // Shipment ID to fetch label_type
  label_type?: string; // 'outbound' or 'return' - fetched from shipment object
  total_price?: string; // Direct cost from transaction (preferred)
  price?: string; // Alternative cost field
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
 * Extract order number from Shippo metadata string
 * Handles formats like:
 * - "Order 49016" (WooCommerce)
 * - "Order 22343 copy" (WooCommerce with copy)
 * - "Order #LD1429" (Shopify with prefix)
 * - "Order 114-8383047-6661813" (Amazon)
 */
function extractOrderNumberFromMetadata(metadata: string | object | undefined): string | null {
  if (!metadata) return null;
  
  // If metadata is a string
  if (typeof metadata === 'string') {
    // Pattern 1: "Order #LD1429" or "Order #ABC123" (Shopify with # prefix)
    const shopifyMatch = metadata.match(/order\s+(#[A-Za-z]+\d+)/i);
    if (shopifyMatch && shopifyMatch[1]) {
      return shopifyMatch[1]; // Returns "#LD1429"
    }
    
    // Pattern 2: "Order 49016" or "Order 22343 copy" (WooCommerce/numeric)
    const numericMatch = metadata.match(/order\s+(\d+)(?:\s+copy)?/i);
    if (numericMatch && numericMatch[1]) {
      return numericMatch[1];
    }
    
    // Pattern 3: "Order 114-8383047-6661813" (Amazon format)
    const amazonMatch = metadata.match(/order\s+(\d+-\d+-\d+)/i);
    if (amazonMatch && amazonMatch[1]) {
      return amazonMatch[1];
    }
    
    // Fallback: extract any number
    const numberMatch = metadata.match(/\d+/);
    if (numberMatch) {
      return numberMatch[0];
    }
    return null;
  }
  
  // If metadata is an object
  if (typeof metadata === 'object' && metadata !== null) {
    const meta = metadata as { order_id?: string; order_number?: string };
    return meta.order_id || meta.order_number || null;
  }
  
  return null;
}

/**
 * Check if a Shippo transaction matches an order ID
 * Handles "copy" variants like "22343 copy"
 * Handles metadata as string (e.g., "Order 49016") or object
 */
function transactionMatchesOrderId(
  transaction: ShippoTransaction,
  orderId: string,
  orderNumber?: string
): boolean {
  const normalizedOrderId = normalizeOrderIdForMatching(orderId);
  const normalizedOrderNumber = orderNumber ? normalizeOrderIdForMatching(orderNumber) : null;
  
  // Extract order number from metadata (handles both string and object formats)
  const metadataOrderNumber = extractOrderNumberFromMetadata(transaction.metadata);
  
  if (metadataOrderNumber) {
    const normalizedMetadataNumber = normalizeOrderIdForMatching(metadataOrderNumber);
    
    // Match against order ID
    if (normalizedMetadataNumber === normalizedOrderId) {
      return true;
    }
    
    // Match against order number if provided
    if (normalizedOrderNumber && normalizedMetadataNumber === normalizedOrderNumber) {
      return true;
    }
    
    // Handle "copy" variants - check if base order number matches
    // e.g., "22343" matches "22343 copy"
    const baseMetadataNumber = normalizedMetadataNumber.replace(/\s*copy\s*/i, '');
    const baseOrderId = normalizedOrderId.replace(/\s*copy\s*/i, '');
    const baseOrderNumber = normalizedOrderNumber?.replace(/\s*copy\s*/i, '');
    
    if (baseMetadataNumber === baseOrderId) {
      return true;
    }
    if (baseOrderNumber && baseMetadataNumber === baseOrderNumber) {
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
  
  // Shippo API: Search transactions
  // Since metadata is stored as a string (e.g., "Order 49016"), we need to:
  // 1. Fetch recent transactions and filter by matching order numbers
  // 2. Try searching by metadata string if Shippo supports it
  
  let allTransactions: ShippoTransaction[] = [];
  
  // Strategy 1: Search by metadata string (e.g., "Order 49016")
  // Try both with and without "Order" prefix
  const searchPatterns = [
    `Order ${orderId}`,
    orderId,
    orderNumber ? `Order ${orderNumber}` : null,
    orderNumber || null,
  ].filter(Boolean) as string[];
  
  for (const pattern of searchPatterns) {
    try {
      await rateLimiter.wait();
      const url1 = new URL('https://api.goshippo.com/transactions/');
      // Shippo metadata search - try as string
      url1.searchParams.set('metadata', pattern);
      
      const response1 = await withRetry(
        async () => {
          const res = await fetch(url1.toString(), {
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
            return null; // Not found, try next pattern
          }
          
          return res;
        },
        2,
        1000,
        { platform: 'shippo' }
      );
      
      if (response1) {
        const data1 = await response1.json() as {
          results: ShippoTransaction[];
          next?: string;
        };
        // Filter to only matching transactions (handles "copy" variants)
        const matching = (data1.results || []).filter(t =>
          transactionMatchesOrderId(t, orderId, orderNumber)
        );
        allTransactions.push(...matching);
        if (matching.length > 0) {
          log.debug('Found transactions via metadata string search', { pattern, count: matching.length, totalReturned: data1.results?.length || 0 });
          break; // Found results, no need to try other patterns
        }
      }
    } catch (error) {
      log.debug('Search by metadata string failed', { pattern, error: error instanceof Error ? error.message : 'Unknown' });
    }
  }
  
  // Strategy 2: If no results, fetch recent transactions and match them
  // This is the primary method since Shippo metadata is stored as strings
  // Fetch multiple pages to increase chances of finding matches
  if (allTransactions.length === 0) {
    try {
      // Fetch up to 500 transactions across multiple pages
      const pagesToFetch = 5;
      const resultsPerPage = 100;
      
      for (let page = 1; page <= pagesToFetch; page++) {
        await rateLimiter.wait();
        const url3 = new URL('https://api.goshippo.com/transactions/');
        url3.searchParams.set('page', page.toString());
        url3.searchParams.set('results', resultsPerPage.toString());
        
        const response3 = await withRetry(
          async () => {
            const res = await fetch(url3.toString(), {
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
              return null;
            }
            
            return res;
          },
          2,
          1000,
          { platform: 'shippo' }
        );
        
        if (response3) {
          const data3 = await response3.json() as {
            results: ShippoTransaction[];
            next?: string;
          };
          // Filter to matching transactions
          const matching = (data3.results || []).filter(t =>
            transactionMatchesOrderId(t, orderId, orderNumber)
          );
          allTransactions.push(...matching);
          
          // If we found matches, we can stop fetching more pages
          if (matching.length > 0) {
            log.debug('Found transactions via recent transactions search', {
              orderId,
              found: matching.length,
              page,
              totalRecent: data3.results?.length || 0,
            });
            // Continue fetching to find all copies, but we found at least some
          }
          
          // If no more results or no next page, stop
          if (!data3.results || data3.results.length === 0 || !data3.next) {
            break;
          }
        }
      }
      
      if (allTransactions.length > 0) {
        log.debug('Found transactions across multiple pages', {
          orderId,
          totalFound: allTransactions.length,
        });
      }
    } catch (error) {
      log.debug('Recent transactions search failed', { error: error instanceof Error ? error.message : 'Unknown' });
    }
  }
  
  // Remove duplicates by object_id
  const uniqueTransactions = Array.from(
    new Map(allTransactions.map(t => [t.object_id, t])).values()
  );
  
  // Filter to only matching transactions (handles "copy" variants)
  let transactions = uniqueTransactions.filter(t => 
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
 * Fetch label_type from shipment object
 * Shippo stores label_type on the shipment, not the transaction
 */
async function fetchLabelTypeFromShipment(
  config: ShippoConfig,
  shipmentId: string,
  rateLimiter: RateLimiter
): Promise<'outbound' | 'return'> {
  try {
    await rateLimiter.wait();
    const shipmentUrl = `https://api.goshippo.com/shipments/${shipmentId}/`;
    const response = await withRetry(
      async () => {
        const res = await fetch(shipmentUrl, {
          headers: {
            'Authorization': `ShippoToken ${config.apiKey}`,
            'Content-Type': 'application/json',
          },
        });
        
        if (!res.ok) {
          return null;
        }
        
        return res;
      },
      2,
      1000,
      { platform: 'shippo' }
    );
    
    if (response) {
      const shipment = await response.json() as { label_type?: string };
      const labelType = shipment.label_type?.toLowerCase() || 'outbound';
      
      // Check if it's a return label
      if (labelType === 'return' || labelType.includes('return')) {
        return 'return';
      }
    }
  } catch (error) {
    // If we can't fetch, default to outbound
  }
  
  // Default to outbound if not found or error
  return 'outbound';
}

/**
 * Get actual shipping cost for an order
 * Returns separate costs and tracking numbers for outbound and return labels
 */
export async function getShippingCostForOrder(
  config: ShippoConfig,
  orderId: string,
  orderNumber?: string
): Promise<{ 
  outboundCost: number;
  returnCost: number;
  transactions: ShippoTransaction[]; 
  outboundTrackingNumbers: Array<{
    trackingNumber: string;
    carrier?: string;
    status?: string;
    shippoTransactionId?: string;
    labelType: 'outbound' | 'return';
  }>;
  returnTrackingNumbers: Array<{
    trackingNumber: string;
    carrier?: string;
    status?: string;
    shippoTransactionId?: string;
    labelType: 'outbound' | 'return';
  }>;
} | null> {
  const log = logger.child({ platform: 'shippo', orderId });
  const rateLimiter = new RateLimiter(SHIPPO_RATE_LIMIT);
  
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
    // Filter out cancelled, refunded, and other invalid statuses
    // Note: Copy labels are okay - we include all valid labels for the same order
    const excludedStatuses = [
      'CANCELLED', 
      'CANCELED', 
      'REFUNDED', 
      'REFUND', 
      'REFUNDPENDING', 
      'REFUND_PENDING',
      'REFUND PENDING',
      'ERROR', 
      'FAILED', 
      'REJECTED',
      'VOIDED',
      'VOID'
    ];
    const successfulTransactions = matchingTransactions.filter(
      t => {
        const status = (t.status || '').toUpperCase().trim();
        // Include only valid statuses
        const isValidStatus = status === 'SUCCESS' || status === 'QUEUED' || status === 'WAITING' || status === 'PURCHASED';
        // Explicitly exclude cancelled/refunded (including pending refunds)
        const isExcluded = excludedStatuses.some(excluded => status.includes(excluded));
        return isValidStatus && !isExcluded;
      }
    );
    
    // Log excluded transactions for debugging
    const excludedTransactions = matchingTransactions.filter(t => {
      const status = (t.status || '').toUpperCase().trim();
      return excludedStatuses.some(excluded => status.includes(excluded));
    });
    
    if (excludedTransactions.length > 0) {
      log.debug('Excluded cancelled/refunded transactions', {
        orderId,
        orderNumber,
        excludedCount: excludedTransactions.length,
        excludedStatuses: excludedTransactions.map(t => t.status),
      });
    }
    
    if (successfulTransactions.length === 0) {
      log.debug('No successful Shippo transactions for order (all may be cancelled/refunded)', { 
        orderId, 
        orderNumber,
        totalMatches: matchingTransactions.length,
        allStatuses: matchingTransactions.map(t => t.status),
      });
      return null;
    }
    
    // Fetch label_type for each transaction from its shipment
    // Also fetch rate amounts and determine if it's return or outbound
    const transactionsWithLabelType = await Promise.all(
      successfulTransactions.map(async (t) => {
        let labelType: 'outbound' | 'return' = 'outbound';
        let cost = 0;
        
        // Fetch label_type from shipment if available
        if (t.shipment) {
          labelType = await fetchLabelTypeFromShipment(config, t.shipment, rateLimiter);
        } else {
          // Fallback: check metadata for "return" keyword
          const metadata = t.metadata;
          if (typeof metadata === 'string' && metadata.toLowerCase().includes('return')) {
            labelType = 'return';
          }
        }
        
        // Fetch cost - prefer transaction's direct price fields, fallback to rate
        // Shippo transactions have total_price or price directly on the transaction
        if (t.total_price) {
          cost = parseFloat(t.total_price || '0');
        } else if (t.price) {
          cost = parseFloat(t.price || '0');
        } else if (t.rate && typeof t.rate === 'object' && 'amount' in t.rate) {
          // Rate object embedded in transaction
          cost = parseFloat(t.rate.amount || '0');
        } else if (t.rate && typeof t.rate === 'string') {
          // Rate is an ID, need to fetch it
          try {
            await rateLimiter.wait();
            const rateUrl = `https://api.goshippo.com/rates/${t.rate}/`;
            const rateResponse = await withRetry(
              async () => {
                const res = await fetch(rateUrl, {
                  headers: {
                    'Authorization': `ShippoToken ${config.apiKey}`,
                    'Content-Type': 'application/json',
                  },
                });
                
                if (!res.ok) {
                  return null;
                }
                
                return res;
              },
              2,
              1000,
              { platform: 'shippo' }
            );
            
            if (rateResponse) {
              const rateData = await rateResponse.json() as { amount: string };
              cost = parseFloat(rateData.amount || '0');
            }
          } catch (error) {
            log.debug('Failed to fetch rate', { 
              rateId: t.rate, 
              error: error instanceof Error ? error.message : 'Unknown' 
            });
          }
        }
        
        // Log if cost is still 0 after all attempts
        if (cost === 0) {
          log.debug('Transaction cost is 0 or not found', {
            transactionId: t.object_id,
            hasTotalPrice: !!t.total_price,
            hasPrice: !!t.price,
            hasRate: !!t.rate,
            rateType: typeof t.rate,
          });
        }
        
        return {
          ...t,
          label_type: labelType,
          cost,
        };
      })
    );
    
    // Separate outbound and return transactions
    const outboundTransactions = transactionsWithLabelType.filter(t => t.label_type === 'outbound');
    const returnTransactions = transactionsWithLabelType.filter(t => t.label_type === 'return');
    
    // Calculate separate costs
    const outboundCost = outboundTransactions.reduce((sum, t) => sum + t.cost, 0);
    const returnCost = returnTransactions.reduce((sum, t) => sum + t.cost, 0);
    
    // Extract tracking numbers separately
    const outboundTrackingNumbers = outboundTransactions
      .filter(t => t.tracking_number)
      .map(t => ({
        trackingNumber: t.tracking_number!,
        carrier: undefined,
        status: t.status || undefined,
        shippoTransactionId: t.object_id,
        labelType: 'outbound' as const,
      }));
    
    const returnTrackingNumbers = returnTransactions
      .filter(t => t.tracking_number)
      .map(t => ({
        trackingNumber: t.tracking_number!,
        carrier: undefined,
        status: t.status || undefined,
        shippoTransactionId: t.object_id,
        labelType: 'return' as const,
      }));
    
    // Remove duplicates by tracking number
    const uniqueOutboundTracking = Array.from(
      new Map(outboundTrackingNumbers.map(tn => [tn.trackingNumber, tn])).values()
    );
    const uniqueReturnTracking = Array.from(
      new Map(returnTrackingNumbers.map(tn => [tn.trackingNumber, tn])).values()
    );
    
    log.info('Calculated shipping costs', { 
      orderId, 
      orderNumber,
      outboundCost,
      returnCost,
      outboundTransactionCount: outboundTransactions.length,
      returnTransactionCount: returnTransactions.length,
      totalMatches: matchingTransactions.length,
      outboundTrackingCount: uniqueOutboundTracking.length,
      returnTrackingCount: uniqueReturnTracking.length,
    });
    
    return {
      outboundCost,
      returnCost,
      transactions: successfulTransactions,
      outboundTrackingNumbers: uniqueOutboundTracking,
      returnTrackingNumbers: uniqueReturnTracking,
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

