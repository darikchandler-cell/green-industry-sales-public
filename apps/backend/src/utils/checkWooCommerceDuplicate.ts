/**
 * WooCommerce Deduplication Check
 * 
 * Checks if an order already exists in any WooCommerce store
 * by matching email, paid status, and date/time.
 */

import { query, queryOne } from '../db.js';
import { logger } from './logger.js';

const log = logger.child({ operation: 'check_woocommerce_duplicate' });

/**
 * Paid statuses that indicate an order was successfully paid
 */
const PAID_STATUSES = ['completed', 'processing', 'paid', 'success', 'successful', 'shipped', 'delivered'];

/**
 * Check if an order with the same email, paid status, and date/time exists in WooCommerce
 * 
 * @param customerEmail - Customer email address (case-insensitive match)
 * @param placedAt - Order placed date/time
 * @param timeWindowHours - Time window in hours to check for duplicates (default: 1 hour)
 * @returns true if duplicate found, false otherwise
 */
export async function checkWooCommerceDuplicate(
  customerEmail: string | null | undefined,
  placedAt: Date,
  timeWindowHours: number = 1
): Promise<boolean> {
  if (!customerEmail || !customerEmail.trim()) {
    // Can't check for duplicates without email
    return false;
  }

  const emailLower = customerEmail.trim().toLowerCase();
  const timeWindowMs = timeWindowHours * 60 * 60 * 1000;
  const windowStart = new Date(placedAt.getTime() - timeWindowMs);
  const windowEnd = new Date(placedAt.getTime() + timeWindowMs);

  try {
    const duplicate = await queryOne<{ count: string }>(
      `SELECT COUNT(*) as count
       FROM orders o
       JOIN stores s ON s.id = o.store_id
       WHERE LOWER(TRIM(o.customer_email)) = $1
         AND o.placed_at >= $2
         AND o.placed_at <= $3
         AND s.platform = 'woocommerce'
         AND LOWER(o.status) = ANY($4::text[])
       LIMIT 1`,
      [
        emailLower,
        windowStart,
        windowEnd,
        PAID_STATUSES.map(s => s.toLowerCase()),
      ]
    );

    const hasDuplicate = duplicate && parseInt(duplicate.count || '0') > 0;

    if (hasDuplicate) {
      log.info('Found WooCommerce duplicate', {
        email: emailLower,
        placedAt: placedAt.toISOString(),
        timeWindow: `${timeWindowHours} hours`,
      });
    }

    return hasDuplicate;
  } catch (error) {
    log.error('Error checking for WooCommerce duplicate', error as Error, {
      email: emailLower,
      placedAt: placedAt.toISOString(),
    });
    // On error, don't block the order (fail open)
    return false;
  }
}

