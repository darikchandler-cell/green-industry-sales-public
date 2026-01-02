/**
 * Shippo Cost Backfill from API
 * 
 * Queries Shippo API directly for transactions by date range
 * and matches them to orders in the database.
 * 
 * This is more efficient than searching for each order individually.
 * 
 * Usage:
 *   npm run sync:shippo:from-api -- --years 3
 *   npm run sync:shippo:from-api -- --years 1 --chunk-days 30
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { loadConfig, getShippoConfig } from '../config.js';
import { initDatabase, query, updateOrderShippingCost, getShippoCredentialForStore } from '../db.js';
import { logger } from '../utils/logger.js';
import { sleep } from '../utils/rateLimiter.js';
import { decryptCredentials } from '../utils/encryption.js';
import { safeParseFloat, safeParseInt } from '../utils/safeNumberParsing.js';
import { fetchShippoTransactionsByDateRange, extractOrderNumberFromShippoTransaction } from '../sources/shippoTransactions.js';
import type { ShippoTransaction, ShippoConfig } from '../sources/shippo.js';
import { RateLimiter, withRetry } from '../utils/rateLimiter.js';
import fetch from 'node-fetch';

interface OrderMatch {
  order_id: number;
  store_id: number;
  external_order_id: string | null;
  order_number: string | null;
  total_shipping: number | null;
}

interface ChunkResult {
  chunkStart: Date;
  chunkEnd: Date;
  transactionsFetched: number;
  ordersMatched: number;
  ordersUpdated: number;
  errors: number;
  durationSeconds: number;
}

interface BackfillResult {
  startTime: Date;
  endTime: Date;
  totalDurationMinutes: number;
  chunks: ChunkResult[];
  totalTransactionsFetched: number;
  totalOrdersMatched: number;
  totalOrdersUpdated: number;
  totalErrors: number;
  chunksProcessed: number;
  chunksFailed: number;
}

/**
 * Normalize order ID for matching (handles "copy" variants)
 */
function normalizeOrderIdForMatching(orderId: string | null | undefined): string {
  if (!orderId) return '';
  return orderId
    .toLowerCase()
    .replace(/\s+copy\s*/g, '')
    .replace(/\s+/g, '')
    .trim();
}

/**
 * Match Shippo transactions to orders in database
 */
async function matchTransactionsToOrders(
  transactions: ShippoTransaction[],
  dateRange: { from: Date; to: Date }
): Promise<Map<string, { transaction: ShippoTransaction; order: OrderMatch }>> {
  const log = logger.child({ operation: 'match_transactions_to_orders' });
  
  // Extract order numbers from transactions
  // Store both normalized and numeric versions for flexible matching
  const transactionOrderNumbers = new Map<string, ShippoTransaction[]>();
  
  for (const transaction of transactions) {
    const orderNumber = extractOrderNumberFromShippoTransaction(transaction);
    if (orderNumber) {
      const normalized = normalizeOrderIdForMatching(orderNumber);
      // Extract numeric part for matching
      const numericMatch = normalized.match(/\d+/);
      const numericValue = numericMatch ? numericMatch[0] : normalized;
      
      // Store under both normalized and numeric keys
      const keysToStore = [normalized];
      if (numericValue !== normalized && numericValue.length > 0) {
        keysToStore.push(numericValue);
      }
      
      for (const key of keysToStore) {
        if (!transactionOrderNumbers.has(key)) {
          transactionOrderNumbers.set(key, []);
        }
        transactionOrderNumbers.get(key)!.push(transaction);
      }
    }
  }
  
  log.info('Extracted order numbers from transactions', {
    uniqueOrderNumbers: transactionOrderNumbers.size,
    totalTransactions: transactions.length,
  });
  
  // Fetch orders from database that match these order numbers
  const orderNumbers = Array.from(transactionOrderNumbers.keys());
  if (orderNumbers.length === 0) {
    return new Map();
  }
  
  // Extract numeric parts from order numbers for direct matching
  // Shippo metadata like "Order 49221" extracts to "49221"
  const numericOrderNumbers = orderNumbers
    .map(n => {
      // Extract just the numeric part (remove "Order ", "#", etc.)
      const numericMatch = n.match(/\d+/);
      return numericMatch ? numericMatch[0] : n;
    })
    .filter(n => n.length > 0);
  
  // Also include the full normalized strings (for Shopify orders with # prefix)
  const normalizedOrderNumbers = orderNumbers.map(n => normalizeOrderIdForMatching(n));
  const allSearchTerms = [...new Set([...normalizedOrderNumbers, ...numericOrderNumbers])];
  
  if (allSearchTerms.length === 0) {
    return new Map();
  }
  
  log.debug('Searching for orders', {
    searchTermsCount: allSearchTerms.length,
    sampleTerms: allSearchTerms.slice(0, 5),
    dateRange: {
      from: dateRange.from.toISOString().split('T')[0],
      to: dateRange.to.toISOString().split('T')[0],
    },
  });
  
  // Query orders - match by order number ONLY, no date filtering
  // Shippo transaction dates (object_created) don't correlate with order placed_at dates
  // A transaction created in Dec 2022 might be for an order placed in Dec 2024
  // So we match purely by order number without date restrictions
  const orders = await query<OrderMatch>(`
    SELECT 
      id as order_id,
      store_id,
      external_order_id,
      order_number,
      total_shipping
    FROM orders
    WHERE (
      -- Direct text match (most reliable)
      external_order_id::text = ANY($1::text[])
      OR order_number::text = ANY($1::text[])
      -- Normalized string match (for Shopify orders with # prefix)
      OR LOWER(REPLACE(REPLACE(COALESCE(external_order_id, ''), ' ', ''), 'copy', '')) = ANY($2::text[])
      OR LOWER(REPLACE(REPLACE(COALESCE(order_number, ''), ' ', ''), 'copy', '')) = ANY($2::text[])
    )
    AND shipping_cost_actual IS NULL
    AND total_shipping IS NOT NULL
    AND total_shipping > 0
  `, [
    numericOrderNumbers, // Direct numeric match first (most common case)
    normalizedOrderNumbers.map(t => t.toLowerCase()), // Normalized match for edge cases
  ]);
  
  log.info('Found matching orders in database', {
    ordersFound: orders.length,
    orderNumbersSearched: orderNumbers.length,
    sampleOrderNumbers: orders.slice(0, 5).map(o => o.external_order_id || o.order_number),
  });
  
  // Match transactions to orders
  const matches = new Map<string, { transaction: ShippoTransaction; order: OrderMatch }>();
  let debugMatches = 0;
  let debugNoMatches = 0;
  
  for (const order of orders) {
    // Handle null values - use order_number as primary if external_order_id is null
    const primaryOrderId = order.external_order_id || order.order_number;
    if (!primaryOrderId) {
      log.debug('Order has no order identifier', { orderId: order.order_id });
      continue;
    }
    
    const normalizedExternalId = normalizeOrderIdForMatching(order.external_order_id);
    const normalizedOrderNumber = order.order_number 
      ? normalizeOrderIdForMatching(order.order_number)
      : null;
    
    // Use the primary order ID for matching
    const normalizedPrimary = normalizeOrderIdForMatching(primaryOrderId);
    
    // Extract numeric values for matching
    const numericExternalId = normalizedExternalId.match(/\d+/)?.[0] || normalizedExternalId;
    const numericOrderNumber = normalizedOrderNumber?.match(/\d+/)?.[0] || normalizedOrderNumber;
    const numericPrimary = normalizedPrimary.match(/\d+/)?.[0] || normalizedPrimary;
    
    // Try to find matching transaction - check primary ID first, then fallbacks
    let matchingTransactions = transactionOrderNumbers.get(normalizedPrimary) ||
      transactionOrderNumbers.get(normalizedExternalId) ||
      (normalizedOrderNumber ? transactionOrderNumbers.get(normalizedOrderNumber) : null);
    
    // If no match, try numeric matching
    if (!matchingTransactions || matchingTransactions.length === 0) {
      matchingTransactions = transactionOrderNumbers.get(numericPrimary) ||
        transactionOrderNumbers.get(numericExternalId) ||
        (numericOrderNumber ? transactionOrderNumbers.get(numericOrderNumber) : null);
    }
    
    // Also check all transaction order numbers to see if any match
    if (!matchingTransactions || matchingTransactions.length === 0) {
      for (const [transOrderNum, transList] of transactionOrderNumbers.entries()) {
        const transNumeric = transOrderNum.match(/\d+/)?.[0] || transOrderNum;
        if (transNumeric === numericPrimary || 
            transNumeric === numericExternalId || 
            (numericOrderNumber && transNumeric === numericOrderNumber)) {
          matchingTransactions = transList;
          break;
        }
      }
    }
    
    if (matchingTransactions && matchingTransactions.length > 0) {
      // Use the first matching transaction (or we could sum all)
      const transaction = matchingTransactions[0];
      const matchKey = `${order.order_id}-${transaction.object_id}`;
      matches.set(matchKey, { transaction, order });
      debugMatches++;
      
      // Log first few matches for debugging
      if (debugMatches <= 3) {
        log.debug('Match found', {
          orderId: order.order_id,
          externalOrderId: order.external_order_id,
          orderNumber: order.order_number,
          transactionId: transaction.object_id,
          transactionMetadata: transaction.metadata,
        });
      }
    } else {
      debugNoMatches++;
      // Log first few non-matches for debugging
      if (debugNoMatches <= 3) {
        log.debug('No match found for order', {
          orderId: order.order_id,
          externalOrderId: order.external_order_id,
          orderNumber: order.order_number,
          normalizedPrimary,
          numericPrimary,
          hasInMap: transactionOrderNumbers.has(normalizedPrimary) || transactionOrderNumbers.has(numericPrimary),
        });
      }
    }
  }
  
  log.debug('Matching summary', {
    totalOrders: orders.length,
    matchesFound: debugMatches,
    noMatches: debugNoMatches,
    transactionMapSize: transactionOrderNumbers.size,
    sampleMapKeys: Array.from(transactionOrderNumbers.keys()).slice(0, 10),
  });
  
  log.info('Matched transactions to orders', {
    matches: matches.size,
    orders: orders.length,
    transactions: transactions.length,
  });
  
  return matches;
}

/**
 * Process a date chunk: fetch transactions and update orders
 */
async function processChunk(
  chunk: { from: Date; to: Date },
  shippoConfig: { config: any; credentialId: number | null },
  storeId?: number
): Promise<ChunkResult> {
  const log = logger.child({ operation: 'process_chunk', chunkStart: chunk.from, chunkEnd: chunk.to });
  const startTime = Date.now();
  
  let transactionsFetched = 0;
  let ordersMatched = 0;
  let ordersUpdated = 0;
  let errors = 0;
  
  try {
    // Fetch transactions from Shippo API
    const transactions = await fetchShippoTransactionsByDateRange(
      shippoConfig.config,
      chunk.from,
      chunk.to
    );
    
    transactionsFetched = transactions.length;
    
    if (transactions.length === 0) {
      log.info('No transactions found for chunk');
      return {
        chunkStart: chunk.from,
        chunkEnd: chunk.to,
        transactionsFetched: 0,
        ordersMatched: 0,
        ordersUpdated: 0,
        errors: 0,
        durationSeconds: (Date.now() - startTime) / 1000,
      };
    }
    
    // Match transactions to orders
    const matches = await matchTransactionsToOrders(transactions, chunk);
    ordersMatched = matches.size;
    
    if (matches.size === 0) {
      log.info('No orders matched for transactions');
      return {
        chunkStart: chunk.from,
        chunkEnd: chunk.to,
        transactionsFetched,
        ordersMatched: 0,
        ordersUpdated: 0,
        errors: 0,
        durationSeconds: (Date.now() - startTime) / 1000,
      };
    }
    
    // Process each match and update order
    for (const [matchKey, match] of matches.entries()) {
      try {
        const { transaction, order } = match;
        
        // Extract shipping cost directly from the matched transaction
        // Fetch rate details if rate is just an ID
        let outboundCost = 0;
        const rateLimiter = new RateLimiter(2);
        let costSource = 'none';
        
        // Try to get cost from transaction fields first
        if (transaction.total_price) {
          outboundCost = parseFloat(transaction.total_price) || 0;
          costSource = 'total_price';
        } else if (transaction.price) {
          outboundCost = parseFloat(transaction.price) || 0;
          costSource = 'price';
        } else if (transaction.rate && typeof transaction.rate === 'object' && 'amount' in transaction.rate) {
          // Rate object embedded in transaction
          outboundCost = parseFloat(transaction.rate.amount || '0');
          costSource = 'rate.amount';
        } else if (transaction.rate && typeof transaction.rate === 'string') {
          // Rate is an ID, need to fetch it
          costSource = 'rate_id';
          try {
            await rateLimiter.wait();
            const rateUrl = `https://api.goshippo.com/rates/${transaction.rate}/`;
            const rateResponse = await withRetry(
              async () => {
                const res = await fetch(rateUrl, {
                  headers: {
                    'Authorization': `ShippoToken ${shippoConfig.config.apiKey}`,
                    'Content-Type': 'application/json',
                  },
                });
                
                if (!res.ok) {
                  const errorText = await res.text().catch(() => '');
                  log.debug('Rate fetch failed', {
                    rateId: transaction.rate,
                    status: res.status,
                    error: errorText.substring(0, 100),
                  });
                  return null;
                }
                
                return res;
              },
              3, // Increase retries
              2000, // Longer delay
              { platform: 'shippo' }
            );
            
            if (rateResponse) {
              const rateData = await rateResponse.json() as { amount: string; currency?: string };
              outboundCost = parseFloat(rateData.amount || '0');
              if (outboundCost > 0) {
                costSource = 'rate_fetched';
              }
            } else {
              log.debug('Rate fetch returned null', {
                rateId: transaction.rate,
                transactionId: transaction.object_id,
              });
            }
          } catch (error) {
            log.debug('Failed to fetch rate', { 
              rateId: transaction.rate,
              transactionId: transaction.object_id,
              error: error instanceof Error ? error.message : 'Unknown' 
            });
          }
        }
        
        // Log first few transactions to understand structure
        if (ordersUpdated < 5 && outboundCost === 0) {
          log.debug('Transaction cost extraction details', {
            transactionId: transaction.object_id,
            hasTotalPrice: !!transaction.total_price,
            hasPrice: !!transaction.price,
            hasRate: !!transaction.rate,
            rateType: typeof transaction.rate,
            rateValue: typeof transaction.rate === 'string' ? transaction.rate.substring(0, 50) : (transaction.rate ? 'object' : 'null'),
            costSource,
            extractedCost: outboundCost,
          });
        }
        
        // Only update if we found a valid cost
        if (outboundCost > 0) {
          const customerPaid = order.total_shipping || 0;
          const shippingProfit = customerPaid > outboundCost
            ? customerPaid - outboundCost
            : 0;
          
          // Extract tracking number if available (format as expected by updateOrderShippingCost)
          const trackingNumbers = transaction.tracking_number && transaction.tracking_number.trim()
            ? [{ trackingNumber: transaction.tracking_number.trim() }]
            : null;
          
          await updateOrderShippingCost(
            order.order_id,
            outboundCost,
            shippingProfit,
            shippoConfig.credentialId,
            trackingNumbers,
            null // Return cost - would need to match return transactions separately
          );
          
          ordersUpdated++;
          
          // Log first few successful updates
          if (ordersUpdated <= 5) {
            log.debug('Successfully updated order with cost', {
              orderId: order.order_id,
              transactionId: transaction.object_id,
              costSource,
              outboundCost,
              customerPaid: order.total_shipping,
            });
          }
        } else {
          // Only log occasionally to avoid spam
          if (ordersMatched % 100 === 0) {
            log.debug('Transaction has no valid cost', {
              orderId: order.order_id,
              transactionId: transaction.object_id,
              hasTotalPrice: !!transaction.total_price,
              hasPrice: !!transaction.price,
              hasRate: !!transaction.rate,
              rateType: typeof transaction.rate,
              costSource,
            });
          }
        }
      } catch (error) {
        errors++;
        const orderInfo = match ? {
          orderId: match.order.order_id,
          externalOrderId: match.order.external_order_id,
          orderNumber: match.order.order_number,
        } : { error: 'Order info not available' };
        log.error('Failed to update order', error as Error, orderInfo);
      }
      
      // Small delay between order updates
      await sleep(100);
    }
    
  } catch (error) {
    log.error('Failed to process chunk', error as Error);
    errors++;
  }
  
  return {
    chunkStart: chunk.from,
    chunkEnd: chunk.to,
    transactionsFetched,
    ordersMatched,
    ordersUpdated,
    errors,
    durationSeconds: (Date.now() - startTime) / 1000,
  };
}

/**
 * Backfill Shippo costs by querying API directly
 */
async function backfillShippoCostsFromAPI(
  years: number = 3,
  chunkDays: number = 30
): Promise<BackfillResult> {
  const log = logger.child({ operation: 'shippo_api_backfill', years, chunkDays });
  const startTime = new Date();
  
  const endDate = new Date();
  const startDate = new Date();
  startDate.setFullYear(startDate.getFullYear() - years);
  
  log.info('Starting Shippo cost backfill from API', {
    years,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    chunkDays,
  });
  
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  // Get Shippo config (try global first, then store-specific)
  let shippoConfig: ShippoConfig | null = getShippoConfig(config);
  let credentialId: number | null = null;
  
  if (!shippoConfig) {
    // Try to get from database credentials
    const shippoCredentials = await query<{ id: number; encrypted_data: string }>(
      `SELECT id, encrypted_data FROM credentials WHERE provider_type = 'shippo' AND is_active = true LIMIT 1`
    );
    
    if (shippoCredentials.length === 0) {
      throw new Error('No Shippo credentials found. Please configure SHIPPO_API_KEY or add Shippo credentials in the database.');
    }
    
    // Decrypt the credential
    const credential = shippoCredentials[0];
    credentialId = credential.id;
    const decrypted = await decryptCredentials(credential.encrypted_data);
    const apiKey = decrypted.apiKey as string;
    
    if (!apiKey) {
      throw new Error('Shippo credential missing API key');
    }
    
    shippoConfig = { apiKey };
    log.info('Loaded Shippo credential from database', { credentialId });
  }
  
  console.log('');
  console.log('==========================================');
  console.log('  Shippo Cost Backfill from API');
  console.log('==========================================');
  console.log(`  Period: ${years} year(s)`);
  console.log(`  From: ${startDate.toISOString().split('T')[0]}`);
  console.log(`  To: ${endDate.toISOString().split('T')[0]}`);
  console.log(`  Chunk Size: ${chunkDays} days`);
  console.log('==========================================');
  console.log('');
  
  // Generate date chunks
  const chunks: Array<{ from: Date; to: Date }> = [];
  let currentDate = new Date(startDate);
  
  while (currentDate < endDate) {
    const chunkEnd = new Date(currentDate);
    chunkEnd.setDate(chunkEnd.getDate() + chunkDays);
    if (chunkEnd > endDate) {
      chunkEnd.setTime(endDate.getTime());
    }
    
    chunks.push({
      from: new Date(currentDate),
      to: new Date(chunkEnd),
    });
    
    currentDate = new Date(chunkEnd);
    currentDate.setDate(currentDate.getDate() + 1);
  }
  
  console.log(`📅 Generated ${chunks.length} date chunks\n`);
  
  const results: ChunkResult[] = [];
  let totalTransactionsFetched = 0;
  let totalOrdersMatched = 0;
  let totalOrdersUpdated = 0;
  let totalErrors = 0;
  let chunksProcessed = 0;
  let chunksFailed = 0;
  
  const shippoConfigObj = {
    config: shippoConfig!,
    credentialId: credentialId,
  };
  
  // Process each chunk with retry logic
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    
    console.log(`[${i + 1}/${chunks.length}] Processing ${chunk.from.toISOString().split('T')[0]} to ${chunk.to.toISOString().split('T')[0]}`);
    
    let chunkSuccess = false;
    let chunkAttempt = 0;
    const maxChunkRetries = 3;
    let chunkResult: ChunkResult | null = null;
    
    while (!chunkSuccess && chunkAttempt < maxChunkRetries) {
      chunkAttempt++;
      
      if (chunkAttempt > 1) {
        console.log(`   🔄 Retry attempt ${chunkAttempt}/${maxChunkRetries}...`);
        await sleep(2000 * chunkAttempt);
      }
      
      try {
        chunkResult = await processChunk(chunk, shippoConfigObj);
        
        totalTransactionsFetched += chunkResult.transactionsFetched;
        totalOrdersMatched += chunkResult.ordersMatched;
        totalOrdersUpdated += chunkResult.ordersUpdated;
        totalErrors += chunkResult.errors;
        chunksProcessed++;
        chunkSuccess = true;
        
        results.push(chunkResult);
        
        console.log(`   ✅ Transactions: ${chunkResult.transactionsFetched}, Matched: ${chunkResult.ordersMatched}, Updated: ${chunkResult.ordersUpdated}, Errors: ${chunkResult.errors} (${Math.round(chunkResult.durationSeconds)}s)`);
        
        if (i < chunks.length - 1) {
          await sleep(1000);
        }
        
      } catch (error) {
        log.error(`Chunk ${i + 1} attempt ${chunkAttempt} failed`, error as Error);
        
        if (chunkAttempt < maxChunkRetries) {
          const retryDelay = Math.min(5000 * Math.pow(2, chunkAttempt - 1), 30000);
          console.log(`   ⚠️  Attempt ${chunkAttempt} failed, retrying in ${retryDelay}ms...`);
          await sleep(retryDelay);
        } else {
          chunksFailed++;
          totalErrors++;
          console.log(`   ❌ Chunk failed after ${maxChunkRetries} attempts`);
          
          if (chunkResult) {
            results.push(chunkResult);
          } else {
            results.push({
              chunkStart: chunk.from,
              chunkEnd: chunk.to,
              transactionsFetched: 0,
              ordersMatched: 0,
              ordersUpdated: 0,
              errors: 1,
              durationSeconds: 0,
            });
          }
          
          if (i < chunks.length - 1) {
            await sleep(10000);
          }
        }
      }
    }
    
    console.log('');
  }
  
  const endTime = new Date();
  const totalDurationMinutes = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
  
  const result: BackfillResult = {
    startTime,
    endTime,
    totalDurationMinutes,
    chunks: results,
    totalTransactionsFetched,
    totalOrdersMatched,
    totalOrdersUpdated,
    totalErrors,
    chunksProcessed,
    chunksFailed,
  };
  
  log.info('Shippo cost backfill from API completed', {
    totalDurationMinutes: Math.round(result.totalDurationMinutes * 10) / 10,
    totalTransactionsFetched,
    totalOrdersMatched,
    totalOrdersUpdated,
    totalErrors,
    chunksProcessed,
    chunksFailed,
  });
  
  return result;
}

function printSummary(result: BackfillResult): void {
  console.log('==========================================');
  console.log('  SHIPPO COST BACKFILL FROM API COMPLETE');
  console.log('==========================================');
  console.log('');
  console.log('📊 Summary:');
  console.log(`   Duration: ${Math.round(result.totalDurationMinutes * 10) / 10} minutes`);
  console.log(`   Chunks: ${result.chunks.length} processed (${result.chunksProcessed} succeeded, ${result.chunksFailed} failed)`);
  console.log(`   Transactions Fetched: ${result.totalTransactionsFetched.toLocaleString()}`);
  console.log(`   Orders Matched: ${result.totalOrdersMatched.toLocaleString()}`);
  console.log(`   Orders Updated: ${result.totalOrdersUpdated.toLocaleString()}`);
  console.log(`   Errors: ${result.totalErrors}`);
  console.log('');
  
  if (result.chunksFailed > 0) {
    console.log('⚠️  Some chunks failed. Check logs for details.');
  }
  
  console.log('==========================================');
}

async function main() {
  const args = process.argv.slice(2);
  
  let years: number = 3;
  let chunkDays: number = 30;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--years' && args[i + 1]) {
      const parsed = safeParseFloat(args[i + 1], 3);
      if (parsed <= 0) {
        console.error(`Invalid --years value: ${args[i + 1]}. Must be a positive number.`);
        process.exit(1);
      }
      years = parsed;
      i++;
    } else if (args[i] === '--chunk-days' && args[i + 1]) {
      const parsed = safeParseInt(args[i + 1], 30);
      if (parsed <= 0) {
        console.error(`Invalid --chunk-days value: ${args[i + 1]}. Must be a positive integer.`);
        process.exit(1);
      }
      chunkDays = parsed;
      i++;
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log('Usage: npm run sync:shippo:from-api -- [options]');
      console.log('');
      console.log('Options:');
      console.log('  --years <n>       Number of years to backfill (default: 3)');
      console.log('  --chunk-days <n> Days per chunk (default: 30)');
      console.log('  --help, -h       Show this help');
      console.log('');
      console.log('Examples:');
      console.log('  npm run sync:shippo:from-api                    # Backfill 3 years');
      console.log('  npm run sync:shippo:from-api -- --years 1        # Backfill 1 year');
      console.log('  npm run sync:shippo:from-api -- --chunk-days 7  # Use 7-day chunks');
      process.exit(0);
    }
  }
  
  try {
    const result = await backfillShippoCostsFromAPI(years, chunkDays);
    printSummary(result);
    
    if (result.chunksFailed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (error) {
    console.error('');
    console.error('❌ Shippo cost backfill failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

main();

