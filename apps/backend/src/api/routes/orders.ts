/**
 * Orders API Routes
 * 
 * Endpoints for querying raw sales data with all essential fields.
 */

import { Router, Request, Response } from 'express';
import { query, queryOne } from '../../db.js';
import { APIError, ValidationError } from '../../utils/errors.js';
import type { Order, OrderItem, OrderWithItems, PaginatedResponse } from '../../models.js';

const router = Router();

/**
 * GET /orders
 * Query orders with filtering by date range, store, SKU
 */
router.get('/', async (req: Request, res: Response) => {
  const from = req.query.from as string | undefined;
  const to = req.query.to as string | undefined;
  const storeId = req.query.storeId ? parseInt(req.query.storeId as string) : undefined;
  const sku = req.query.sku as string | undefined;
  const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;
  const offset = req.query.offset ? parseInt(req.query.offset as string) : 0;
  
  if (limit > 1000) {
    throw new ValidationError('Limit cannot exceed 1000');
  }
  
  let sql = `
    SELECT DISTINCT
      o.id, o.store_id as "storeId", o.external_order_id as "externalOrderId",
      o.order_number as "orderNumber", o.status, o.placed_at as "placedAt",
      o.updated_at as "updatedAt", o.currency, o.total_gross as "totalGross",
      o.total_tax as "totalTax", o.total_shipping as "totalShipping",
      o.total_discount as "totalDiscount", o.customer_email as "customerEmail",
      o.customer_name as "customerName", o.shipping_country as "shippingCountry",
      o.shipping_state as "shippingState", o.shipping_city as "shippingCity",
      o.shipping_postcode as "shippingPostcode"
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
    WHERE 1=1
  `;
  
  const params: unknown[] = [];
  let paramIndex = 1;
  
  if (from) {
    sql += ` AND o.placed_at >= $${paramIndex}`;
    params.push(new Date(from));
    paramIndex++;
  }
  
  if (to) {
    sql += ` AND o.placed_at <= $${paramIndex}`;
    params.push(new Date(to));
    paramIndex++;
  }
  
  if (storeId) {
    sql += ` AND o.store_id = $${paramIndex}`;
    params.push(storeId);
    paramIndex++;
  }
  
  if (sku) {
    sql += ` AND oi.normalized_sku = $${paramIndex}`;
    params.push(sku.toUpperCase());
    paramIndex++;
  }
  
  // Get total count (build count query before adding pagination)
  // The subquery selects o.id as "id", so we count distinct id from the subquery result
  const countQuery = `SELECT COUNT(DISTINCT id) as count FROM (${sql}) as subquery`;
  const countResult = await queryOne<{ count: string }>(countQuery, params);
  const total = countResult ? parseInt(countResult.count || '0', 10) : 0;
  
  // Get orders with pagination
  sql += ` ORDER BY o.placed_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
  params.push(limit, offset);
  
  const orders = await query<Order>(sql, params);
  
  // Fetch all items for all orders in a single query (fixes N+1 problem)
  const orderIds = orders.map(o => o.id);
  let items: OrderItem[] = [];
  
  if (orderIds.length > 0) {
    items = await query<OrderItem>(
      `SELECT
        id, order_id as "orderId", raw_sku as "rawSku",
        normalized_sku as "normalizedSku", title, quantity,
        price_per_unit as "pricePerUnit", line_subtotal as "lineSubtotal",
        line_total as "lineTotal"
      FROM order_items
      WHERE order_id = ANY($1::bigint[])
      ORDER BY order_id, id`,
      [orderIds]
    );
  }
  
  // Group items by order_id
  const itemsByOrderId = new Map<number, OrderItem[]>();
  for (const item of items) {
    const orderId = item.orderId;
    if (!itemsByOrderId.has(orderId)) {
      itemsByOrderId.set(orderId, []);
    }
    itemsByOrderId.get(orderId)!.push({
      ...item,
      createdAt: new Date(),
    });
  }
  
  // Combine orders with their items
  const ordersWithItems: OrderWithItems[] = orders.map(order => ({
    ...order,
    items: itemsByOrderId.get(order.id) || [],
  }));
  
  const response: PaginatedResponse<OrderWithItems> = {
    items: ordersWithItems,
    total,
    limit,
    offset,
  };
  
  res.json({
    success: true,
    data: response,
  });
});

/**
 * GET /orders/:orderId
 * Get single order with all items
 */
router.get('/:orderId', async (req: Request, res: Response) => {
  const orderId = parseInt(req.params.orderId);
  
  if (isNaN(orderId)) {
    throw new ValidationError('Invalid order ID');
  }
  
  const order = await queryOne<Order>(
    `SELECT
      id, store_id as "storeId", external_order_id as "externalOrderId",
      order_number as "orderNumber", status, placed_at as "placedAt",
      updated_at as "updatedAt", currency, total_gross as "totalGross",
      total_tax as "totalTax", total_shipping as "totalShipping",
      total_discount as "totalDiscount", customer_email as "customerEmail",
      customer_name as "customerName", shipping_country as "shippingCountry",
      shipping_state as "shippingState", shipping_city as "shippingCity",
      shipping_postcode as "shippingPostcode"
    FROM orders
    WHERE id = $1`,
    [orderId]
  );
  
  if (!order) {
    throw new APIError('Order not found', 404);
  }
  
  const items = await query<OrderItem>(
    `SELECT
      id, order_id as "orderId", raw_sku as "rawSku",
      normalized_sku as "normalizedSku", title, quantity,
      price_per_unit as "pricePerUnit", line_subtotal as "lineSubtotal",
      line_total as "lineTotal"
    FROM order_items
    WHERE order_id = $1
    ORDER BY id`,
    [orderId]
  );
  
  const orderWithItems: OrderWithItems = {
    ...order,
    items: items.map(item => ({
      ...item,
      createdAt: new Date(),
    })),
  };
  
  res.json({
    success: true,
    data: orderWithItems,
  });
});

export default router;

