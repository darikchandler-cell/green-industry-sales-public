/**
 * Stripe Custom Orders Sync
 * 
 * Syncs Stripe paylinks and invoices as custom orders
 */

import { initDatabase } from '../db.js';
import { upsertCustomOrder } from '../db/customOrders.js';
import { findOrCreateCustomer, updateCustomerStats } from '../db/customers.js';
import { loadConfig, getStripeConfig } from '../config.js';
import { 
  fetchStripePaymentIntents, 
  fetchStripeInvoices,
  transformPaymentIntentToCustomOrder,
  transformInvoiceToCustomOrder,
} from '../sources/stripe.js';
import { logger } from '../utils/logger.js';

interface SyncResult {
  paymentIntentsProcessed: number;
  invoicesProcessed: number;
  errors: string[];
}

/**
 * Sync Stripe custom orders
 */
export async function syncStripeOrders(
  since?: Date,
  until?: Date
): Promise<SyncResult> {
  const log = logger.child({ operation: 'sync_stripe_orders' });
  const config = loadConfig();
  const stripeConfig = getStripeConfig(config);
  
  if (!stripeConfig) {
    log.warn('Stripe API key not configured, skipping Stripe sync');
    return { paymentIntentsProcessed: 0, invoicesProcessed: 0, errors: [] };
  }
  
  initDatabase(config.databaseUrl);
  
  const errors: string[] = [];
  let paymentIntentsProcessed = 0;
  let invoicesProcessed = 0;
  
  try {
    // Fetch payment intents (paylinks)
    log.info('Fetching Stripe payment intents', { since: since?.toISOString(), until: until?.toISOString() });
    const paymentIntents = await fetchStripePaymentIntents(stripeConfig, since, until);
    
    for (const intent of paymentIntents) {
      try {
        const orderData = transformPaymentIntentToCustomOrder(intent);
        
        // Find or create customer
        const customerId = await findOrCreateCustomer({
          email: orderData.customerEmail || null,
          phone: orderData.customerPhone || null,
          firstName: orderData.customerName ? orderData.customerName.split(' ')[0] : null,
          lastName: orderData.customerName ? orderData.customerName.split(' ').slice(1).join(' ') : null,
          shippingCountry: orderData.shippingCountry || null,
          shippingState: orderData.shippingState || null,
          shippingCity: orderData.shippingCity || null,
          shippingPostcode: orderData.shippingPostcode || null,
        });
        
        // Update customer stats
        if (orderData.status === 'paid' && orderData.totalCustomerPaid > 0) {
          await updateCustomerStats(customerId, orderData.placedAt, orderData.totalCustomerPaid);
        }
        
        // Upsert custom order
        await upsertCustomOrder({
          customerId,
          stripePaymentIntentId: orderData.stripePaymentIntentId,
          orderType: orderData.orderType,
          status: orderData.status,
          placedAt: orderData.placedAt,
          paidAt: orderData.paidAt,
          currency: orderData.currency,
          totalCustomerPaid: orderData.totalCustomerPaid,
          totalCustomPaid: orderData.totalCustomPaid,
          description: orderData.description,
          customerEmail: orderData.customerEmail,
          customerName: orderData.customerName,
          customerPhone: orderData.customerPhone,
          shippingCountry: orderData.shippingCountry,
          shippingState: orderData.shippingState,
          shippingCity: orderData.shippingCity,
          shippingPostcode: orderData.shippingPostcode,
          metadata: orderData.metadata,
        });
        
        paymentIntentsProcessed++;
      } catch (error) {
        const errorMsg = `Failed to process payment intent ${intent.id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
      }
    }
    
    // Fetch invoices
    log.info('Fetching Stripe invoices', { since: since?.toISOString(), until: until?.toISOString() });
    const invoices = await fetchStripeInvoices(stripeConfig, since, until);
    
    for (const invoice of invoices) {
      try {
        const orderData = transformInvoiceToCustomOrder(invoice);
        
        // Find or create customer
        const customerId = await findOrCreateCustomer({
          email: orderData.customerEmail || null,
          phone: orderData.customerPhone || null,
          firstName: orderData.customerName ? orderData.customerName.split(' ')[0] : null,
          lastName: orderData.customerName ? orderData.customerName.split(' ').slice(1).join(' ') : null,
          shippingCountry: orderData.shippingCountry || null,
          shippingState: orderData.shippingState || null,
          shippingCity: orderData.shippingCity || null,
          shippingPostcode: orderData.shippingPostcode || null,
        });
        
        // Update customer stats
        if (orderData.status === 'paid' && orderData.totalCustomerPaid > 0) {
          await updateCustomerStats(customerId, orderData.placedAt, orderData.totalCustomerPaid);
        }
        
        // Upsert custom order
        await upsertCustomOrder({
          customerId,
          stripeInvoiceId: orderData.stripeInvoiceId,
          orderType: orderData.orderType,
          status: orderData.status,
          placedAt: orderData.placedAt,
          paidAt: orderData.paidAt,
          currency: orderData.currency,
          totalCustomerPaid: orderData.totalCustomerPaid,
          totalCustomPaid: orderData.totalCustomPaid,
          description: orderData.description,
          customerEmail: orderData.customerEmail,
          customerName: orderData.customerName,
          customerPhone: orderData.customerPhone,
          shippingCountry: orderData.shippingCountry,
          shippingState: orderData.shippingState,
          shippingCity: orderData.shippingCity,
          shippingPostcode: orderData.shippingPostcode,
          metadata: orderData.metadata,
        });
        
        invoicesProcessed++;
      } catch (error) {
        const errorMsg = `Failed to process invoice ${invoice.id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
      }
    }
    
    log.info('Stripe sync completed', {
      paymentIntentsProcessed,
      invoicesProcessed,
      errors: errors.length,
    });
    
    return {
      paymentIntentsProcessed,
      invoicesProcessed,
      errors,
    };
  } catch (error) {
    log.error('Stripe sync failed', error as Error);
    throw error;
  }
}
