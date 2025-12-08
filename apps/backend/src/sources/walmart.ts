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
import { normalizeWalmartStatus } from '../utils/statusNormalization.js';
import { normalizeCountry, normalizeState } from '../utils/geographic.js';

export interface WalmartOrder {
  purchaseOrderId: string;
  customerOrderId: string;
  customerEmailId?: string;
  orderDate: number | string; // Can be timestamp or ISO string
  shippingInfo: {
    postalAddress: {
      name: string;
      address1: string;
      address2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
      phone?: string;
    };
    phone?: string;
  };
  orderLines: {
    orderLine: Array<{
      lineNumber: string;
      item: {
        sku: string;
        productName: string;
      };
      orderLineQuantity: {
        amount: number;
      };
      charges: {
        charge: Array<{
          chargeType: string;
          chargeName: string;
          chargeAmount: {
            amount: number;
            currency: string;
          };
          tax?: {
            taxName: string;
            taxAmount: {
              amount: number;
              currency: string;
            };
          };
        }>;
      };
    }>;
  } | Array<{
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
  }>; // Support both structures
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
  
  let accessToken: string | null = null;
  
  if (contentType.includes('application/xml') || contentType.includes('text/xml') || responseText.trim().startsWith('<')) {
    // Parse XML response - try multiple patterns to handle different XML structures
    const tokenMatch = responseText.match(/<accessToken>([^<]+)<\/accessToken>/i) || 
                      responseText.match(/<OAuthTokenDTO>[\s\S]*?<accessToken>([^<]+)<\/accessToken>/i);
    
    if (tokenMatch && tokenMatch[1]) {
      accessToken = tokenMatch[1].trim();
    }
  }
  
  // If not found in XML, try JSON format (some versions might return JSON)
  if (!accessToken && responseText.includes('access_token')) {
    try {
      const tokenJson = JSON.parse(responseText);
      accessToken = tokenJson.access_token || tokenJson.accessToken;
    } catch {
      // Not JSON, continue
    }
  }
  
  if (!accessToken) {
    throw new Error(`Walmart token error: Could not extract accessToken from response: ${responseText.substring(0, 200)}`);
  }
  
  return accessToken;
}

/**
 * Fetch orders from Walmart API
 */
async function fetchWalmartOrdersPage(
  store: StoreWalmartConfig,
  accessToken: string,
  createdStartDate?: Date,
  createdEndDate?: Date,
  cursor?: string
): Promise<{ orders: WalmartOrder[]; nextCursor?: string }> {
  const baseUrl = store.environment === 'production'
    ? 'https://marketplace.walmartapis.com'
    : 'https://sandbox.walmartapis.com';
  
  const url = new URL(`${baseUrl}/v3/orders`);
  
  if (cursor) {
    url.searchParams.set('nextCursor', cursor);
  } else {
    // Walmart API expects YYYY-MM-DD format, not full ISO string
    if (createdStartDate) {
      const startDateStr = createdStartDate.toISOString().split('T')[0]; // YYYY-MM-DD
      url.searchParams.set('createdStartDate', startDateStr);
    }
    if (createdEndDate) {
      const endDateStr = createdEndDate.toISOString().split('T')[0]; // YYYY-MM-DD
      url.searchParams.set('createdEndDate', endDateStr);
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
  
  const data = await response.json() as any;
  
  // Parse Walmart API response - handle different structures
  let orders: WalmartOrder[] = [];
  let nextCursor: string | undefined;
  
  // Walmart API structure: { list: { elements: { order: [...] }, meta: {...} } }
  if (data.list?.elements?.order) {
    // Standard structure: elements.order is an array
    orders = Array.isArray(data.list.elements.order) 
      ? data.list.elements.order 
      : [data.list.elements.order];
  } else if (data.list?.elements && Array.isArray(data.list.elements)) {
    // Alternative: elements is an array of { order: {...} }
    orders = data.list.elements.map((e: any) => e.order || e).filter((o: any) => o !== null && o !== undefined);
  } else if (Array.isArray(data.list)) {
    // Alternative: list is an array
    orders = data.list.map((e: any) => e.order || e).filter((o: any) => o !== null && o !== undefined);
  } else if (Array.isArray(data)) {
    // Direct array
    orders = data.map((e: any) => e.order || e).filter((o: any) => o !== null && o !== undefined);
  } else if (data.order) {
    // Single order
    orders = Array.isArray(data.order) ? data.order : [data.order];
  } else if (data.list && typeof data.list === 'object' && !Array.isArray(data.list)) {
    // List object with order property
    if (data.list.order) {
      orders = Array.isArray(data.list.order) ? data.list.order : [data.list.order];
    }
  }
  
  // Get nextCursor from meta
  nextCursor = data.list?.meta?.nextCursor || data.meta?.nextCursor || data.nextCursor;
  
  return {
    orders,
    nextCursor,
  };
}

// Status normalization is now handled by normalizeWalmartStatus utility
// Note: Walmart API doesn't currently provide order status, so we default to 'processing'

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
    // Handle orderDate - can be timestamp (number) or ISO string
    const orderDateValue = typeof walmartOrder.orderDate === 'number' 
      ? new Date(walmartOrder.orderDate) 
      : new Date(walmartOrder.orderDate);
    
    const placedAt = orderDateValue;
    const updatedAt = orderDateValue; // Walmart doesn't provide updated_at
    
    const shipping = walmartOrder.shippingInfo?.postalAddress;
    
    // Normalize orderLines structure - handle both { orderLine: [...] } and [...]
    const orderLinesArray = Array.isArray(walmartOrder.orderLines)
      ? walmartOrder.orderLines
      : (walmartOrder.orderLines?.orderLine || []);
    
    // Calculate order-level totals from all charges across all order lines
    let totalGross = 0;
    let totalTax = 0;
    let totalShipping = 0;
    let totalDiscount = 0;
    let currency = 'USD'; // Default to USD, will use first charge currency if available
    
    for (const line of orderLinesArray) {
      const quantity = line.orderLineQuantity?.amount || 0;
      
      // Handle charges structure - can be { charge: [...] } or [...]
      const chargesArray = Array.isArray(line.charges)
        ? line.charges
        : (line.charges?.charge || []);
      
      for (const charge of chargesArray) {
        const amount = charge.chargeAmount?.amount || 0;
        const chargeTotal = amount * quantity;
        const chargeType = (charge.chargeType || '').toUpperCase();
        
        // Capture currency from first charge
        if (charge.chargeAmount?.currency && currency === 'USD') {
          currency = charge.chargeAmount.currency;
        }
        
        // Handle tax nested in charge object (Walmart API structure)
        if (charge.tax?.taxAmount?.amount) {
          const taxAmount = charge.tax.taxAmount.amount * quantity;
          totalTax += taxAmount;
          totalGross += taxAmount;
        }
        
        // Categorize charges by type
        if (chargeType === 'TAX' || chargeType === 'SALES_TAX' || chargeType === 'GST' || chargeType === 'VAT') {
          totalTax += chargeTotal;
          totalGross += chargeTotal;
        } else if (chargeType === 'SHIPPING' || chargeType === 'SHIPPING_CHARGE' || chargeType === 'FREIGHT') {
          totalShipping += chargeTotal;
          totalGross += chargeTotal;
        } else if (chargeType === 'DISCOUNT' || chargeType === 'PROMOTION' || chargeType === 'COUPON' || chargeType === 'REBATE') {
          // Discounts: store absolute value for totalDiscount, subtract from totalGross
          const discountAmount = Math.abs(chargeTotal);
          totalDiscount += discountAmount;
          // If discount is negative, it already reduces totalGross when added
          // If discount is positive, we need to subtract it
          totalGross += chargeTotal < 0 ? chargeTotal : -chargeTotal;
        } else {
          // PRODUCT and other charges - add to totalGross
          totalGross += chargeTotal;
        }
      }
    }
    
    const order: Order = {
      id: 0,
      storeId: 0,
      customerId: null, // Will be set during sync
      externalOrderId: walmartOrder.purchaseOrderId,
      orderNumber: walmartOrder.customerOrderId || walmartOrder.purchaseOrderId,
      status: 'paid', // Walmart orders are considered paid when received (they charge 15% fee)
      placedAt,
      updatedAt,
      currency: currency || 'USD',
      totalGross: totalGross > 0 ? totalGross : null,
      totalTax: totalTax > 0 ? totalTax : null,
      totalShipping: totalShipping > 0 ? totalShipping : null,
      totalDiscount: totalDiscount > 0 ? totalDiscount : null,
      shippingCostActual: null, // Will be set by Shippo sync
      shippingProfit: null, // Will be set by Shippo sync
      platformFee: null, // Will be calculated during margin backfill (15% for Walmart)
      paymentProcessingFee: null, // Not applicable for Walmart
      totalCogs: null, // Will be calculated during margin backfill
      netMargin: null, // Will be calculated during margin backfill
      customerEmail: walmartOrder.customerEmailId || null,
      customerName: shipping?.name || null,
      customerPhone: walmartOrder.shippingInfo?.phone || shipping?.phone || null,
      shippingCountry: normalizeCountry(shipping?.country) || null,
      shippingState: normalizeState(shipping?.state, normalizeCountry(shipping?.country)) || null,
      shippingCity: shipping?.city || null,
      shippingPostcode: shipping?.postalCode || null,
      createdAt: new Date(),
      updatedRowAt: new Date(),
    };
    
    const items: OrderItem[] = orderLinesArray.map((line, index) => {
      // Calculate line totals from charges
      let lineSubtotal = 0;
      let lineTotal = 0;
      let pricePerUnit = 0;
      
      // Handle charges structure - can be { charge: [...] } or [...]
      const chargesArray = Array.isArray(line.charges)
        ? line.charges
        : (line.charges?.charge || []);
      
      for (const charge of chargesArray) {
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

