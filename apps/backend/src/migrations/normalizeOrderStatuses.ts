/**
 * Normalize Order Statuses Migration
 * 
 * Backfills existing orders in the database to use normalized status values.
 * Maps old status values (like 'completed', 'shipped', etc.) to new normalized values (like 'paid').
 * 
 * Usage:
 *   npm run migrate:normalize-statuses [--dry-run]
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

interface StatusMapping {
  oldStatus: string;
  newStatus: string;
  platform?: string; // Optional: platform-specific mapping
}

/**
 * Map old status values to new normalized values
 * This covers all the old status values that might exist in the database
 */
const STATUS_MAPPINGS: StatusMapping[] = [
  // Completed/Paid statuses → 'paid'
  { oldStatus: 'completed', newStatus: 'paid' },
  { oldStatus: 'shipped', newStatus: 'paid' },
  { oldStatus: 'delivered', newStatus: 'paid' },
  { oldStatus: 'success', newStatus: 'paid' },
  { oldStatus: 'successful', newStatus: 'paid' },
  { oldStatus: 'fulfilled', newStatus: 'paid' },
  
  // Processing statuses → 'processing' (already normalized)
  { oldStatus: 'processing', newStatus: 'processing' },
  { oldStatus: 'unshipped', newStatus: 'processing' },
  { oldStatus: 'partiallyshipped', newStatus: 'processing' },
  { oldStatus: 'acknowledged', newStatus: 'processing' },
  
  // Pending statuses → 'pending' (already normalized)
  { oldStatus: 'pending', newStatus: 'pending' },
  { oldStatus: 'created', newStatus: 'pending' },
  
  // Cancelled statuses → 'cancelled'
  { oldStatus: 'cancelled', newStatus: 'cancelled' },
  { oldStatus: 'canceled', newStatus: 'cancelled' },
  { oldStatus: 'unfulfillable', newStatus: 'cancelled' },
  { oldStatus: 'voided', newStatus: 'cancelled' },
  
  // Refunded → 'refunded' (already normalized)
  { oldStatus: 'refunded', newStatus: 'refunded' },
  
  // Failed → 'failed' (already normalized)
  { oldStatus: 'failed', newStatus: 'failed' },
  
  // On Hold → 'on_hold'
  { oldStatus: 'on-hold', newStatus: 'on_hold' },
  { oldStatus: 'on_hold', newStatus: 'on_hold' },
];

interface MigrationResult {
  ordersProcessed: number;
  ordersUpdated: number;
  statusBreakdown: Record<string, { old: number; new: number }>;
  errors: string[];
}

async function normalizeOrderStatuses(dryRun: boolean = false): Promise<MigrationResult> {
  const log = logger.child({ context: 'migration.normalize-statuses' });
  
  const result: MigrationResult = {
    ordersProcessed: 0,
    ordersUpdated: 0,
    statusBreakdown: {},
    errors: [],
  };

  try {
    log.info('Starting order status normalization', { dryRun });

    // Get all unique statuses in the database
    const currentStatuses = await query<{ status: string; count: string }>(
      `SELECT status, COUNT(*) as count
       FROM orders
       WHERE status IS NOT NULL
       GROUP BY status
       ORDER BY status`
    );

    log.info('Current status distribution', {
      statuses: currentStatuses.map(s => ({ status: s.status, count: parseInt(s.count) })),
    });

    // Build status mapping lookup (case-insensitive)
    const statusMap = new Map<string, string>();
    for (const mapping of STATUS_MAPPINGS) {
      const key = mapping.oldStatus.toLowerCase();
      if (!statusMap.has(key)) {
        statusMap.set(key, mapping.newStatus);
      }
    }

    // Process each status that needs updating
    for (const currentStatus of currentStatuses) {
      const statusLower = currentStatus.status.toLowerCase();
      const newStatus = statusMap.get(statusLower);

      // Skip if status is already normalized or doesn't need updating
      if (!newStatus || newStatus === statusLower) {
        log.debug('Skipping status (already normalized)', { status: currentStatus.status });
        continue;
      }

      const count = parseInt(currentStatus.count);
      result.ordersProcessed += count;

      // Initialize breakdown tracking
      if (!result.statusBreakdown[currentStatus.status]) {
        result.statusBreakdown[currentStatus.status] = { old: 0, new: 0 };
      }
      result.statusBreakdown[currentStatus.status].old = count;
      result.statusBreakdown[currentStatus.status].new = 0;

      try {
        if (dryRun) {
          log.info('Would update orders', {
            oldStatus: currentStatus.status,
            newStatus,
            count,
          });
          result.ordersUpdated += count;
          result.statusBreakdown[currentStatus.status].new = count;
        } else {
          // Update orders with this status
          const updateResult = await query(
            `UPDATE orders 
             SET status = $1, updated_row_at = NOW()
             WHERE LOWER(status) = $2`,
            [newStatus, statusLower]
          );

          // Note: PostgreSQL UPDATE doesn't return count directly, so we use the known count
          result.ordersUpdated += count;
          result.statusBreakdown[currentStatus.status].new = count;

          log.info('Updated orders', {
            oldStatus: currentStatus.status,
            newStatus,
            count,
          });
        }
      } catch (error) {
        const errorMsg = `Failed to update status ${currentStatus.status} → ${newStatus}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        result.errors.push(errorMsg);
        log.error('Error updating status', error as Error, {
          oldStatus: currentStatus.status,
          newStatus,
        });
      }
    }

    // Also handle any statuses that might be in mixed case or have variations
    // Update any status that matches our mapping (case-insensitive)
    if (!dryRun) {
      for (const mapping of STATUS_MAPPINGS) {
        if (mapping.oldStatus.toLowerCase() !== mapping.newStatus.toLowerCase()) {
          try {
            await query(
              `UPDATE orders 
               SET status = $1, updated_row_at = NOW()
               WHERE LOWER(status) = $2
                 AND status != $1`,
              [mapping.newStatus, mapping.oldStatus.toLowerCase()]
            );
          } catch (error) {
            log.error('Error in final status update pass', error as Error, {
              oldStatus: mapping.oldStatus,
              newStatus: mapping.newStatus,
            });
          }
        }
      }
    }

    log.info('Order status normalization completed', {
      ordersProcessed: result.ordersProcessed,
      ordersUpdated: result.ordersUpdated,
      errors: result.errors.length,
      breakdown: result.statusBreakdown,
    });

    return result;
  } catch (error) {
    log.error('Migration failed', error as Error);
    throw error;
  }
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    const dryRun = process.argv.includes('--dry-run') || process.argv.includes('-d');

    console.log('\n=== Order Status Normalization Migration ===\n');
    if (dryRun) {
      console.log('🔍 DRY RUN MODE - No changes will be made\n');
    }

    const result = await normalizeOrderStatuses(dryRun);

    console.log('\n=== Migration Results ===');
    console.log(`Orders Processed: ${result.ordersProcessed}`);
    console.log(`Orders Updated: ${result.ordersUpdated}`);
    console.log(`Errors: ${result.errors.length}`);

    if (Object.keys(result.statusBreakdown).length > 0) {
      console.log('\n=== Status Breakdown ===');
      for (const [oldStatus, breakdown] of Object.entries(result.statusBreakdown)) {
        const newStatus = STATUS_MAPPINGS.find(m => m.oldStatus.toLowerCase() === oldStatus.toLowerCase())?.newStatus || 'unknown';
        console.log(`  ${oldStatus} → ${newStatus}: ${breakdown.old} orders`);
      }
    }

    if (result.errors.length > 0) {
      console.log('\n=== Errors ===');
      result.errors.forEach((error, index) => {
        console.log(`  ${index + 1}. ${error}`);
      });
    }

    if (dryRun) {
      console.log('\n⚠️  This was a dry run. Run without --dry-run to apply changes.');
    } else {
      console.log('\n✅ Migration completed successfully!');
    }

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  }
}

// Run if called directly
main();

export { normalizeOrderStatuses };

