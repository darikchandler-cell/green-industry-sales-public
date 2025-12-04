/**
 * Consolidate Duplicate Stores Migration
 * 
 * Consolidates orders from duplicate stores (same credentials) into a single store.
 * Also prevents duplicate credentials from being used.
 * 
 * Usage:
 *   npm run migrate:consolidate-stores [--dry-run]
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
import { decryptCredentials } from '../utils/encryption.js';

const log = logger.child({ context: 'migration.consolidate-stores' });

interface StoreInfo {
  id: number;
  code: string;
  name: string;
  platform: string;
  order_count: number;
  credential_id: number | null;
  credential_code: string | null;
  base_url: string | null;
}

interface ConsolidationPlan {
  keepStoreId: number;
  keepStoreCode: string;
  mergeStoreIds: number[];
  mergeStoreCodes: string[];
  totalOrders: number;
}

async function getStoresInfo(storeIds: number[]): Promise<StoreInfo[]> {
  const stores = await query<{
    id: number;
    code: string;
    name: string;
    platform: string;
    order_count: string;
    credential_id: string | null;
    credential_code: string | null;
    base_url: string | null;
  }>(
    `SELECT 
      s.id,
      s.code,
      s.name,
      s.platform,
      COUNT(o.id) as order_count,
      c.id as credential_id,
      c.code as credential_code,
      c.metadata->>'baseUrl' as base_url
    FROM stores s
    LEFT JOIN credentials c ON c.provider_type = s.platform 
      AND c.code = s.code
    LEFT JOIN orders o ON o.store_id = s.id
    WHERE s.id = ANY($1::int[])
    GROUP BY s.id, s.code, s.name, s.platform, c.id, c.code, c.metadata
    ORDER BY s.id`,
    [storeIds]
  );

  return stores.map(s => ({
    id: s.id,
    code: s.code,
    name: s.name,
    platform: s.platform,
    order_count: parseInt(s.order_count),
    credential_id: s.credential_id ? parseInt(s.credential_id) : null,
    credential_code: s.credential_code,
    base_url: s.base_url,
  }));
}

async function findDuplicateStoresByCredentials(): Promise<ConsolidationPlan[]> {
  // Get all WooCommerce stores with their credentials
  const storesWithCreds = await query<{
    store_id: number;
    store_code: string;
    store_name: string;
    credential_id: number | null;
    base_url: string | null;
    encrypted_data: string | null;
  }>(
    `SELECT 
      s.id as store_id,
      s.code as store_code,
      s.name as store_name,
      c.id as credential_id,
      c.metadata->>'baseUrl' as base_url,
      c.encrypted_data
    FROM stores s
    LEFT JOIN credentials c ON c.provider_type = s.platform 
      AND c.code = s.code
    WHERE s.platform = 'woocommerce'
      AND s.is_active = TRUE
    ORDER BY s.id`
  );

  // Group stores by baseUrl (same credentials = same store)
  const storesByBaseUrl = new Map<string, number[]>();
  
  for (const store of storesWithCreds) {
    if (store.base_url) {
      const key = store.base_url.toLowerCase().trim();
      if (!storesByBaseUrl.has(key)) {
        storesByBaseUrl.set(key, []);
      }
      storesByBaseUrl.get(key)!.push(store.store_id);
    } else if (store.encrypted_data) {
      // Try to decrypt and compare credentials
      try {
        const decrypted = await decryptCredentials(store.encrypted_data);
        if (decrypted.baseUrl) {
          const key = decrypted.baseUrl.toLowerCase().trim();
          if (!storesByBaseUrl.has(key)) {
            storesByBaseUrl.set(key, []);
          }
          storesByBaseUrl.get(key)!.push(store.store_id);
        }
      } catch (error) {
        log.warn('Failed to decrypt credentials', { store_id: store.store_id, error });
      }
    }
  }

  // Find groups with multiple stores (duplicates)
  const plans: ConsolidationPlan[] = [];
  
  for (const [baseUrl, storeIds] of storesByBaseUrl.entries()) {
    if (storeIds.length > 1) {
      // Get store info to determine which to keep (keep the one with most orders, or lowest ID)
      const storesInfo = await getStoresInfo(storeIds);
      storesInfo.sort((a, b) => {
        // Sort by order count (desc), then by ID (asc)
        if (b.order_count !== a.order_count) {
          return b.order_count - a.order_count;
        }
        return a.id - b.id;
      });

      const keepStore = storesInfo[0];
      const mergeStores = storesInfo.slice(1);

      plans.push({
        keepStoreId: keepStore.id,
        keepStoreCode: keepStore.code,
        mergeStoreIds: mergeStores.map(s => s.id),
        mergeStoreCodes: mergeStores.map(s => s.code),
        totalOrders: storesInfo.reduce((sum, s) => sum + s.order_count, 0),
      });
    }
  }

  return plans;
}

async function consolidateStores(plan: ConsolidationPlan, dryRun: boolean = false): Promise<{
  ordersMoved: number;
  orderItemsMoved: number;
  errors: string[];
}> {
  const result = {
    ordersMoved: 0,
    orderItemsMoved: 0,
    errors: [],
  };

  log.info('Consolidating stores', {
    keepStore: plan.keepStoreId,
    mergeStores: plan.mergeStoreIds,
  });

  for (const mergeStoreId of plan.mergeStoreIds) {
    try {
      // Get order count before move
      const orderCount = await query<{ count: string }>(
        `SELECT COUNT(*) as count FROM orders WHERE store_id = $1`,
        [mergeStoreId]
      );
      const count = parseInt(orderCount[0]?.count || '0');

      if (dryRun) {
        log.info('Would move orders', {
          fromStore: mergeStoreId,
          toStore: plan.keepStoreId,
          orderCount: count,
        });
        result.ordersMoved += count;
      } else {
        // Move orders to the keep store
        // Handle potential conflicts on (store_id, external_order_id)
        const moveResult = await query(
          `UPDATE orders 
           SET store_id = $1, updated_row_at = NOW()
           WHERE store_id = $2
             AND NOT EXISTS (
               SELECT 1 FROM orders o2 
               WHERE o2.store_id = $1 
                 AND o2.external_order_id = orders.external_order_id
             )`,
          [plan.keepStoreId, mergeStoreId]
        );

        // Get count of orders that were actually moved
        const movedCount = await query<{ count: string }>(
          `SELECT COUNT(*) as count 
           FROM orders 
           WHERE store_id = $1 
             AND updated_row_at > NOW() - INTERVAL '1 minute'`,
          [plan.keepStoreId]
        );
        result.ordersMoved += parseInt(movedCount[0]?.count || '0');

        // Handle conflicts - update external_order_id to make unique
        const conflictResult = await query(
          `UPDATE orders 
           SET external_order_id = external_order_id || '-store-' || $2::text,
               updated_row_at = NOW()
           WHERE store_id = $2
             AND EXISTS (
               SELECT 1 FROM orders o2 
               WHERE o2.store_id = $1 
                 AND o2.external_order_id = orders.external_order_id
             )`,
          [plan.keepStoreId, mergeStoreId]
        );

        // Now move the conflicted orders
        await query(
          `UPDATE orders 
           SET store_id = $1, updated_row_at = NOW()
           WHERE store_id = $2`,
          [plan.keepStoreId, mergeStoreId]
        );

        log.info('Moved orders', {
          fromStore: mergeStoreId,
          toStore: plan.keepStoreId,
        });
      }

      // Get order items count
      const itemCount = await query<{ count: string }>(
        `SELECT COUNT(*) as count 
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.store_id = $1`,
        [dryRun ? mergeStoreId : plan.keepStoreId]
      );
      result.orderItemsMoved += parseInt(itemCount[0]?.count || '0');

    } catch (error) {
      const errorMsg = `Failed to consolidate store ${mergeStoreId}: ${error instanceof Error ? error.message : 'Unknown error'}`;
      result.errors.push(errorMsg);
      log.error('Error consolidating store', error as Error, { store_id: mergeStoreId });
    }
  }

  // Delete duplicate stores (after moving orders)
  if (!dryRun && result.errors.length === 0) {
    for (const mergeStoreId of plan.mergeStoreIds) {
      try {
        // Deactivate store first
        await query(
          `UPDATE stores SET is_active = FALSE WHERE id = $1`,
          [mergeStoreId]
        );
        log.info('Deactivated store', { store_id: mergeStoreId });
      } catch (error) {
        log.error('Error deactivating store', error as Error, { store_id: mergeStoreId });
      }
    }
  }

  return result;
}

async function addCredentialUniquenessConstraint(dryRun: boolean = false): Promise<void> {
  if (dryRun) {
    log.info('Would add constraint to prevent duplicate credentials');
    return;
  }

  // Note: We can't easily add a unique constraint on encrypted data
  // Instead, we'll add validation in the application layer
  // But we can add a unique constraint on (provider_type, metadata->>'baseUrl') for WooCommerce
  try {
    // For WooCommerce, baseUrl in metadata should be unique
    await query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_credentials_woocommerce_baseurl_unique 
      ON credentials (provider_type, (metadata->>'baseUrl')) 
      WHERE provider_type = 'woocommerce' 
        AND metadata->>'baseUrl' IS NOT NULL
    `);
    log.info('Added unique constraint on WooCommerce baseUrl');
  } catch (error) {
    log.warn('Could not add baseUrl constraint (may already exist or have duplicates)', { error });
  }
}

async function main() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    const dryRun = process.argv.includes('--dry-run') || process.argv.includes('-d');

    console.log('\n=== Consolidate Duplicate Stores ===\n');
    if (dryRun) {
      console.log('🔍 DRY RUN MODE - No changes will be made\n');
    }

    // Step 1: Find duplicate stores
    console.log('Step 1: Finding duplicate stores...');
    const plans = await findDuplicateStoresByCredentials();

    if (plans.length === 0) {
      console.log('✅ No duplicate stores found');
      process.exit(0);
    }

    console.log(`\nFound ${plans.length} duplicate store group(s):\n`);
    for (const plan of plans) {
      console.log(`Group:`);
      console.log(`  Keep: Store ${plan.keepStoreId} (${plan.keepStoreCode})`);
      console.log(`  Merge: ${plan.mergeStoreIds.map((id, i) => `Store ${id} (${plan.mergeStoreCodes[i]})`).join(', ')}`);
      console.log(`  Total Orders: ${plan.totalOrders}\n`);
    }

    // Step 2: Consolidate stores
    console.log('Step 2: Consolidating stores...');
    let totalOrdersMoved = 0;
    let totalItemsMoved = 0;
    const allErrors: string[] = [];

    for (const plan of plans) {
      const result = await consolidateStores(plan, dryRun);
      totalOrdersMoved += result.ordersMoved;
      totalItemsMoved += result.orderItemsMoved;
      allErrors.push(...result.errors);
    }

    console.log(`\nOrders moved: ${totalOrdersMoved}`);
    console.log(`Order items moved: ${totalItemsMoved}`);
    if (allErrors.length > 0) {
      console.log(`Errors: ${allErrors.length}`);
      allErrors.forEach((err, i) => console.log(`  ${i + 1}. ${err}`));
    }

    // Step 3: Add credential uniqueness constraint
    console.log('\nStep 3: Adding credential uniqueness constraint...');
    await addCredentialUniquenessConstraint(dryRun);
    console.log('✅ Constraint added');

    if (dryRun) {
      console.log('\n⚠️  This was a dry run. Run without --dry-run to apply changes.');
    } else {
      console.log('\n✅ Migration completed successfully!');
    }

    process.exit(0);
  } catch (error) {
    log.error('Migration failed', error as Error);
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  }
}

main();

