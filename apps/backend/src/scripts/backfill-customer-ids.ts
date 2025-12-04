/**
 * Backfill Customer IDs for Orders
 * 
 * Matches orders with customer_email to existing customers and updates customer_id
 */

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { logger } from '../utils/logger.js';
import { findOrCreateCustomer } from '../db/customers.js';

const log = logger.child({ operation: 'backfill_customer_ids' });

interface BackfillResult {
  ordersProcessed: number;
  ordersUpdated: number;
  customersCreated: number;
  errors: string[];
}

async function backfillCustomerIds(dryRun: boolean = false): Promise<BackfillResult> {
  log.info('Starting customer_id backfill', { dryRun });

  const result: BackfillResult = {
    ordersProcessed: 0,
    ordersUpdated: 0,
    customersCreated: 0,
    errors: [],
  };

  try {
    // Find orders without customer_id but with customer_email
    const ordersToFix = await query<{
      id: number;
      customer_email: string | null;
      customer_name: string | null;
      shipping_country: string | null;
      shipping_state: string | null;
      shipping_city: string | null;
      shipping_postcode: string | null;
    }>(
      `SELECT 
        id, customer_email, customer_name,
        shipping_country, shipping_state, shipping_city, shipping_postcode
      FROM orders
      WHERE customer_id IS NULL 
        AND customer_email IS NOT NULL
        AND customer_email != ''
      ORDER BY placed_at ASC`
    );

    log.info('Found orders to process', { count: ordersToFix.length });

    for (const order of ordersToFix) {
      result.ordersProcessed++;

      try {
        if (!order.customer_email) {
          continue;
        }

        // Try to find existing customer by email
        const existingCustomer = await query<{ id: number }>(
          `SELECT id FROM customers WHERE email = $1 LIMIT 1`,
          [order.customer_email.toLowerCase().trim()]
        );

        let customerId: number | null = null;

        if (existingCustomer.length > 0) {
          // Use existing customer
          customerId = existingCustomer[0].id;
          log.debug('Found existing customer', { orderId: order.id, customerId, email: order.customer_email });
        } else {
          // Create new customer
          if (!dryRun) {
            const nameParts = order.customer_name?.split(' ') || [];
            const firstName = nameParts[0] || null;
            const lastName = nameParts.slice(1).join(' ') || null;

            customerId = await findOrCreateCustomer({
              email: order.customer_email,
              firstName,
              lastName,
              shippingCountry: order.shipping_country,
              shippingState: order.shipping_state,
              shippingCity: order.shipping_city,
              shippingPostcode: order.shipping_postcode,
            });

            result.customersCreated++;
            log.debug('Created new customer', { orderId: order.id, customerId, email: order.customer_email });
          } else {
            log.debug('Would create customer', { orderId: order.id, email: order.customer_email });
            customerId = -1; // Placeholder for dry run
          }
        }

        // Update order with customer_id
        if (customerId && customerId > 0 && !dryRun) {
          await query(
            `UPDATE orders 
             SET customer_id = $1, updated_row_at = NOW()
             WHERE id = $2`,
            [customerId, order.id]
          );

          result.ordersUpdated++;
          log.debug('Updated order', { orderId: order.id, customerId });
        } else if (dryRun && customerId) {
          result.ordersUpdated++;
        }

      } catch (error) {
        const errorMsg = `Failed to process order ${order.id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        result.errors.push(errorMsg);
        log.error('Error processing order', error as Error, { orderId: order.id });
      }
    }

    log.info('Backfill completed', {
      ordersProcessed: result.ordersProcessed,
      ordersUpdated: result.ordersUpdated,
      customersCreated: result.customersCreated,
      errors: result.errors.length,
    });

    return result;
  } catch (error) {
    log.error('Backfill failed', error as Error);
    throw error;
  }
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);

    const dryRun = process.argv.includes('--dry-run') || process.argv.includes('-d');

    if (dryRun) {
      console.log('\n🔍 DRY RUN MODE - No changes will be made\n');
    }

    console.log('Starting customer_id backfill...\n');

    const result = await backfillCustomerIds(dryRun);

    console.log('\n' + '='.repeat(80));
    console.log('BACKFILL RESULTS');
    console.log('='.repeat(80) + '\n');

    console.log(`Orders processed: ${result.ordersProcessed}`);
    console.log(`Orders updated: ${result.ordersUpdated}`);
    console.log(`Customers created: ${result.customersCreated}`);
    console.log(`Errors: ${result.errors.length}`);

    if (result.errors.length > 0) {
      console.log('\nErrors:');
      result.errors.slice(0, 10).forEach(err => console.log(`  - ${err}`));
      if (result.errors.length > 10) {
        console.log(`  ... and ${result.errors.length - 10} more errors`);
      }
    }

    if (dryRun) {
      console.log('\n⚠️  This was a dry run. No changes were made.');
      console.log('Run without --dry-run to apply changes.\n');
    } else {
      console.log('\n✅ Backfill completed!\n');
    }

    process.exit(result.errors.length > 0 ? 1 : 0);
  } catch (error) {
    log.error('Backfill failed', error as Error);
    console.error('Error:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('backfill-customer-ids.ts')) {
  main();
}

export { backfillCustomerIds };

