/**
 * Custom Orders Database Operations
 * 
 * Handles Stripe paylinks and invoices (no SKU-level detail)
 */

import { query, queryOne } from '../db.js';
import type { CustomOrder } from '../models.js';
import { normalizeCountry, normalizeState } from '../utils/geographic.js';

/**
 * Upsert custom order (Stripe paylink or invoice)
 */
export async function upsertCustomOrder(order: {
  customerId?: number | null;
  stripePaymentIntentId?: string | null;
  stripeInvoiceId?: string | null;
  stripePaymentLinkId?: string | null;
  orderType: 'paylink' | 'invoice';
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  placedAt: Date;
  paidAt?: Date | null;
  currency: string;
  totalCustomerPaid: number;
  totalCustomPaid: number;
  description?: string | null;
  customerEmail?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  shippingCountry?: string | null;
  shippingState?: string | null;
  shippingCity?: string | null;
  shippingPostcode?: string | null;
  metadata?: Record<string, unknown> | null;
}): Promise<number> {
  // Try to find existing order by Stripe IDs
  let existing: CustomOrder | null = null;
  
  if (order.stripePaymentIntentId) {
    existing = await queryOne<CustomOrder>(
      `SELECT * FROM custom_orders WHERE stripe_payment_intent_id = $1`,
      [order.stripePaymentIntentId]
    );
  }
  
  if (!existing && order.stripeInvoiceId) {
    existing = await queryOne<CustomOrder>(
      `SELECT * FROM custom_orders WHERE stripe_invoice_id = $1`,
      [order.stripeInvoiceId]
    );
  }
  
  if (!existing && order.stripePaymentLinkId) {
    existing = await queryOne<CustomOrder>(
      `SELECT * FROM custom_orders WHERE stripe_payment_link_id = $1`,
      [order.stripePaymentLinkId]
    );
  }
  
  // Normalize country and state
  const normalizedCountry = order.shippingCountry ? normalizeCountry(order.shippingCountry) : null;
  const normalizedState = order.shippingState ? normalizeState(order.shippingState, normalizedCountry || undefined) : null;
  const shippingCountryValue = normalizedCountry !== 'Unknown' ? normalizedCountry : null;
  const shippingStateValue = normalizedState !== 'Unknown' ? normalizedState : null;
  
  if (existing) {
    // Update existing order
    await query(
      `UPDATE custom_orders SET
        customer_id = COALESCE($1, customer_id),
        order_type = $2,
        status = $3,
        placed_at = $4,
        paid_at = COALESCE($5, paid_at),
        currency = $6,
        total_customer_paid = $7,
        total_custom_paid = $8,
        description = COALESCE($9, description),
        customer_email = COALESCE($10, customer_email),
        customer_name = COALESCE($11, customer_name),
        customer_phone = COALESCE($12, customer_phone),
        shipping_country = COALESCE($13, shipping_country),
        shipping_state = COALESCE($14, shipping_state),
        shipping_city = COALESCE($15, shipping_city),
        shipping_postcode = COALESCE($16, shipping_postcode),
        metadata = COALESCE($17, metadata),
        updated_at = NOW()
      WHERE id = $18`,
      [
        order.customerId || null,
        order.orderType,
        order.status,
        order.placedAt,
        order.paidAt || null,
        order.currency,
        order.totalCustomerPaid,
        order.totalCustomPaid,
        order.description || null,
        order.customerEmail || null,
        order.customerName || null,
        order.customerPhone || null,
        shippingCountryValue,
        shippingStateValue,
        order.shippingCity || null,
        order.shippingPostcode || null,
        order.metadata ? JSON.stringify(order.metadata) : null,
        existing.id,
      ]
    );
    
    return existing.id;
  }
  
  // Create new order (using already normalized values from above)
  const result = await query<{ id: number }>(
    `INSERT INTO custom_orders (
      customer_id, stripe_payment_intent_id, stripe_invoice_id, stripe_payment_link_id,
      order_type, status, placed_at, paid_at, currency,
      total_customer_paid, total_custom_paid, description,
      customer_email, customer_name, customer_phone,
      shipping_country, shipping_state, shipping_city, shipping_postcode,
      metadata
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
    RETURNING id`,
    [
      order.customerId || null,
      order.stripePaymentIntentId || null,
      order.stripeInvoiceId || null,
      order.stripePaymentLinkId || null,
      order.orderType,
      order.status,
      order.placedAt,
      order.paidAt || null,
      order.currency,
      order.totalCustomerPaid,
      order.totalCustomPaid,
      order.description || null,
      order.customerEmail || null,
      order.customerName || null,
      order.customerPhone || null,
      shippingCountryValue,
      shippingStateValue,
      order.shippingCity || null,
      order.shippingPostcode || null,
      order.metadata ? JSON.stringify(order.metadata) : null,
    ]
  );
  
  return result[0].id;
}

/**
 * Upsert custom order item (line item with SKU)
 */
export async function upsertCustomOrderItem(item: {
  customOrderId: number;
  rawSku: string;
  normalizedSku: string;
  title?: string | null;
  quantity: number;
  pricePerUnit: number;
  lineTotal: number;
}): Promise<number> {
  const result = await query<{ id: number }>(
    `INSERT INTO custom_order_items (
      custom_order_id, raw_sku, normalized_sku, title, quantity, price_per_unit, line_total
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (custom_order_id, raw_sku)
    DO UPDATE SET
      normalized_sku = EXCLUDED.normalized_sku,
      title = EXCLUDED.title,
      quantity = EXCLUDED.quantity,
      price_per_unit = EXCLUDED.price_per_unit,
      line_total = EXCLUDED.line_total
    RETURNING id`,
    [
      item.customOrderId,
      item.rawSku,
      item.normalizedSku,
      item.title || null,
      item.quantity,
      item.pricePerUnit,
      item.lineTotal,
    ]
  );
  
  return result[0].id;
}

/**
 * Replace all items for a custom order (delete existing and insert new)
 */
export async function replaceCustomOrderItems(
  customOrderId: number,
  items: Array<{
    rawSku: string;
    normalizedSku: string;
    title?: string | null;
    quantity: number;
    pricePerUnit: number;
    lineTotal: number;
  }>
): Promise<void> {
  // Delete existing items
  await query(
    `DELETE FROM custom_order_items WHERE custom_order_id = $1`,
    [customOrderId]
  );
  
  // Insert new items
  if (items.length > 0) {
    const values = items.map((_, i) => {
      const base = i * 7;
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7})`;
    }).join(', ');
    
    const params: unknown[] = [];
    for (const item of items) {
      params.push(
        customOrderId,
        item.rawSku,
        item.normalizedSku,
        item.title || null,
        item.quantity,
        item.pricePerUnit,
        item.lineTotal
      );
    }
    
    await query(
      `INSERT INTO custom_order_items (
        custom_order_id, raw_sku, normalized_sku, title, quantity, price_per_unit, line_total
      ) VALUES ${values}`,
      params
    );
  }
}

/**
 * Get custom orders for a date range
 */
export async function getCustomOrders(
  from: Date,
  to: Date
): Promise<CustomOrder[]> {
  return await query<CustomOrder>(
    `SELECT * FROM custom_orders
     WHERE placed_at >= $1 AND placed_at <= $2
     ORDER BY placed_at DESC`,
    [from, to]
  );
}

/**
 * Get custom orders summary for a date range
 */
export async function getCustomOrdersSummary(
  from: Date,
  to: Date
): Promise<{
  totalOrders: number;
  totalCustomerPaid: number;
  totalCustomPaid: number;
  byType: Array<{ type: string; count: number; revenue: number }>;
}> {
  const fromStr = from.toISOString().split('T')[0];
  const toStr = to.toISOString().split('T')[0];
  
  const totals = await queryOne<{
    total_orders: string;
    total_customer_paid: string;
    total_custom_paid: string;
  }>(
    `SELECT
      COUNT(*) as total_orders,
      COALESCE(SUM(total_customer_paid), 0) as total_customer_paid,
      COALESCE(SUM(total_custom_paid), 0) as total_custom_paid
    FROM custom_orders
    WHERE placed_at >= $1::date AND placed_at <= $2::date
      AND status = 'paid'`,
    [fromStr, toStr]
  );
  
  const byType = await query<{
    order_type: string;
    count: string;
    revenue: string;
  }>(
    `SELECT
      order_type,
      COUNT(*) as count,
      COALESCE(SUM(total_customer_paid), 0) as revenue
    FROM custom_orders
    WHERE placed_at >= $1::date AND placed_at <= $2::date
      AND status = 'paid'
    GROUP BY order_type`,
    [fromStr, toStr]
  );
  
  return {
    totalOrders: parseInt(totals?.total_orders || '0'),
    totalCustomerPaid: parseFloat(totals?.total_customer_paid || '0'),
    totalCustomPaid: parseFloat(totals?.total_custom_paid || '0'),
    byType: byType.map(row => ({
      type: row.order_type,
      count: parseInt(row.count || '0'),
      revenue: parseFloat(row.revenue || '0'),
    })),
  };
}

