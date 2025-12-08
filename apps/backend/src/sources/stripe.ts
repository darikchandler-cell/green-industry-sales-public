/**
 * Stripe Integration
 * 
 * Fetches custom orders from Stripe (paylinks and invoices)
 * These orders don't have SKU-level detail, just totals
 */

import fetch from 'node-fetch';
import { logger } from '../utils/logger.js';
import { RateLimiter, RATE_LIMITS, withRetry } from '../utils/rateLimiter.js';
import { normalizeCountry, normalizeState } from '../utils/geographic.js';

export interface StripeConfig {
  apiKey: string;
}

export interface StripePaymentIntent {
  id: string;
  amount: number;
  currency: string;
  status: string;
  created: number;
  customer?: {
    email?: string;
    name?: string;
    phone?: string;
  } | string | null;
  metadata?: Record<string, string>;
  description?: string | null;
  shipping?: {
    address?: {
      country?: string;
      state?: string;
      city?: string;
      postal_code?: string;
    };
    name?: string;
  } | null;
}

export interface StripeInvoice {
  id: string;
  amount_paid: number;
  currency: string;
  status: string;
  created: number;
  customer_email?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  description?: string | null;
  metadata?: Record<string, string>;
  shipping?: {
    address?: {
      country?: string;
      state?: string;
      city?: string;
      postal_code?: string;
    };
    name?: string;
  } | null;
  lines?: {
    data: StripeInvoiceLineItem[];
  };
}

export interface StripePaymentLinkLineItem {
  id: string;
  price?: {
    id: string;
    unit_amount: number;
    currency: string;
  };
  description?: string | null;
  quantity?: number;
}

export interface StripePaymentLink {
  id: string;
  active: boolean;
  created: number;
  payment_intent?: string | StripePaymentIntent | null;
  line_items?: {
    data: StripePaymentLinkLineItem[];
  };
}

export interface StripeInvoiceLineItem {
  id: string;
  description?: string | null;
  amount: number;
  currency: string;
  quantity?: number;
  price?: {
    id: string;
    unit_amount: number;
    currency: string;
  } | null;
}

/**
 * Fetch Stripe Payment Links
 */
export async function fetchStripePaymentLinks(
  config: StripeConfig,
  since?: Date,
  until?: Date
): Promise<StripePaymentLink[]> {
  const log = logger.child({ platform: 'stripe', operation: 'fetchPaymentLinks' });
  const rateLimiter = new RateLimiter(2); // Stripe: 2 req/sec
  
  await rateLimiter.wait();
  
  const url = new URL('https://api.stripe.com/v1/payment_links');
  url.searchParams.set('limit', '100');
  url.searchParams.set('expand[]', 'data.payment_intent');
  url.searchParams.set('expand[]', 'data.line_items');
  
  // Payment Links API does not support filtering by created date
  // We will filter in memory if needed, but usually we just want active links
  
  const allLinks: StripePaymentLink[] = [];
  let hasMore = true;
  let startingAfter: string | undefined;
  
  while (hasMore) {
    try {
      if (startingAfter) {
        url.searchParams.set('starting_after', startingAfter);
      }
      
      const response = await withRetry(
        async () => {
          const res = await fetch(url.toString(), {
            headers: {
              'Authorization': `Bearer ${config.apiKey}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
          });
          
          if (res.status === 429) {
            const retryAfter = res.headers.get('Retry-After');
            const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 2000;
            throw new Error(`Rate limit exceeded. Retry after ${waitTime}ms`);
          }
          
          if (!res.ok) {
            const errorText = await res.text();
            throw new Error(`Stripe API error (${res.status}): ${errorText}`);
          }
          
          return res;
        },
        3,
        1000,
        { platform: 'stripe' }
      );
      
      const data = await response.json() as {
        data: StripePaymentLink[];
        has_more: boolean;
      };
      
      // Filter to only active payment links
      const activeLinks = data.data.filter(link => link.active === true);
      allLinks.push(...activeLinks);
      hasMore = data.has_more;
      
      if (hasMore && data.data.length > 0) {
        startingAfter = data.data[data.data.length - 1].id;
      } else {
        hasMore = false;
      }
      
      await rateLimiter.wait();
    } catch (error) {
      log.error('Failed to fetch Stripe payment links', error as Error);
      throw error;
    }
  }
  
  // Filter by date in memory since API doesn't support it
  let filteredLinks = allLinks;
  if (since) {
    const sinceTime = Math.floor(since.getTime() / 1000);
    filteredLinks = filteredLinks.filter(link => link.created >= sinceTime);
  }
  if (until) {
    const untilTime = Math.floor(until.getTime() / 1000);
    filteredLinks = filteredLinks.filter(link => link.created <= untilTime);
  }
  
  log.info(`Fetched ${filteredLinks.length} Stripe payment links (from ${allLinks.length} total)`);
  return filteredLinks;
}

/**
 * Fetch Stripe payment intents (paylinks)
 */
export async function fetchStripePaymentIntents(
  config: StripeConfig,
  since?: Date,
  until?: Date
): Promise<StripePaymentIntent[]> {
  const log = logger.child({ platform: 'stripe', operation: 'fetchPaymentIntents' });
  const rateLimiter = new RateLimiter(2); // Stripe: 2 req/sec
  
  await rateLimiter.wait();
  
  const url = new URL('https://api.stripe.com/v1/payment_intents');
  url.searchParams.set('limit', '100');
  
  if (since) {
    url.searchParams.set('created[gte]', Math.floor(since.getTime() / 1000).toString());
  }
  if (until) {
    url.searchParams.set('created[lte]', Math.floor(until.getTime() / 1000).toString());
  }
  
  const allIntents: StripePaymentIntent[] = [];
  let hasMore = true;
  let startingAfter: string | undefined;
  
  while (hasMore) {
    try {
      if (startingAfter) {
        url.searchParams.set('starting_after', startingAfter);
      }
      
      const response = await withRetry(
        async () => {
          const res = await fetch(url.toString(), {
            headers: {
              'Authorization': `Bearer ${config.apiKey}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
          });
          
          if (res.status === 429) {
            const retryAfter = res.headers.get('Retry-After');
            const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 2000;
            throw new Error(`Rate limit exceeded. Retry after ${waitTime}ms`);
          }
          
          if (!res.ok) {
            const errorText = await res.text();
            throw new Error(`Stripe API error (${res.status}): ${errorText}`);
          }
          
          return res;
        },
        3,
        1000,
        { platform: 'stripe' }
      );
      
      const data = await response.json() as {
        data: StripePaymentIntent[];
        has_more: boolean;
      };
      
      // Filter to only succeeded (paid) payment intents
      const paidIntents = data.data.filter(intent => intent.status === 'succeeded');
      allIntents.push(...paidIntents);
      hasMore = data.has_more;
      
      if (hasMore && data.data.length > 0) {
        startingAfter = data.data[data.data.length - 1].id;
      } else {
        hasMore = false;
      }
      
      await rateLimiter.wait();
    } catch (error) {
      log.error('Failed to fetch Stripe payment intents', error as Error);
      throw error;
    }
  }
  
  log.info(`Fetched ${allIntents.length} Stripe payment intents`);
  return allIntents;
}

/**
 * Fetch Stripe invoices
 */
export async function fetchStripeInvoices(
  config: StripeConfig,
  since?: Date,
  until?: Date
): Promise<StripeInvoice[]> {
  const log = logger.child({ platform: 'stripe', operation: 'fetchInvoices' });
  const rateLimiter = new RateLimiter(2);
  
  await rateLimiter.wait();
  
  const url = new URL('https://api.stripe.com/v1/invoices');
  url.searchParams.set('limit', '100');
  url.searchParams.set('expand[]', 'data.lines');
  
  if (since) {
    url.searchParams.set('created[gte]', Math.floor(since.getTime() / 1000).toString());
  }
  if (until) {
    url.searchParams.set('created[lte]', Math.floor(until.getTime() / 1000).toString());
  }
  
  // Filter to only paid invoices
  url.searchParams.set('status', 'paid');
  
  const allInvoices: StripeInvoice[] = [];
  let hasMore = true;
  let startingAfter: string | undefined;
  
  while (hasMore) {
    try {
      if (startingAfter) {
        url.searchParams.set('starting_after', startingAfter);
      }
      
      const response = await withRetry(
        async () => {
          const res = await fetch(url.toString(), {
            headers: {
              'Authorization': `Bearer ${config.apiKey}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
          });
          
          if (res.status === 429) {
            const retryAfter = res.headers.get('Retry-After');
            const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 2000;
            throw new Error(`Rate limit exceeded. Retry after ${waitTime}ms`);
          }
          
          if (!res.ok) {
            const errorText = await res.text();
            throw new Error(`Stripe API error (${res.status}): ${errorText}`);
          }
          
          return res;
        },
        3,
        1000,
        { platform: 'stripe' }
      );
      
      const data = await response.json() as {
        data: StripeInvoice[];
        has_more: boolean;
      };
      
      // Filter to only paid invoices (status filter may not be perfect, double-check)
      const paidInvoices = data.data.filter(inv => inv.status === 'paid');
      allInvoices.push(...paidInvoices);
      hasMore = data.has_more;
      
      if (hasMore && data.data.length > 0) {
        startingAfter = data.data[data.data.length - 1].id;
      } else {
        hasMore = false;
      }
      
      await rateLimiter.wait();
    } catch (error) {
      log.error('Failed to fetch Stripe invoices', error as Error);
      throw error;
    }
  }
  
  log.info(`Fetched ${allInvoices.length} Stripe invoices`);
  return allInvoices;
}

/**
 * Transform Stripe payment intent to custom order
 */
export function transformPaymentIntentToCustomOrder(
  intent: StripePaymentIntent
): {
  stripePaymentIntentId: string;
  orderType: 'paylink';
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  placedAt: Date;
  paidAt: Date | null;
  currency: string;
  totalCustomerPaid: number;
  totalCustomPaid: number;
  description: string | null;
  customerEmail: string | null;
  customerName: string | null;
  customerPhone: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
  metadata: Record<string, unknown> | null;
} {
  const statusMap: Record<string, 'paid' | 'pending' | 'failed' | 'refunded'> = {
    'succeeded': 'paid',
    'processing': 'pending',
    'requires_payment_method': 'pending',
    'requires_confirmation': 'pending',
    'requires_action': 'pending',
    'canceled': 'failed',
    'payment_failed': 'failed',
  };
  
  const status = statusMap[intent.status] || 'pending';
  
  // Get customer info
  let customerEmail: string | null = null;
  let customerName: string | null = null;
  let customerPhone: string | null = null;
  
  if (intent.customer) {
    if (typeof intent.customer === 'string') {
      // Just an ID, would need to fetch customer details
    } else {
      customerEmail = intent.customer.email || null;
      customerName = intent.customer.name || null;
      customerPhone = intent.customer.phone || null;
    }
  }
  
  // Get shipping info
  const shipping = intent.shipping;
  const shippingAddress = shipping?.address;
  
  return {
    stripePaymentIntentId: intent.id,
    orderType: 'paylink',
    status,
    placedAt: new Date(intent.created * 1000),
    paidAt: status === 'paid' ? new Date(intent.created * 1000) : null,
    currency: intent.currency,
    totalCustomerPaid: intent.amount / 100, // Stripe amounts are in cents
    totalCustomPaid: intent.amount / 100, // Same for now, can be customized
    description: intent.description || null,
    customerEmail,
    customerName,
    customerPhone,
    shippingCountry: normalizeCountry(shippingAddress?.country) || null,
    shippingState: normalizeState(shippingAddress?.state, normalizeCountry(shippingAddress?.country)) || null,
    shippingCity: shippingAddress?.city || null,
    shippingPostcode: shippingAddress?.postal_code || null,
    metadata: intent.metadata || null,
  };
}

/**
 * Transform Stripe invoice to custom order
 */
export function transformInvoiceToCustomOrder(
  invoice: StripeInvoice
): {
  stripeInvoiceId: string;
  orderType: 'invoice';
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  placedAt: Date;
  paidAt: Date | null;
  currency: string;
  totalCustomerPaid: number;
  totalCustomPaid: number;
  description: string | null;
  customerEmail: string | null;
  customerName: string | null;
  customerPhone: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
  metadata: Record<string, unknown> | null;
} {
  const statusMap: Record<string, 'paid' | 'pending' | 'failed' | 'refunded'> = {
    'paid': 'paid',
    'open': 'pending',
    'draft': 'pending',
    'uncollectible': 'failed',
    'void': 'failed',
  };
  
  const status = statusMap[invoice.status] || 'pending';
  
  // Get shipping info
  const shipping = invoice.shipping;
  const shippingAddress = shipping?.address;
  
  return {
    stripeInvoiceId: invoice.id,
    orderType: 'invoice',
    status,
    placedAt: new Date(invoice.created * 1000),
    paidAt: status === 'paid' ? new Date(invoice.created * 1000) : null,
    currency: invoice.currency,
    totalCustomerPaid: invoice.amount_paid / 100, // Stripe amounts are in cents
    totalCustomPaid: invoice.amount_paid / 100,
    description: invoice.description || null,
    customerEmail: invoice.customer_email || null,
    customerName: invoice.customer_name || null,
    customerPhone: invoice.customer_phone || null,
    shippingCountry: normalizeCountry(shippingAddress?.country) || null,
    shippingState: normalizeState(shippingAddress?.state, normalizeCountry(shippingAddress?.country)) || null,
    shippingCity: shippingAddress?.city || null,
    shippingPostcode: shippingAddress?.postal_code || null,
    metadata: invoice.metadata || null,
  };
}
