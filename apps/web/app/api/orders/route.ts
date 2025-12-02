/**
 * Orders API Route
 * GET /api/orders - Get orders with filters
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../middleware';
import { logger } from '@/lib/logger';
import { z } from 'zod';
import type { Order, OrderItem, OrderWithItems, PaginatedResponse } from '@/lib/types';

// Ensure this route uses Node.js runtime (not Edge) for Neon compatibility
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const querySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  orderId: z.string().transform(Number).optional(),
  storeId: z.string().transform(Number).optional(),
  customerId: z.string().transform(Number).optional(),
  sku: z.string().optional(),
  status: z.string().optional(),
  statuses: z.string().optional(), // Comma-separated list
  platform: z.string().optional(),
  platforms: z.string().optional(), // Comma-separated list
  customerEmail: z.string().optional(),
  limit: z.string().transform(Number).default('100'),
  offset: z.string().transform(Number).default('0'),
});

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    if (params.limit > 1000) {
      return NextResponse.json(
        { success: false, error: 'Limit cannot exceed 1000' },
        { status: 400 }
      );
    }

    let sql = `
      SELECT DISTINCT
        o.id, o.store_id as "storeId", o.customer_id as "customerId",
        o.external_order_id as "externalOrderId",
        o.order_number as "orderNumber", o.status, o.placed_at as "placedAt",
        o.updated_at as "updatedAt", o.currency, o.total_gross as "totalGross",
        o.total_tax as "totalTax", o.total_shipping as "totalShipping",
        o.total_discount as "totalDiscount", o.shipping_cost_actual as "shippingCostActual",
        o.shipping_profit as "shippingProfit", o.customer_email as "customerEmail",
        o.customer_name as "customerName", o.shipping_country as "shippingCountry",
        o.shipping_state as "shippingState", o.shipping_city as "shippingCity",
        o.shipping_postcode as "shippingPostcode", o.created_at as "createdAt",
        o.updated_row_at as "updatedRowAt"
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.orderId) {
      sql += ` AND o.id = $${paramIndex}`;
      queryParams.push(params.orderId);
      paramIndex++;
    }

    if (params.from) {
      sql += ` AND o.placed_at >= $${paramIndex}`;
      queryParams.push(new Date(params.from));
      paramIndex++;
    }

    if (params.to) {
      // Set to end of day (23:59:59.999) to include the full day
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      sql += ` AND o.placed_at <= $${paramIndex}`;
      queryParams.push(toDate);
      paramIndex++;
    }

    if (params.storeId) {
      sql += ` AND o.store_id = $${paramIndex}`;
      queryParams.push(params.storeId);
      paramIndex++;
    }

    if (params.customerId) {
      sql += ` AND o.customer_id = $${paramIndex}`;
      queryParams.push(params.customerId);
      paramIndex++;
    }

    if (params.sku) {
      sql += ` AND oi.normalized_sku = $${paramIndex}`;
      queryParams.push(params.sku.toUpperCase());
      paramIndex++;
    }

    // Handle single status or multiple statuses
    if (params.status) {
      sql += ` AND o.status = $${paramIndex}`;
      queryParams.push(params.status);
      paramIndex++;
    } else if (params.statuses) {
      const statusList = params.statuses.split(',').map(s => s.trim()).filter(Boolean);
      if (statusList.length > 0) {
        sql += ` AND o.status = ANY($${paramIndex})`;
        queryParams.push(statusList);
        paramIndex++;
      }
    }

    // Handle platform filter (via store join)
    if (params.platforms) {
      const platformList = params.platforms.split(',').map(p => p.trim()).filter(Boolean);
      if (platformList.length > 0) {
        sql += ` AND EXISTS (
          SELECT 1 FROM stores s 
          WHERE s.id = o.store_id 
          AND s.platform = ANY($${paramIndex})
        )`;
        queryParams.push(platformList);
        paramIndex++;
      }
    } else if (params.platform) {
      sql += ` AND EXISTS (
        SELECT 1 FROM stores s 
        WHERE s.id = o.store_id 
        AND s.platform = $${paramIndex}
      )`;
      queryParams.push(params.platform);
      paramIndex++;
    }

    if (params.customerEmail) {
      sql += ` AND o.customer_email ILIKE $${paramIndex}`;
      queryParams.push(`%${params.customerEmail}%`);
      paramIndex++;
    }

    // Get total count (before adding LIMIT/OFFSET)
    // Count distinct orders using the same WHERE conditions
    const countSql = `SELECT COUNT(DISTINCT o.id) as count FROM (${sql}) as subquery`;
    const countResult = await queryOne<{ count: string }>(countSql, queryParams);
    const total = parseInt(countResult?.count || '0');

    // Get orders with pagination
    sql += ` ORDER BY o.placed_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(params.limit, params.offset);

    const orders = await query<Order>(sql, queryParams);

    // Get items for each order
    const ordersWithItems: OrderWithItems[] = await Promise.all(
      orders.map(async (order) => {
        const items = await query<OrderItem>(
          `SELECT
            id, order_id as "orderId", raw_sku as "rawSku",
            normalized_sku as "normalizedSku", title, quantity,
            price_per_unit as "pricePerUnit", line_subtotal as "lineSubtotal",
            line_total as "lineTotal", created_at as "createdAt"
          FROM order_items
          WHERE order_id = $1
          ORDER BY id`,
          [order.id]
        );

        return {
          ...order,
          items,
        };
      })
    );

    const response: PaginatedResponse<OrderWithItems> = {
      items: ordersWithItems,
      total,
      limit: params.limit,
      offset: params.offset,
    };

    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (error) {
    // Log full error details for debugging
    const errorDetails = error instanceof Error ? {
      name: error.name,
      message: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    } : { error: String(error) };
    
    logger.error('Error fetching orders', error instanceof Error ? error : undefined, {
      context: 'api.orders',
      errorDetails,
    });
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    
    // Check if it's a database connection error
    const errorMessage = error instanceof Error ? error.message : 'Failed to fetch orders';
    const isDatabaseError = errorMessage.includes('NEON_DATABASE_URL') || 
                           errorMessage.includes('Database') ||
                           errorMessage.includes('connection') ||
                           errorMessage.includes('fetch') ||
                           errorMessage.includes('ECONNREFUSED') ||
                           errorMessage.includes('timeout');
    
    // In development, return more detailed error messages
    const detailedError = process.env.NODE_ENV === 'development' 
      ? errorMessage 
      : (isDatabaseError 
          ? 'Database connection failed. Please check your database configuration.'
          : 'Failed to fetch orders');
    
    return NextResponse.json(
      {
        success: false,
        error: detailedError,
        ...(process.env.NODE_ENV === 'development' && { details: errorDetails }),
      },
      { status: 500 }
    );
  }
}

