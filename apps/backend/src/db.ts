/**
 * Database Layer
 * 
 * Provides parameterized query interface and helper functions.
 * ALL SQL is parameterized to prevent injection attacks.
 */

import { neon } from '@neondatabase/serverless';
import { DatabaseError } from './utils/errors.js';
import { logger } from './utils/logger.js';
import type { Store, Order, OrderItem, SKUCatalog, PriceHistory, SyncLog, SyncCheckpoint } from './models.js';

let sql: ReturnType<typeof neon> | null = null;

export function initDatabase(connectionString: string): void {
  sql = neon(connectionString);
  logger.info('Database connection initialized');
}

/**
 * Execute a parameterized query
 */
export async function query<T = unknown>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  if (!sql) {
    throw new DatabaseError('Database not initialized. Call initDatabase() first.');
  }
  
  try {
    const result = await sql(text, params);
    return result as T[];
  } catch (error) {
    logger.error('Database query failed', error as Error, { query: text.substring(0, 100) });
    throw new DatabaseError(
      `Query failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      error as Error
    );
  }
}

/**
 * Execute a query and return first row
 */
export async function queryOne<T = unknown>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const results = await query<T>(text, params);
  return results[0] || null;
}

/**
 * Execute a transaction
 */
export async function transaction<T>(
  callback: (tx: typeof query) => Promise<T>
): Promise<T> {
  if (!sql) {
    throw new DatabaseError('Database not initialized');
  }
  
  // Note: Neon serverless doesn't support explicit transactions
  // For production, consider using a connection pool with pg
  // For now, we'll execute sequentially
  return callback(query);
}

// Store Helpers
export async function upsertStore(
  platform: string,
  code: string,
  name: string
): Promise<number> {
  const result = await query<{ id: number }>(
    `INSERT INTO stores (platform, code, name)
     VALUES ($1, $2, $3)
     ON CONFLICT (platform, code)
     DO UPDATE SET name = EXCLUDED.name, is_active = TRUE
     RETURNING id`,
    [platform, code, name]
  );
  
  if (!result[0]) {
    throw new DatabaseError('Failed to upsert store');
  }
  
  return result[0].id;
}

export async function getStoreByCode(platform: string, code: string): Promise<Store | null> {
  return queryOne<Store>(
    `SELECT id, platform, code, name, is_active as "isActive", created_at as "createdAt"
     FROM stores
     WHERE platform = $1 AND code = $2`,
    [platform, code]
  );
}

// Order Helpers
export async function upsertOrder(order: {
  storeId: number;
  externalOrderId: string;
  orderNumber: string | null;
  status: string;
  placedAt: Date;
  updatedAt: Date;
  currency: string | null;
  totalGross: number | null;
  totalTax: number | null;
  totalShipping: number | null;
  totalDiscount: number | null;
  shippingCostActual?: number | null;
  shippingProfit?: number | null;
  customerEmail: string | null;
  customerName: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
}): Promise<number> {
  const result = await query<{ id: number }>(
    `INSERT INTO orders (
      store_id, external_order_id, order_number, status, placed_at, updated_at,
      currency, total_gross, total_tax, total_shipping, total_discount,
      shipping_cost_actual, shipping_profit,
      customer_email, customer_name,
      shipping_country, shipping_state, shipping_city, shipping_postcode
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
    ON CONFLICT (store_id, external_order_id)
    DO UPDATE SET
      order_number = EXCLUDED.order_number,
      status = EXCLUDED.status,
      placed_at = EXCLUDED.placed_at,
      updated_at = EXCLUDED.updated_at,
      currency = EXCLUDED.currency,
      total_gross = EXCLUDED.total_gross,
      total_tax = EXCLUDED.total_tax,
      total_shipping = EXCLUDED.total_shipping,
      total_discount = EXCLUDED.total_discount,
      shipping_cost_actual = COALESCE(EXCLUDED.shipping_cost_actual, orders.shipping_cost_actual),
      shipping_profit = COALESCE(EXCLUDED.shipping_profit, orders.shipping_profit),
      customer_email = EXCLUDED.customer_email,
      customer_name = EXCLUDED.customer_name,
      shipping_country = EXCLUDED.shipping_country,
      shipping_state = EXCLUDED.shipping_state,
      shipping_city = EXCLUDED.shipping_city,
      shipping_postcode = EXCLUDED.shipping_postcode,
      updated_row_at = NOW()
    RETURNING id`,
    [
      order.storeId,
      order.externalOrderId,
      order.orderNumber,
      order.status,
      order.placedAt,
      order.updatedAt,
      order.currency,
      order.totalGross,
      order.totalTax,
      order.totalShipping,
      order.totalDiscount,
      order.shippingCostActual ?? null,
      order.shippingProfit ?? null,
      order.customerEmail,
      order.customerName,
      order.shippingCountry,
      order.shippingState,
      order.shippingCity,
      order.shippingPostcode,
    ]
  );
  
  if (!result[0]) {
    throw new DatabaseError('Failed to upsert order');
  }
  
  return result[0].id;
}

export async function replaceOrderItems(
  orderId: number,
  items: Array<{
    rawSku: string;
    normalizedSku: string;
    title: string | null;
    quantity: number;
    pricePerUnit: number;
    lineSubtotal: number | null;
    lineTotal: number | null;
  }>
): Promise<void> {
  // Delete existing items
  await query('DELETE FROM order_items WHERE order_id = $1', [orderId]);
  
  // Insert new items
  if (items.length === 0) {
    return;
  }
  
  const values = items.map((_, i) => {
    const base = i * 7;
    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7})`;
  }).join(', ');
  
  const params = items.flatMap(item => [
    orderId,
    item.rawSku,
    item.normalizedSku,
    item.title,
    item.quantity,
    item.pricePerUnit,
    item.lineSubtotal,
    item.lineTotal,
  ]);
  
  await query(
    `INSERT INTO order_items (
      order_id, raw_sku, normalized_sku, title, quantity, price_per_unit, line_subtotal, line_total
    ) VALUES ${values}`,
    params
  );
}

// SKU Helpers
export async function upsertSKUCatalog(
  normalizedSku: string,
  rawExampleSku: string,
  title: string | null = null,
  category: string | null = null
): Promise<number> {
  const result = await query<{ id: number }>(
    `INSERT INTO sku_catalog (normalized_sku, raw_example_sku, title, category)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (normalized_sku)
     DO UPDATE SET
       raw_example_sku = COALESCE(EXCLUDED.raw_example_sku, sku_catalog.raw_example_sku),
       title = COALESCE(EXCLUDED.title, sku_catalog.title),
       category = COALESCE(EXCLUDED.category, sku_catalog.category),
       updated_at = NOW()
     RETURNING id`,
    [normalizedSku, rawExampleSku, title, category]
  );
  
  if (!result[0]) {
    throw new DatabaseError('Failed to upsert SKU catalog');
  }
  
  return result[0].id;
}

export async function upsertSKUAlias(
  rawSku: string,
  normalizedSku: string
): Promise<void> {
  await query(
    `INSERT INTO sku_aliases (raw_sku, normalized_sku)
     VALUES ($1, $2)
     ON CONFLICT (raw_sku, normalized_sku) DO NOTHING`,
    [rawSku, normalizedSku]
  );
}

// Sync Checkpoint Helpers
export async function getSyncCheckpoint(storeId: number): Promise<Date | null> {
  const result = await queryOne<{ last_synced_at: Date }>(
    `SELECT last_synced_at
     FROM sync_checkpoint
     WHERE store_id = $1`,
    [storeId]
  );
  
  return result?.last_synced_at || null;
}

export async function updateSyncCheckpoint(storeId: number, lastSyncedAt: Date): Promise<void> {
  await query(
    `INSERT INTO sync_checkpoint (store_id, last_synced_at)
     VALUES ($1, $2)
     ON CONFLICT (store_id)
     DO UPDATE SET last_synced_at = EXCLUDED.last_synced_at`,
    [storeId, lastSyncedAt]
  );
}

/**
 * Update shipping cost from Shippo for an order
 */
export async function updateOrderShippingCost(
  orderId: number,
  shippingCostActual: number,
  shippingProfit: number
): Promise<void> {
  await query(
    `UPDATE orders
     SET shipping_cost_actual = $1,
         shipping_profit = $2,
         updated_row_at = NOW()
     WHERE id = $3`,
    [shippingCostActual, shippingProfit, orderId]
  );
}

// Sync Log Helpers
export async function createSyncLog(
  runType: 'nightly_sync' | 'summary_email' | 'cogs_import'
): Promise<number> {
  const result = await query<{ id: number }>(
    `INSERT INTO sync_log (run_type, status)
     VALUES ($1, 'running')
     RETURNING id`,
    [runType]
  );
  
  if (!result[0]) {
    throw new DatabaseError('Failed to create sync log');
  }
  
  return result[0].id;
}

export async function updateSyncLog(
  logId: number,
  status: 'success' | 'partial' | 'failed',
  details?: Record<string, unknown>
): Promise<void> {
  await query(
    `UPDATE sync_log
     SET finished_at = NOW(), status = $1, details = $2
     WHERE id = $3`,
    [status, details ? JSON.stringify(details) : null, logId]
  );
}

