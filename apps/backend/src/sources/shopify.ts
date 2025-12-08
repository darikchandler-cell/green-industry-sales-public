/**
 * Shopify Integration
 * 
 * Fetches orders from Shopify stores via Admin API (REST).
 * Extracts all essential sales data: order ID, date, customer, location, items with titles/quantities.
 */

import fetch from 'node-fetch';
import { logger } from '../utils/logger.js';
import type { StoreShopifyConfig } from '../config.js';
import type { Order, OrderItem } from '../models.js';
import { normalizeShopifyStatus } from '../utils/statusNormalization.js';
import { normalizeCountry, normalizeState } from '../utils/geographic.js';

export interface ShopifyOrder {
  id: number;
  name: string;
  email: string;
  created_at: string;
  updated_at: string;
  financial_status: string;
  fulfillment_status: string | null;
  currency: string;
  total_price: string;
  total_tax: string;
  total_shipping_price_set: {
    shop_money: {
      amount: string;
    };
  };
  total_discounts: string;
  customer: {
    first_name: string;
    last_name: string;
    email: string;
    phone?: string;
  } | null;
  billing_address?: {
    phone?: string;
  } | null;
  shipping_address: {
    country: string;
    province: string;
    city: string;
    zip: string;
    phone?: string;
  } | null;
  line_items: Array<{
    id: number;
    title: string;
    sku: string;
    quantity: number;
    price: string;
    subtotal_price: string;
    total_discount: string;
  }>;
}

// Status normalization is now handled by normalizeShopifyStatus utility

async function fetchShopifyPage(
  store: StoreShopifyConfig,
  endpoint: string,
  pageInfo?: string,
  since?: Date,
  until?: Date
): Promise<{ orders: ShopifyOrder[]; nextPageInfo?: string }> {
  // Ensure shop domain doesn't already have .myshopify.com
  let shopDomain = store.shop;
  if (shopDomain.includes('.myshopify.com')) {
    shopDomain = shopDomain.replace('.myshopify.com', '');
  }
  const url = new URL(`https://${shopDomain}.myshopify.com/admin/api/2024-01/${endpoint}.json`);
  
  if (pageInfo) {
    url.searchParams.set('page_info', pageInfo);
  } else {
    url.searchParams.set('limit', '250');
    // IMPORTANT: By default Shopify only returns open orders
    // We need status=any to get ALL orders including fulfilled, cancelled, etc.
    url.searchParams.set('status', 'any');
    if (since) {
      url.searchParams.set('created_at_min', since.toISOString());
    }
    if (until) {
      url.searchParams.set('created_at_max', until.toISOString());
    }
  }
  
  const response = await fetch(url.toString(), {
    headers: {
      'X-Shopify-Access-Token': store.accessToken,
      'Content-Type': 'application/json',
    },
  });
  
  // Check for rate limiting
  if (response.status === 429) {
    const retryAfter = response.headers.get('Retry-After');
    const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 2000; // Default 2 seconds
    throw new Error(`Rate limit exceeded. Retry after ${waitTime}ms`);
  }
  
  // Check rate limit headers
  const callLimit = response.headers.get('X-Shopify-Shop-Api-Call-Limit');
  if (callLimit) {
    const [used, limit] = callLimit.split('/').map(Number);
    if (used && limit && used / limit > 0.9) {
      // Approaching limit, slow down
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Shopify API error (${response.status}): ${errorText}`
    );
  }
  
  const data = await response.json() as { orders: ShopifyOrder[] };
  const nextPageInfo = response.headers.get('link')?.match(/<[^>]*page_info=([^>]+)>; rel="next"/)?.[1];
  
  return {
    orders: data.orders,
    nextPageInfo: nextPageInfo || undefined,
  };
}

export async function fetchOrders(
  store: StoreShopifyConfig,
  since?: Date,
  until?: Date
): Promise<Array<{ order: Order; items: OrderItem[] }>> {
  const log = logger.child({ store: store.code, platform: 'shopify' });
  log.info('Fetching Shopify orders', { 
    since: since?.toISOString(),
    until: until?.toISOString(),
  });
  
  const allOrders: ShopifyOrder[] = [];
  let pageInfo: string | undefined = undefined;
  let hasMore = true;
  
  while (hasMore) {
    try {
      const result = await fetchShopifyPage(store, 'orders', pageInfo, since, until);
      
      if (result.orders.length === 0) {
        hasMore = false;
      } else {
        allOrders.push(...result.orders);
        pageInfo = result.nextPageInfo;
        hasMore = !!pageInfo;
      }
    } catch (error) {
      log.error('Failed to fetch Shopify orders page', error as Error, { pageInfo });
      throw error;
    }
  }
  
  log.info(`Fetched ${allOrders.length} Shopify orders`);
  
  // Transform to our data model
  return allOrders.map(shopifyOrder => {
    const placedAt = new Date(shopifyOrder.created_at);
    const updatedAt = new Date(shopifyOrder.updated_at);
    
    const customerName = shopifyOrder.customer
      ? `${shopifyOrder.customer.first_name || ''} ${shopifyOrder.customer.last_name || ''}`.trim() || null
      : null;
    
    const order: Order = {
      id: 0,
      storeId: 0,
      customerId: null, // Will be set during sync
      externalOrderId: shopifyOrder.id.toString(),
      orderNumber: shopifyOrder.name,
      status: normalizeShopifyStatus(shopifyOrder.financial_status, shopifyOrder.fulfillment_status),
      placedAt,
      updatedAt,
      currency: shopifyOrder.currency || null,
      totalGross: parseFloat(shopifyOrder.total_price) || null,
      totalTax: parseFloat(shopifyOrder.total_tax) || null,
      totalShipping: parseFloat(shopifyOrder.total_shipping_price_set?.shop_money?.amount || '0') || null,
      totalDiscount: parseFloat(shopifyOrder.total_discounts) || null,
      shippingCostActual: null, // Will be set by Shippo sync
      shippingProfit: null, // Will be set by Shippo sync
      platformFee: null, // Not applicable for Shopify
      paymentProcessingFee: null, // Will be calculated during sync (2.9% + $0.30)
      totalCogs: null, // Will be calculated during margin backfill
      netMargin: null, // Will be calculated during margin backfill
      customerEmail: shopifyOrder.customer?.email || shopifyOrder.email || null,
      customerName,
      customerPhone: shopifyOrder.customer?.phone || shopifyOrder.billing_address?.phone || shopifyOrder.shipping_address?.phone || null,
      shippingCountry: normalizeCountry(shopifyOrder.shipping_address?.country) || null,
      shippingState: normalizeState(shopifyOrder.shipping_address?.province, normalizeCountry(shopifyOrder.shipping_address?.country)) || null,
      shippingCity: shopifyOrder.shipping_address?.city || null,
      shippingPostcode: shopifyOrder.shipping_address?.zip || null,
      createdAt: new Date(),
      updatedRowAt: new Date(),
    };
    
    const items: OrderItem[] = shopifyOrder.line_items.map(shopifyItem => ({
      id: 0,
      orderId: 0,
      rawSku: shopifyItem.sku || '',
      normalizedSku: '',
      title: shopifyItem.title || null,
      quantity: shopifyItem.quantity || 0,
      pricePerUnit: parseFloat(shopifyItem.price) || 0,
      lineSubtotal: parseFloat(shopifyItem.subtotal_price) || null,
      lineTotal: parseFloat(shopifyItem.subtotal_price) - parseFloat(shopifyItem.total_discount || '0') || null,
      cogsPerUnit: null, // Will be calculated during sync
      lineCogs: null, // Will be calculated during sync
      lineProfit: null, // Will be calculated during sync
      createdAt: new Date(),
    }));
    
    return { order, items };
  });
}

// ============================================================================
// Transaction Fees API
// ============================================================================

export interface ShopifyTransactionFee {
  amount: string;
  currency: string;
  type: string; // 'shopify_payments_processing', 'shopify_payments_fx', etc.
  rate?: string;
  flat_fee?: string;
}

export interface ShopifyTransaction {
  id: number;
  order_id: number;
  kind: string; // 'sale', 'capture', 'refund', 'authorization'
  status: string; // 'success', 'pending', 'failure', 'error'
  amount: string;
  currency: string;
  fees?: ShopifyTransactionFee[];
  processed_at: string;
  gateway: string;
}

/**
 * Fetch transactions (with fees) for a specific order
 * Available since Shopify API version 2021-01
 */
export async function fetchOrderTransactions(
  store: StoreShopifyConfig,
  orderId: string
): Promise<ShopifyTransaction[]> {
  const log = logger.child({ store: store.code, operation: 'fetchOrderTransactions', orderId });

  let shopDomain = store.shop;
  if (shopDomain.includes('.myshopify.com')) {
    shopDomain = shopDomain.replace('.myshopify.com', '');
  }
  
  const url = `https://${shopDomain}.myshopify.com/admin/api/2024-01/orders/${orderId}/transactions.json`;
  
  const response = await fetch(url, {
    headers: {
      'X-Shopify-Access-Token': store.accessToken,
      'Content-Type': 'application/json',
    },
  });

  // Check rate limit headers and slow down if needed
  const callLimit = response.headers.get('X-Shopify-Shop-Api-Call-Limit');
  if (callLimit) {
    const [used, limit] = callLimit.split('/').map(Number);
    if (used && limit && used / limit > 0.9) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  
  if (response.status === 429) {
    const retryAfter = response.headers.get('Retry-After');
    const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 2000;
    log.warn(`Rate limited, waiting ${waitTime}ms`);
    await new Promise(resolve => setTimeout(resolve, waitTime));
    // Retry once
    return fetchOrderTransactions(store, orderId);
  }
  
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to fetch transactions for order ${orderId}: ${response.status} - ${errorText}`);
  }
  
  const data = await response.json() as { transactions: ShopifyTransaction[] };
  return data.transactions || [];
}

/**
 * Calculate total payment processing fees from order transactions
 * Only counts fees from successful 'sale' or 'capture' transactions (not authorizations or refunds)
 */
export function calculateTransactionFees(transactions: ShopifyTransaction[]): {
  totalFees: number;
  processingFee: number;
  fxFee: number;
  feeBreakdown: Array<{ type: string; amount: number }>;
} {
  let totalFees = 0;
  let processingFee = 0;
  let fxFee = 0;
  const feeBreakdown: Array<{ type: string; amount: number }> = [];
  
  for (const txn of transactions) {
    // Only count fees from successful 'sale' or 'capture' transactions
    if (txn.status === 'success' && ['sale', 'capture'].includes(txn.kind)) {
      if (txn.fees && txn.fees.length > 0) {
        for (const fee of txn.fees) {
          const amount = parseFloat(fee.amount) || 0;
          totalFees += amount;
          feeBreakdown.push({ type: fee.type, amount });
          
          if (fee.type.includes('fx') || fee.type.includes('currency')) {
            fxFee += amount;
          } else {
            processingFee += amount;
          }
        }
      }
    }
  }
  
  return { totalFees, processingFee, fxFee, feeBreakdown };
}

/**
 * Batch fetch transaction fees for multiple orders
 * Includes rate limiting and retry logic
 */
export async function fetchTransactionFeesForOrders(
  store: StoreShopifyConfig,
  orderIds: string[],
  onProgress?: (processed: number, total: number) => void
): Promise<Map<string, number>> {
  const log = logger.child({ store: store.code, operation: 'fetchTransactionFeesForOrders' });
  const feesMap = new Map<string, number>();
  
  log.info(`Fetching transaction fees for ${orderIds.length} orders`);
  
  for (let i = 0; i < orderIds.length; i++) {
    const orderId = orderIds[i];
    
    try {
      const transactions = await fetchOrderTransactions(store, orderId);
      const { totalFees } = calculateTransactionFees(transactions);
      feesMap.set(orderId, totalFees);
      
      // Small delay between requests to avoid rate limiting
      if (i < orderIds.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 100)); // 100ms = ~10 requests/second
      }
      
      if (onProgress && (i + 1) % 50 === 0) {
        onProgress(i + 1, orderIds.length);
      }
    } catch (error) {
      log.warn(`Failed to fetch transactions for order ${orderId}`, { error: (error as Error).message });
      // Don't set a fee - leave it for the fallback calculation
    }
  }
  
  log.info(`Fetched fees for ${feesMap.size}/${orderIds.length} orders`);
  return feesMap;
}

