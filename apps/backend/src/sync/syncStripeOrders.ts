/**
 * Stripe Custom Orders Sync
 * 
 * Syncs Stripe payment links and invoices as custom orders with SKU-level detail
 */

import { initDatabase } from '../db.js';
import { upsertCustomOrder, replaceCustomOrderItems } from '../db/customOrders.js';
import { upsertSKUCatalog, upsertSKUAlias } from '../db.js';
import { findOrCreateCustomer, updateCustomerStats } from '../db/customers.js';
import type { StoreStripeConfig } from '../config.js';
import { 
  fetchStripePaymentLinks,
  fetchStripeInvoices,
  type StripePaymentLink,
  type StripeInvoice,
  type StripePaymentLinkLineItem,
  type StripeInvoiceLineItem,
} from '../sources/stripe.js';
import { parseSkuFromTitle } from '../utils/parseSkuFromTitle.js';
import { checkWooCommerceDuplicate } from '../utils/checkWooCommerceDuplicate.js';
import { logger } from '../utils/logger.js';

interface SyncResult {
  paymentLinksProcessed: number;
  invoicesProcessed: number;
  itemsProcessed: number;
  duplicatesSkipped: number;
  errors: string[];
}

/**
 * Extract line items from a Payment Link
 */
function extractPaymentLinkLineItems(link: StripePaymentLink): StripePaymentLinkLineItem[] {
  if (!link.line_items?.data) {
    return [];
  }
  return link.line_items.data;
}

/**
 * Extract line items from an Invoice
 */
function extractInvoiceLineItems(invoice: StripeInvoice): StripeInvoiceLineItem[] {
  if (!invoice.lines?.data) {
    return [];
  }
  return invoice.lines.data;
}

/**
 * Transform Payment Link line item to our format
 */
function transformPaymentLinkLineItem(
  item: StripePaymentLinkLineItem,
  currency: string
): {
  rawSku: string;
  normalizedSku: string;
  title: string | null;
  quantity: number;
  pricePerUnit: number;
  lineTotal: number;
} | null {
  const title = item.description || null;
  const quantity = item.quantity || 1;
  const unitAmount = item.price?.unit_amount || 0;
  const pricePerUnit = unitAmount / 100; // Stripe amounts are in cents
  const lineTotal = pricePerUnit * quantity;

  // Parse SKU from title
  const skuData = title ? parseSkuFromTitle(title) : null;
  const rawSku = skuData?.rawSku || '';
  const normalizedSku = skuData?.normalizedSku || '';

  // If no SKU found, we still want to store the item but with empty SKU
  // However, we need a normalized SKU for the foreign key, so use a placeholder
  const finalNormalizedSku = normalizedSku || 'UNKNOWN';

  return {
    rawSku: rawSku || title || 'UNKNOWN',
    normalizedSku: finalNormalizedSku,
    title,
    quantity,
    pricePerUnit,
    lineTotal,
  };
}

/**
 * Transform Invoice line item to our format
 */
function transformInvoiceLineItem(
  item: StripeInvoiceLineItem
): {
  rawSku: string;
  normalizedSku: string;
  title: string | null;
  quantity: number;
  pricePerUnit: number;
  lineTotal: number;
} | null {
  const title = item.description || null;
  const quantity = item.quantity || 1;
  const unitAmount = item.price?.unit_amount || item.amount;
  const pricePerUnit = unitAmount / 100; // Stripe amounts are in cents
  const lineTotal = pricePerUnit * quantity;

  // Parse SKU from title
  const skuData = title ? parseSkuFromTitle(title) : null;
  const rawSku = skuData?.rawSku || '';
  const normalizedSku = skuData?.normalizedSku || '';

  // If no SKU found, use placeholder
  const finalNormalizedSku = normalizedSku || 'UNKNOWN';

  return {
    rawSku: rawSku || title || 'UNKNOWN',
    normalizedSku: finalNormalizedSku,
    title,
    quantity,
    pricePerUnit,
    lineTotal,
  };
}

/**
 * Sync Stripe custom orders for a single store
 */
export async function syncStripeStore(
  store: StoreStripeConfig,
  since?: Date,
  until?: Date
): Promise<SyncResult> {
  const log = logger.child({ operation: 'sync_stripe_store', store: store.code });
  const config = { apiKey: store.apiKey };
  
  const errors: string[] = [];
  let paymentLinksProcessed = 0;
  let invoicesProcessed = 0;
  let itemsProcessed = 0;
  let duplicatesSkipped = 0;
  
  try {
    // Fetch Payment Links (only paid ones)
    log.info('Fetching Stripe payment links', { 
      store: store.code,
      since: since?.toISOString(), 
      until: until?.toISOString() 
    });
    
    const paymentLinks = await fetchStripePaymentLinks(config, since, until);
    
    for (const link of paymentLinks) {
      try {
        // Get payment intent from link - it might be expanded or just an ID
        let paymentIntent: any = null;
        if (link.payment_intent) {
          if (typeof link.payment_intent === 'string') {
            // Just an ID, we'd need to fetch it separately
            // For now, skip if not expanded
            log.warn('Payment intent not expanded, skipping', { paymentLinkId: link.id });
            continue;
          } else {
            paymentIntent = link.payment_intent;
          }
        }
        
        if (!paymentIntent || paymentIntent.status !== 'succeeded') {
          // Skip non-paid payment links
          continue;
        }

        const placedAt = new Date(link.created * 1000);
        const customerEmail = paymentIntent.customer?.email || 
                             (typeof paymentIntent.customer === 'object' && paymentIntent.customer?.email) ||
                             null;
        const customerName = paymentIntent.customer?.name || 
                            (typeof paymentIntent.customer === 'object' && paymentIntent.customer?.name) ||
                            null;
        const customerPhone = paymentIntent.customer?.phone || 
                             (typeof paymentIntent.customer === 'object' && paymentIntent.customer?.phone) ||
                             null;

        // Check for WooCommerce duplicate
        if (customerEmail) {
          const isDuplicate = await checkWooCommerceDuplicate(customerEmail, placedAt);
          if (isDuplicate) {
            log.info('Skipping duplicate order found in WooCommerce', {
              email: customerEmail,
              placedAt: placedAt.toISOString(),
              paymentLinkId: link.id,
            });
            duplicatesSkipped++;
            continue;
          }
        }

        // Extract line items
        const lineItems = extractPaymentLinkLineItems(link);
        const transformedItems = lineItems
          .map(item => transformPaymentLinkLineItem(item, paymentIntent.currency || 'usd'))
          .filter((item): item is NonNullable<typeof item> => item !== null)
          .filter(item => item.normalizedSku && item.normalizedSku !== 'UNKNOWN'); // Only items with valid SKUs

        // Ensure SKU catalog entries exist
        for (const item of transformedItems) {
          await upsertSKUCatalog(item.normalizedSku, item.rawSku, item.title || null, null);
          if (item.rawSku && item.rawSku !== item.normalizedSku) {
            await upsertSKUAlias(item.rawSku, item.normalizedSku);
          }
        }

        // Find or create customer
        const customerId = await findOrCreateCustomer({
          email: customerEmail || null,
          phone: customerPhone || null,
          firstName: customerName ? customerName.split(' ')[0] : null,
          lastName: customerName ? customerName.split(' ').slice(1).join(' ') : null,
          shippingCountry: paymentIntent.shipping?.address?.country || null,
          shippingState: paymentIntent.shipping?.address?.state || null,
          shippingCity: paymentIntent.shipping?.address?.city || null,
          shippingPostcode: paymentIntent.shipping?.address?.postal_code || null,
        });

        // Update customer stats
        const totalPaid = (paymentIntent.amount || 0) / 100;
        if (totalPaid > 0) {
          await updateCustomerStats(customerId, placedAt, totalPaid);
        }

        // Normalize phone before storing
        const { normalizePhone } = await import('../utils/phoneNormalization.js');
        const normalizedPhone = normalizePhone(customerPhone) || customerPhone;

        // Upsert custom order
        const customOrderId = await upsertCustomOrder({
          customerId,
          stripePaymentLinkId: link.id,
          stripePaymentIntentId: paymentIntent.id,
          orderType: 'paylink',
          status: 'paid',
          placedAt,
          paidAt: placedAt,
          currency: paymentIntent.currency || 'usd',
          totalCustomerPaid: totalPaid,
          totalCustomPaid: totalPaid,
          description: paymentIntent.description || null,
          customerEmail,
          customerName,
          customerPhone: normalizedPhone,
          shippingCountry: paymentIntent.shipping?.address?.country || null,
          shippingState: paymentIntent.shipping?.address?.state || null,
          shippingCity: paymentIntent.shipping?.address?.city || null,
          shippingPostcode: paymentIntent.shipping?.address?.postal_code || null,
          metadata: paymentIntent.metadata || null,
        });

        // Insert line items
        if (transformedItems.length > 0) {
          await replaceCustomOrderItems(customOrderId, transformedItems);
          itemsProcessed += transformedItems.length;
        }

        paymentLinksProcessed++;
      } catch (error) {
        const errorMsg = `Failed to process payment link ${link.id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
      }
    }
    
    // Fetch Invoices (only paid ones)
    log.info('Fetching Stripe invoices', { 
      store: store.code,
      since: since?.toISOString(), 
      until: until?.toISOString() 
    });
    
    const invoices = await fetchStripeInvoices(config, since, until);
    
    for (const invoice of invoices) {
      try {
        // Only process paid invoices
        if (invoice.status !== 'paid') {
          continue;
        }

        const placedAt = new Date(invoice.created * 1000);
        const customerEmail = invoice.customer_email || null;

        // Check for WooCommerce duplicate
        if (customerEmail) {
          const isDuplicate = await checkWooCommerceDuplicate(customerEmail, placedAt);
          if (isDuplicate) {
            log.info('Skipping duplicate order found in WooCommerce', {
              email: customerEmail,
              placedAt: placedAt.toISOString(),
              invoiceId: invoice.id,
            });
            duplicatesSkipped++;
            continue;
          }
        }

        // Extract line items
        const lineItems = extractInvoiceLineItems(invoice);
        const transformedItems = lineItems
          .map(item => transformInvoiceLineItem(item))
          .filter((item): item is NonNullable<typeof item> => item !== null)
          .filter(item => item.normalizedSku && item.normalizedSku !== 'UNKNOWN'); // Only items with valid SKUs

        // Ensure SKU catalog entries exist
        for (const item of transformedItems) {
          await upsertSKUCatalog(item.normalizedSku, item.rawSku, item.title || null, null);
          if (item.rawSku && item.rawSku !== item.normalizedSku) {
            await upsertSKUAlias(item.rawSku, item.normalizedSku);
          }
        }

        // Find or create customer
        const customerId = await findOrCreateCustomer({
          email: customerEmail || null,
          phone: invoice.customer_phone || null,
          firstName: invoice.customer_name ? invoice.customer_name.split(' ')[0] : null,
          lastName: invoice.customer_name ? invoice.customer_name.split(' ').slice(1).join(' ') : null,
          shippingCountry: invoice.shipping?.address?.country || null,
          shippingState: invoice.shipping?.address?.state || null,
          shippingCity: invoice.shipping?.address?.city || null,
          shippingPostcode: invoice.shipping?.address?.postal_code || null,
        });

        // Update customer stats
        const totalPaid = (invoice.amount_paid || 0) / 100;
        if (totalPaid > 0) {
          await updateCustomerStats(customerId, placedAt, totalPaid);
        }

        // Normalize phone before storing
        const { normalizePhone: normalizePhoneInvoice } = await import('../utils/phoneNormalization.js');
        const normalizedPhoneInvoice = normalizePhoneInvoice(invoice.customer_phone) || invoice.customer_phone || null;

        // Upsert custom order
        const customOrderId = await upsertCustomOrder({
          customerId,
          stripeInvoiceId: invoice.id,
          orderType: 'invoice',
          status: 'paid',
          placedAt,
          paidAt: placedAt,
          currency: invoice.currency || 'usd',
          totalCustomerPaid: totalPaid,
          totalCustomPaid: totalPaid,
          description: invoice.description || null,
          customerEmail,
          customerName: invoice.customer_name || null,
          customerPhone: normalizedPhoneInvoice,
          shippingCountry: invoice.shipping?.address?.country || null,
          shippingState: invoice.shipping?.address?.state || null,
          shippingCity: invoice.shipping?.address?.city || null,
          shippingPostcode: invoice.shipping?.address?.postal_code || null,
          metadata: invoice.metadata || null,
        });

        // Insert line items
        if (transformedItems.length > 0) {
          await replaceCustomOrderItems(customOrderId, transformedItems);
          itemsProcessed += transformedItems.length;
        }

        invoicesProcessed++;
      } catch (error) {
        const errorMsg = `Failed to process invoice ${invoice.id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
      }
    }
    
    log.info('Stripe sync completed', {
      store: store.code,
      paymentLinksProcessed,
      invoicesProcessed,
      itemsProcessed,
      duplicatesSkipped,
      errors: errors.length,
    });
    
    return {
      paymentLinksProcessed,
      invoicesProcessed,
      itemsProcessed,
      duplicatesSkipped,
      errors,
    };
  } catch (error) {
    log.error('Stripe sync failed', error as Error, { store: store.code });
    throw error;
  }
}

/**
 * Sync all Stripe stores (legacy function for backward compatibility)
 */
export async function syncStripeOrders(
  since?: Date,
  until?: Date
): Promise<SyncResult> {
  const log = logger.child({ operation: 'sync_stripe_orders' });
  
  // This function is kept for backward compatibility but should use loadCredentialsFromDB
  // For now, return empty result
  log.warn('syncStripeOrders called without store config - use syncStripeStore instead');
  return {
    paymentLinksProcessed: 0,
    invoicesProcessed: 0,
    itemsProcessed: 0,
    duplicatesSkipped: 0,
    errors: ['syncStripeOrders called without store config'],
  };
}
