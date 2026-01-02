/**
 * Database Layer
 * 
 * Provides parameterized query interface and helper functions.
 * ALL SQL is parameterized to prevent injection attacks.
 */

import { neon } from '@neondatabase/serverless';
import { DatabaseError } from './utils/errors.js';
import { logger } from './utils/logger.js';
import type { Store, Order, OrderItem, SKUCatalog, PriceHistory, SyncLog, SyncCheckpoint, CustomOrder } from './models.js';

let sql: ReturnType<typeof neon> | null = null;

export function initDatabase(connectionString: string): void {
  sql = neon(connectionString);
  logger.info('Database connection initialized');
  
  // Test connection and alert on failure
  testConnection().catch(async (error) => {
    logger.error('Database connection test failed', error as Error);
    try {
      const { sendDatabaseFailureAlert } = await import('./monitoring/alerts.js');
      await sendDatabaseFailureAlert(error as Error);
    } catch {
      // Ignore alert failures
    }
  });
}

async function testConnection(): Promise<void> {
  if (!sql) {
    throw new DatabaseError('Database not initialized');
  }
  await sql('SELECT 1');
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
  customerId?: number | null;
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
  paymentProcessingFee?: number | null;
  customerEmail: string | null;
  customerName: string | null;
  customerPhone?: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
}): Promise<number> {
  const result = await query<{ id: number }>(
    `INSERT INTO orders (
      store_id, customer_id, external_order_id, order_number, status, placed_at, updated_at,
      currency, total_gross, total_tax, total_shipping, total_discount,
      shipping_cost_actual, shipping_profit, payment_processing_fee,
      customer_email, customer_name, customer_phone,
      shipping_country, shipping_state, shipping_city, shipping_postcode
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
    ON CONFLICT (store_id, external_order_id)
    DO UPDATE SET
      customer_id = COALESCE(EXCLUDED.customer_id, orders.customer_id),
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
      payment_processing_fee = COALESCE(EXCLUDED.payment_processing_fee, orders.payment_processing_fee),
      customer_email = EXCLUDED.customer_email,
      customer_name = EXCLUDED.customer_name,
      customer_phone = COALESCE(EXCLUDED.customer_phone, orders.customer_phone),
      shipping_country = EXCLUDED.shipping_country,
      shipping_state = EXCLUDED.shipping_state,
      shipping_city = EXCLUDED.shipping_city,
      shipping_postcode = EXCLUDED.shipping_postcode,
      updated_row_at = NOW()
    RETURNING id`,
    [
      order.storeId,
      order.customerId ?? null,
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
      order.paymentProcessingFee ?? null,
      order.customerEmail,
      order.customerName,
      order.customerPhone ?? null,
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
    const base = i * 8;
    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8})`;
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
    ) VALUES ${values}
    ON CONFLICT (order_id, raw_sku)
    DO UPDATE SET
      normalized_sku = EXCLUDED.normalized_sku,
      title = EXCLUDED.title,
      quantity = EXCLUDED.quantity,
      price_per_unit = EXCLUDED.price_per_unit,
      line_subtotal = EXCLUDED.line_subtotal,
      line_total = EXCLUDED.line_total`,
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
 * Add or update tracking numbers for an order
 */
export async function upsertOrderTrackingNumbers(
  orderId: number,
  trackingNumbers: Array<{
    trackingNumber: string;
    carrier?: string;
    status?: string;
    shippoTransactionId?: string;
    labelType?: 'outbound' | 'return';
  }>
): Promise<void> {
  if (trackingNumbers.length === 0) return;
  
  // Delete existing tracking numbers for this order
  await query(
    `DELETE FROM order_tracking_numbers WHERE order_id = $1`,
    [orderId]
  );
  
  // Insert new tracking numbers (filter out any with null/empty tracking numbers)
  for (const tn of trackingNumbers) {
    if (!tn.trackingNumber || !tn.trackingNumber.trim()) {
      continue; // Skip null or empty tracking numbers
    }
    await query(
      `INSERT INTO order_tracking_numbers (order_id, tracking_number, carrier, status, shippo_transaction_id, label_type)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (order_id, tracking_number) DO UPDATE
       SET carrier = EXCLUDED.carrier,
           status = EXCLUDED.status,
           shippo_transaction_id = EXCLUDED.shippo_transaction_id,
           label_type = EXCLUDED.label_type,
           updated_at = NOW()`,
      [
        orderId, 
        tn.trackingNumber, 
        tn.carrier || null, 
        tn.status || null, 
        tn.shippoTransactionId || null,
        tn.labelType || 'outbound'
      ]
    );
  }
}

/**
 * Get return labels for an order
 */
export async function getOrderReturnLabels(orderId: number): Promise<Array<{
  id: number;
  trackingNumber: string;
  carrier: string | null;
  status: string | null;
  shippoTransactionId: string | null;
  createdAt: Date;
}>> {
  return await query(
    `SELECT id, tracking_number, carrier, status, shippo_transaction_id, created_at
     FROM order_tracking_numbers
     WHERE order_id = $1 AND label_type = 'return'
     ORDER BY created_at ASC`,
    [orderId]
  );
}

/**
 * Get all tracking numbers for an order
 */
export async function getOrderTrackingNumbers(orderId: number): Promise<Array<{
  id: number;
  trackingNumber: string;
  carrier: string | null;
  status: string | null;
  shippoTransactionId: string | null;
  createdAt: Date;
}>> {
  return await query(
    `SELECT id, tracking_number, carrier, status, shippo_transaction_id, created_at
     FROM order_tracking_numbers
     WHERE order_id = $1
     ORDER BY created_at ASC`,
    [orderId]
  );
}

/**
 * Update shipping cost from Shippo for an order
 * Also stores multiple tracking numbers in the order_tracking_numbers table
 * Now handles separate outbound and return costs
 */
export async function updateOrderShippingCost(
  orderId: number,
  shippingCostActual: number,
  shippingProfit: number,
  shippoCredentialId?: number | null,
  trackingNumbers?: Array<{
    trackingNumber: string;
    carrier?: string;
    status?: string;
    shippoTransactionId?: string;
    labelType?: 'outbound' | 'return';
  }> | null,
  returnCost?: number | null
): Promise<void> {
  // Update the order with shipping cost, return cost, and credential
  await query(
    `UPDATE orders
     SET shipping_cost_actual = $1,
         shipping_profit = $2,
         return_cost = $5,
         shippo_credential_id = $4,
         updated_row_at = NOW()
     WHERE id = $3`,
    [shippingCostActual, shippingProfit, orderId, shippoCredentialId || null, returnCost || null]
  );
  
  // Store tracking numbers in the separate table
  if (trackingNumbers && trackingNumbers.length > 0) {
    await upsertOrderTrackingNumbers(orderId, trackingNumbers);
  }
}

/**
 * Get Shippo credential ID for a store
 * Returns the credential_id from shippo_store_associations for the given store
 */
export async function getShippoCredentialForStore(storeId: number): Promise<number | null> {
  const result = await query<{ credential_id: number }>(
    `SELECT credential_id
     FROM shippo_store_associations
     WHERE store_id = $1
     LIMIT 1`,
    [storeId]
  );
  
  return result.length > 0 ? result[0].credential_id : null;
}

// Customer Helpers
export async function findOrCreateCustomer(data: {
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  company?: string | null;
  billingCountry?: string | null;
  billingState?: string | null;
  billingCity?: string | null;
  billingPostcode?: string | null;
  shippingCountry?: string | null;
  shippingState?: string | null;
  shippingCity?: string | null;
  shippingPostcode?: string | null;
}): Promise<number> {
  // Try to find by email first, then phone
  let customer = null;
  
  if (data.email) {
    const result = await queryOne<{ id: number }>(
      `SELECT id FROM customers WHERE email = $1 LIMIT 1`,
      [data.email]
    );
    customer = result;
  }
  
  if (!customer && data.phone) {
    const result = await queryOne<{ id: number }>(
      `SELECT id FROM customers WHERE phone = $1 LIMIT 1`,
      [data.phone]
    );
    customer = result;
  }
  
  if (customer) {
    // Update existing customer
    await query(
      `UPDATE customers
       SET email = COALESCE($1, email),
           phone = COALESCE($2, phone),
           first_name = COALESCE($3, first_name),
           last_name = COALESCE($4, last_name),
           company = COALESCE($5, company),
           billing_country = COALESCE($6, billing_country),
           billing_state = COALESCE($7, billing_state),
           billing_city = COALESCE($8, billing_city),
           billing_postcode = COALESCE($9, billing_postcode),
           shipping_country = COALESCE($10, shipping_country),
           shipping_state = COALESCE($11, shipping_state),
           shipping_city = COALESCE($12, shipping_city),
           shipping_postcode = COALESCE($13, shipping_postcode),
           updated_at = NOW()
       WHERE id = $14`,
      [
        data.email,
        data.phone,
        data.firstName,
        data.lastName,
        data.company,
        data.billingCountry,
        data.billingState,
        data.billingCity,
        data.billingPostcode,
        data.shippingCountry,
        data.shippingState,
        data.shippingCity,
        data.shippingPostcode,
        customer.id,
      ]
    );
    return customer.id;
  }
  
  // Create new customer
  const result = await query<{ id: number }>(
    `INSERT INTO customers (
      email, phone, first_name, last_name, company,
      billing_country, billing_state, billing_city, billing_postcode,
      shipping_country, shipping_state, shipping_city, shipping_postcode
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING id`,
    [
      data.email,
      data.phone,
      data.firstName,
      data.lastName,
      data.company,
      data.billingCountry,
      data.billingState,
      data.billingCity,
      data.billingPostcode,
      data.shippingCountry,
      data.shippingState,
      data.shippingCity,
      data.shippingPostcode,
    ]
  );
  
  if (!result[0]) {
    throw new DatabaseError('Failed to create customer');
  }
  
  return result[0].id;
}

export async function updateCustomerStats(customerId: number): Promise<void> {
  await query(
    `UPDATE customers
     SET total_orders = (
       SELECT COUNT(*) FROM orders 
       WHERE customer_id = $1 
       AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
     ) + (
       SELECT COUNT(*) FROM custom_orders 
       WHERE customer_id = $1 
       AND status = 'paid'
     ),
     total_revenue = (
       SELECT COALESCE(SUM(total_gross), 0) FROM orders 
       WHERE customer_id = $1 
       AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
     ) + (
       SELECT COALESCE(SUM(total_customer_paid), 0) FROM custom_orders 
       WHERE customer_id = $1 
       AND status = 'paid'
     ),
     first_order_date = (
       SELECT MIN(placed_at) FROM (
         SELECT placed_at FROM orders 
         WHERE customer_id = $1 
         AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
         UNION ALL
         SELECT placed_at FROM custom_orders 
         WHERE customer_id = $1 
         AND status = 'paid'
       ) AS all_orders
     ),
     last_order_date = (
       SELECT MAX(placed_at) FROM (
         SELECT placed_at FROM orders 
         WHERE customer_id = $1 
         AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
         UNION ALL
         SELECT placed_at FROM custom_orders 
         WHERE customer_id = $1 
         AND status = 'paid'
       ) AS all_orders
     ),
     updated_at = NOW()
     WHERE id = $1`,
    [customerId]
  );
}

// Custom Order Helpers
export async function upsertCustomOrder(order: CustomOrder): Promise<number> {
  const result = await query<{ id: number }>(
    `INSERT INTO custom_orders (
      customer_id, stripe_payment_intent_id, stripe_invoice_id, stripe_paylink_id,
      order_type, status, placed_at, paid_at, currency,
      total_customer_paid, total_custom_paid, description,
      customer_email, customer_name, customer_phone,
      shipping_country, shipping_state, shipping_city, shipping_postcode,
      metadata
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
    ON CONFLICT (stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL
    DO UPDATE SET
      status = EXCLUDED.status,
      paid_at = EXCLUDED.paid_at,
      total_customer_paid = EXCLUDED.total_customer_paid,
      total_custom_paid = EXCLUDED.total_custom_paid,
      updated_at = NOW()
    ON CONFLICT (stripe_invoice_id) WHERE stripe_invoice_id IS NOT NULL
    DO UPDATE SET
      status = EXCLUDED.status,
      paid_at = EXCLUDED.paid_at,
      total_customer_paid = EXCLUDED.total_customer_paid,
      total_custom_paid = EXCLUDED.total_custom_paid,
      updated_at = NOW()
    RETURNING id`,
    [
      order.customerId,
      order.stripePaymentIntentId,
      order.stripeInvoiceId,
      order.stripePaylinkId,
      order.orderType,
      order.status,
      order.placedAt,
      order.paidAt,
      order.currency,
      order.totalCustomerPaid,
      order.totalCustomPaid,
      order.description,
      order.customerEmail,
      order.customerName,
      order.customerPhone,
      order.shippingCountry,
      order.shippingState,
      order.shippingCity,
      order.shippingPostcode,
      order.metadata ? JSON.stringify(order.metadata) : null,
    ]
  );
  
  if (!result[0]) {
    throw new DatabaseError('Failed to upsert custom order');
  }
  
  return result[0].id;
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

// Pricing Helpers
/**
 * Insert new pricing record with versioning
 * If a record with the same SKU+vendor+effective_from exists, skips insertion (idempotent)
 * If updating existing pricing, use insertSkuPricingVersion instead
 */
export async function insertSkuPricing(
  normalizedSku: string,
  vendor: string,
  cogsPrice: number,
  effectiveFrom: Date,
  effectiveTo: Date | null = null,
  source: string = 'csv_import'
): Promise<boolean> {
  // Use ON CONFLICT DO NOTHING to make it idempotent
  const result = await query<{ id: number }>(
    `INSERT INTO sku_pricing (
      normalized_sku, vendor, cogs_price, effective_from, effective_to, source
    ) VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (normalized_sku, vendor, effective_from) DO NOTHING
    RETURNING id`,
    [normalizedSku, vendor, cogsPrice, effectiveFrom, effectiveTo, source]
  );
  
  // Return true if inserted, false if conflict (already exists)
  return result.length > 0;
}

/**
 * Insert new pricing version (closes old records and creates new one)
 * This is for updates - it will close existing active records and create a new one
 */
export async function insertSkuPricingVersion(
  normalizedSku: string,
  vendor: string,
  cogsPrice: number,
  effectiveFrom: Date,
  effectiveTo: Date | null = null,
  source: string = 'csv_import'
): Promise<void> {
  // Close any existing active records for this SKU+vendor
  await query(
    `UPDATE sku_pricing
     SET effective_to = $1
     WHERE normalized_sku = $2
       AND vendor = $3
       AND (effective_to IS NULL OR effective_to > $1)`,
    [effectiveFrom, normalizedSku, vendor]
  );
  
  // Insert new record
  await insertSkuPricing(normalizedSku, vendor, cogsPrice, effectiveFrom, effectiveTo, source);
}

/**
 * Get lowest COGS for a SKU at a specific order date
 * Applies 5% reduction for orders from 2020-2024
 */
export async function getLowestCogsForSku(
  normalizedSku: string,
  orderDate: Date
): Promise<number> {
  const result = await queryOne<{ lowest_cogs: number }>(
    `SELECT get_lowest_cogs_for_sku($1, $2) AS lowest_cogs`,
    [normalizedSku, orderDate]
  );
  
  return result?.lowest_cogs || 0;
}

/**
 * Get COGS for an order item
 * Uses the order's placed_at date to determine pricing
 */
export async function getCogsForOrderItem(
  normalizedSku: string,
  orderDate: Date
): Promise<number> {
  return getLowestCogsForSku(normalizedSku, orderDate);
}

