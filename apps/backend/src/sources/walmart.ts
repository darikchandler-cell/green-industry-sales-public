/**
 * Walmart Marketplace Integration
 * 
 * Fetches orders from Walmart Marketplace via their API.
 * Extracts all essential sales data: order ID, date, customer, location, items with titles/quantities.
 * 
 * Note: Walmart API requires OAuth 2.0 authentication.
 * Uses client credentials flow for server-to-server authentication.
 */

import fetch from 'node-fetch';
import { logger } from '../utils/logger.js';
import type { StoreWalmartConfig } from '../config.js';
import type { Order, OrderItem } from '../models.js';

export interface WalmartOrder {
  purchaseOrderId: string;
  customerOrderId: string;
  orderDate: string;
  shippingInfo: {
    postalAddress: {
      name: string;
      address1: string;
      address2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
    };
  };
  orderLines: Array<{
    lineNumber: string;
    item: {
      sku: string;
      productName: string;
    };
    orderLineQuantity: {
      amount: number;
    };
    charges: Array<{
      chargeType: string;
      chargeName: string;
      chargeAmount: {
        amount: number;
        currency: string;
      };
    }>;
  }>;
}

interface WalmartTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

/**
 * Get OAuth access token for Walmart API
 */
async function getWalmartToken(
  store: StoreWalmartConfig
): Promise<string> {
  const baseUrl = store.environment === 'production'
    ? 'https://marketplace.walmartapis.com'
    : 'https://sandbox.walmartapis.com';
  
  const auth = Buffer.from(`${store.clientId}:${store.clientSecret}`).toString('base64');
  
  const response = await fetch(`${baseUrl}/v3/token`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'WM_SVC.NAME': 'Walmart Marketplace',
    },
    body: 'grant_type=client_credentials',
  });
  
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Walmart token error (${response.status}): ${errorText}`);
  }
  
  // Walmart API returns XML, not JSON
  const contentType = response.headers.get('content-type') || '';
  const responseText = await response.text();
  
  if (contentType.includes('application/xml') || contentType.includes('text/xml') || responseText.trim().startsWith('<')) {
    // Parse XML response
    const accessTokenMatch = responseText.match(/<accessToken>([^<]+)<\/accessToken>/);
    if (accessTokenMatch && accessTokenMatch[1]) {
      return accessTokenMatch[1];
    }
    throw new Error(`Walmart token error: Could not extract accessToken from XML response: ${responseText.substring(0, 200)}`);
  }
  
  // Try JSON as fallback
  try {
    const data = await JSON.parse(responseText) as WalmartTokenResponse;
    return data.access_token;
  } catch {
    throw new Error(`Walmart token error: Could not parse response as JSON or XML: ${responseText.substring(0, 200)}`);
  }
}

/**
 * Fetch orders from Walmart API
 */
async function fetchWalmartOrdersPage(
  store: StoreWalmartConfig,
  accessToken: string,
  createdStartDate?: Date,
  createdEndDate?: Date,
  nextCursor?: string
): Promise<{ orders: WalmartOrder[]; nextCursor?: string }> {
  const baseUrl = store.environment === 'production'
    ? 'https://marketplace.walmartapis.com'
    : 'https://sandbox.walmartapis.com';
  
  const url = new URL(`${baseUrl}/v3/orders`);
  
  if (nextCursor) {
    url.searchParams.set('nextCursor', nextCursor);
  } else {
    if (createdStartDate) {
      url.searchParams.set('createdStartDate', createdStartDate.toISOString());
    }
    if (createdEndDate) {
      url.searchParams.set('createdEndDate', createdEndDate.toISOString());
    }
    url.searchParams.set('limit', '200');
  }
  
  const response = await fetch(url.toString(), {
    headers: {
      'WM_SEC.ACCESS_TOKEN': accessToken, // Walmart uses WM_SEC.ACCESS_TOKEN, not Authorization Bearer
      'WM_SVC.NAME': 'Walmart Marketplace',
      'WM_QOS.CORRELATION_ID': `walmart-${Date.now()}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    },
  });
  
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Walmart API error (${response.status}): ${errorText}`);
  }
  
  const data = await response.json() as {
    list: {
      elements: {
        order: WalmartOrder;
      }[];
    };
    meta: {
      nextCursor?: string;
    };
  };
  
  const orders = data.list?.elements?.map(e => e.order) || [];
  
  return {
    orders,
    nextCursor: data.meta?.nextCursor,
  };
}

function normalizeStatus(status: string): string {
  // Walmart order statuses are typically: Created, Acknowledged, Shipped, Delivered, Cancelled
  const normalized = status.toLowerCase();
  const statusMap: Record<string, string> = {
    'created': 'pending',
    'acknowledged': 'processing',
    'shipped': 'completed',
    'delivered': 'completed',
    'cancelled': 'cancelled',
    'canceled': 'cancelled',
  };
  
  return statusMap[normalized] || normalized;
}

export async function fetchOrders(
  store: StoreWalmartConfig,
  since?: Date,
  until?: Date
): Promise<Array<{ order: Order; items: OrderItem[] }>> {
  const log = logger.child({ store: store.code, platform: 'walmart' });
  log.info('Fetching Walmart orders', { 
    since: since?.toISOString(),
    until: until?.toISOString(),
  });
  
  // Get access token
  const accessToken = await getWalmartToken(store);
  
  const allOrders: WalmartOrder[] = [];
  let nextCursor: string | undefined = undefined;
  let hasMore = true;
  
  while (hasMore) {
    try {
      const result = await fetchWalmartOrdersPage(store, accessToken, since, until, nextCursor);
      
      if (result.orders.length === 0) {
        hasMore = false;
      } else {
        allOrders.push(...result.orders);
        nextCursor = result.nextCursor;
        hasMore = !!nextCursor;
      }
    } catch (error) {
      log.error('Failed to fetch Walmart orders page', error as Error, { nextCursor });
      throw error;
    }
  }
  
  log.info(`Fetched ${allOrders.length} Walmart orders`);
  
  // Transform to our data model
  return allOrders.map(walmartOrder => {
    const placedAt = new Date(walmartOrder.orderDate);
    const updatedAt = new Date(walmartOrder.orderDate); // Walmart doesn't provide updated_at
    
    const shipping = walmartOrder.shippingInfo?.postalAddress;
    
    const order: Order = {
      id: 0,
      storeId: 0,
      customerId: null, // Will be set during sync
      externalOrderId: walmartOrder.purchaseOrderId,
      orderNumber: walmartOrder.customerOrderId || walmartOrder.purchaseOrderId,
      status: 'processing', // Walmart doesn't provide status at order level, default to processing
      placedAt,
      updatedAt,
      currency: 'USD', // Walmart is typically USD
      totalGross: null, // Calculate from line items if needed
      totalTax: null,
      totalShipping: null,
      totalDiscount: null,
      shippingCostActual: null, // Will be set by Shippo sync
      shippingProfit: null, // Will be set by Shippo sync
      customerEmail: null, // Walmart doesn't provide customer email
      customerName: shipping?.name || null,
      shippingCountry: shipping?.country || null,
      shippingState: shipping?.state || null,
      shippingCity: shipping?.city || null,
      shippingPostcode: shipping?.postalCode || null,
      createdAt: new Date(),
      updatedRowAt: new Date(),
    };
    
    const items: OrderItem[] = walmartOrder.orderLines.map((line, index) => {
      // Calculate line totals from charges
      let lineSubtotal = 0;
      let lineTotal = 0;
      let pricePerUnit = 0;
      
      for (const charge of line.charges || []) {
        const amount = charge.chargeAmount?.amount || 0;
        if (charge.chargeType === 'PRODUCT') {
          pricePerUnit = amount;
          lineSubtotal = amount * (line.orderLineQuantity?.amount || 0);
        }
        lineTotal += amount * (line.orderLineQuantity?.amount || 0);
      }
      
      return {
        id: 0,
        orderId: 0,
        rawSku: line.item?.sku || '',
        normalizedSku: '',
        title: line.item?.productName || null,
        quantity: line.orderLineQuantity?.amount || 0,
        pricePerUnit: pricePerUnit || 0,
        lineSubtotal: lineSubtotal || null,
        lineTotal: lineTotal || null,
        cogsPerUnit: null, // Will be calculated during sync
        lineCogs: null, // Will be calculated during sync
        lineProfit: null, // Will be calculated during sync
        createdAt: new Date(),
      };
    });
    
    return { order, items };
  });
}

