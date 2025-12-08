/**
 * WooCommerce Integration
 * 
 * Fetches orders from WooCommerce stores via REST API.
 * Extracts all essential sales data: order ID, date, customer, location, items with titles/quantities.
 */

import fetch from 'node-fetch';
import { logger } from '../utils/logger.js';
import type { StoreWooConfig } from '../config.js';
import type { Order, OrderItem } from '../models.js';
import { normalizeWooCommerceStatus } from '../utils/statusNormalization.js';
import { normalizeCountry, normalizeState } from '../utils/geographic.js';

export interface WooCommerceOrder {
  id: number;
  number: string;
  status: string;
  date_created: string;
  date_modified: string;
  currency: string;
  total: string;
  total_tax: string;
  shipping_total: string;
  discount_total: string;
  billing: {
    email: string;
    first_name: string;
    last_name: string;
    phone?: string;
  };
  shipping: {
    country: string;
    state: string;
    city: string;
    postcode: string;
  };
  line_items: Array<{
    id: number;
    name: string;
    sku: string;
    quantity: number;
    price: string;
    subtotal: string;
    total: string;
  }>;
}

// Status normalization is now handled by normalizeWooCommerceStatus utility

async function fetchWooCommercePage(
  store: StoreWooConfig,
  endpoint: string,
  page: number = 1,
  perPage: number = 100,
  since?: Date,
  until?: Date
): Promise<WooCommerceOrder[]> {
  const url = new URL(`${store.baseUrl}/wp-json/wc/v3/${endpoint}`);
  url.searchParams.set('page', page.toString());
  url.searchParams.set('per_page', perPage.toString());
  
  if (since) {
    url.searchParams.set('after', since.toISOString());
  }
  
  if (until) {
    url.searchParams.set('before', until.toISOString());
  }
  
  const auth = Buffer.from(`${store.consumerKey}:${store.consumerSecret}`).toString('base64');
  
  const response = await fetch(url.toString(), {
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
  });
  
  // Check for rate limiting
  if (response.status === 429) {
    const retryAfter = response.headers.get('Retry-After');
    const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 60000; // Default 60 seconds
    throw new Error(`Rate limit exceeded. Retry after ${waitTime}ms`);
  }
  
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `WooCommerce API error (${response.status}): ${errorText}`
    );
  }
  
  return response.json() as Promise<WooCommerceOrder[]>;
}

export async function fetchOrders(
  store: StoreWooConfig,
  since?: Date,
  until?: Date
): Promise<Array<{ order: Order; items: OrderItem[] }>> {
  const log = logger.child({ store: store.code, platform: 'woocommerce' });
  log.info('Fetching WooCommerce orders', { 
    since: since?.toISOString(),
    until: until?.toISOString(),
  });
  
  const allOrders: WooCommerceOrder[] = [];
  let page = 1;
  let hasMore = true;
  
  while (hasMore) {
    try {
      const orders = await fetchWooCommercePage(store, 'orders', page, 100, since, until);
      
      if (orders.length === 0) {
        hasMore = false;
      } else {
        allOrders.push(...orders);
        // If we got fewer than per_page, we're done
        if (orders.length < 100) {
          hasMore = false;
        } else {
          page++;
        }
      }
    } catch (error) {
      log.error('Failed to fetch WooCommerce orders page', error as Error, { page });
      throw error;
    }
  }
  
  log.info(`Fetched ${allOrders.length} WooCommerce orders`);
  
  // Transform to our data model
  return allOrders.map(wooOrder => {
    const placedAt = new Date(wooOrder.date_created);
    const updatedAt = new Date(wooOrder.date_modified);
    
    const order: Order = {
      id: 0, // Will be set by database
      storeId: 0, // Will be set by sync
      customerId: null, // Will be set during sync
      externalOrderId: wooOrder.id.toString(),
      orderNumber: wooOrder.number,
      status: normalizeWooCommerceStatus(wooOrder.status),
      placedAt,
      updatedAt,
      currency: wooOrder.currency || null,
      totalGross: parseFloat(wooOrder.total) || null,
      totalTax: parseFloat(wooOrder.total_tax) || null,
      totalShipping: parseFloat(wooOrder.shipping_total) || null,
      totalDiscount: parseFloat(wooOrder.discount_total) || null,
      shippingCostActual: null, // Will be set by Shippo sync
      shippingProfit: null, // Will be set by Shippo sync
      platformFee: null, // Not applicable for WooCommerce
      paymentProcessingFee: null, // Will be calculated during sync (2.9% + $0.30)
      totalCogs: null, // Will be calculated during margin backfill
      netMargin: null, // Will be calculated during margin backfill
      customerEmail: wooOrder.billing?.email || null,
      customerName: wooOrder.billing
        ? `${wooOrder.billing.first_name || ''} ${wooOrder.billing.last_name || ''}`.trim() || null
        : null,
      customerPhone: wooOrder.billing?.phone || null,
      shippingCountry: normalizeCountry(wooOrder.shipping?.country) || null,
      shippingState: normalizeState(wooOrder.shipping?.state, normalizeCountry(wooOrder.shipping?.country)) || null,
      shippingCity: wooOrder.shipping?.city || null,
      shippingPostcode: wooOrder.shipping?.postcode || null,
      createdAt: new Date(),
      updatedRowAt: new Date(),
    };
    
    const items: OrderItem[] = wooOrder.line_items.map(wooItem => ({
      id: 0, // Will be set by database
      orderId: 0, // Will be set by sync
      rawSku: wooItem.sku || '',
      normalizedSku: '', // Will be normalized during sync
      title: wooItem.name || null,
      quantity: wooItem.quantity || 0,
      pricePerUnit: parseFloat(wooItem.price) || 0,
      lineSubtotal: parseFloat(wooItem.subtotal) || null,
      lineTotal: parseFloat(wooItem.total) || null,
      cogsPerUnit: null, // Will be calculated during sync
      lineCogs: null, // Will be calculated during sync
      lineProfit: null, // Will be calculated during sync
      createdAt: new Date(),
    }));
    
    return { order, items };
  });
}

