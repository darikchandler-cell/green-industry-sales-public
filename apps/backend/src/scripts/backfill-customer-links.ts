/**
 * Annual Backfill Script: Link Orders to Customers
 * 
 * Finds orders with customer_id IS NULL but have customer_email or customer_phone,
 * matches them to existing customers or creates new ones, and updates customer_id.
 * 
 * Designed to be run annually or on-demand.
 * 
 * Usage:
 *   npm run backfill-customer-links [--dry-run]
 */

import { initDatabase, query } from '../db.js';
import { findOrCreateCustomer } from '../db/customers.js';
import { normalizePhone } from '../utils/phoneNormalization.js';
import { logger } from '../utils/logger.js';
import { loadConfig } from '../config.js';

interface BackfillStats {
  ordersProcessed: number;
  ordersLinked: number;
  customersCreated: number;
  errors: string[];
}

async function backfillCustomerLinks(dryRun: boolean = false): Promise<BackfillStats> {
  const log = logger.child({ operation: 'backfill-customer-links', dryRun });
  log.info('Starting customer links backfill', { dryRun });
  
  const stats: BackfillStats = {
    ordersProcessed: 0,
    ordersLinked: 0,
    customersCreated: 0,
    errors: [],
  };
  
  try {
    // Find orders without customer_id but with email or phone
    const ordersToLink = await query<{
      id: number;
      customer_email: string | null;
      customer_phone: string | null;
      customer_name: string | null;
      shipping_country: string | null;
      shipping_state: string | null;
      shipping_city: string | null;
      shipping_postcode: string | null;
    }>(
      `SELECT 
        id, customer_email, customer_phone, customer_name,
        shipping_country, shipping_state, shipping_city, shipping_postcode
      FROM orders
      WHERE customer_id IS NULL
        AND (customer_email IS NOT NULL OR customer_phone IS NOT NULL)
      ORDER BY placed_at ASC`
    );
    
    log.info(`Found ${ordersToLink.length} orders to link`);
    stats.ordersProcessed = ordersToLink.length;
    
    if (ordersToLink.length === 0) {
      log.info('No orders to link');
      return stats;
    }
    
    // Track customers created to avoid double-counting
    const customersCreatedSet = new Set<number>();
    
    // Process each order
    for (let i = 0; i < ordersToLink.length; i++) {
      const order = ordersToLink[i];
      
      // Progress logging every 100 orders
      if (i % 100 === 0 && i > 0) {
        log.info(`Progress: ${i}/${ordersToLink.length} orders processed`, {
          linked: stats.ordersLinked,
          customersCreated: stats.customersCreated,
        });
      }
      
      try {
        // Normalize phone before matching
        const normalizedPhone = normalizePhone(order.customer_phone);
        
        if (!order.customer_email && !normalizedPhone) {
          // Skip orders without email or valid phone
          continue;
        }
        
        // Extract name parts
        const nameParts = order.customer_name?.split(' ') || [];
        const firstName = nameParts[0] || null;
        const lastName = nameParts.slice(1).join(' ') || null;
        
        // Find or create customer (this will normalize phone internally)
        const customerId = await findOrCreateCustomer({
          email: order.customer_email || null,
          phone: normalizedPhone,
          firstName,
          lastName,
          shippingCountry: order.shipping_country,
          shippingState: order.shipping_state,
          shippingCity: order.shipping_city,
          shippingPostcode: order.shipping_postcode,
        });
        
        // Check if this is a new customer (by checking if we've seen this ID before)
        if (!customersCreatedSet.has(customerId)) {
          // Check if customer was just created (has no orders yet or was created recently)
          const customerCheck = await query<{ created_at: Date; total_orders: number }>(
            `SELECT created_at, total_orders FROM customers WHERE id = $1`,
            [customerId]
          );
          
          if (customerCheck.length > 0) {
            const customer = customerCheck[0];
            // If customer has 0 orders or was created in the last minute, likely new
            if (customer.total_orders === 0 || 
                (Date.now() - customer.created_at.getTime()) < 60000) {
              customersCreatedSet.add(customerId);
              stats.customersCreated++;
            }
          }
        }
        
        // Update order with customer_id and normalized phone
        if (!dryRun) {
          await query(
            `UPDATE orders SET customer_id = $1, customer_phone = $2 WHERE id = $3`,
            [customerId, normalizedPhone, order.id]
          );
        }
        
        stats.ordersLinked++;
      } catch (error) {
        const errorMsg = `Failed to link order ${order.id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        stats.errors.push(errorMsg);
      }
    }
    
    log.info('Backfill completed', {
      ordersProcessed: stats.ordersProcessed,
      ordersLinked: stats.ordersLinked,
      customersCreated: stats.customersCreated,
      errors: stats.errors.length,
    });
    
    return stats;
  } catch (error) {
    log.error('Backfill failed', error as Error);
    throw error;
  }
}

/**
 * Main handler
 */
async function main(): Promise<void> {
  try {
    const dryRun = process.argv.includes('--dry-run');
    
    if (dryRun) {
      console.log('Running in DRY-RUN mode - no changes will be made');
    }
    
    // Load configuration
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Run backfill
    const stats = await backfillCustomerLinks(dryRun);
    
    // Print summary
    console.log('\n=== Backfill Summary ===');
    console.log(`Orders processed: ${stats.ordersProcessed}`);
    console.log(`Orders linked: ${stats.ordersLinked}`);
    console.log(`Customers created: ${stats.customersCreated}`);
    console.log(`Errors: ${stats.errors.length}`);
    
    if (stats.errors.length > 0) {
      console.log('\n=== Errors (first 10) ===');
      stats.errors.slice(0, 10).forEach((error, i) => {
        console.log(`${i + 1}. ${error}`);
      });
      if (stats.errors.length > 10) {
        console.log(`... and ${stats.errors.length - 10} more errors`);
      }
    }
    
    if (dryRun) {
      console.log('\n⚠️  DRY-RUN mode - no changes were made');
      console.log('Run without --dry-run to apply changes');
    }
    
    process.exit(stats.errors.length > 0 ? 1 : 0);
  } catch (error) {
    console.error('Backfill failed:', error);
    process.exit(1);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export { backfillCustomerLinks };

