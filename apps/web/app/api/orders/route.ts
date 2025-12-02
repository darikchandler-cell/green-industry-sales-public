/**
 * Orders API Route
 * GET /api/orders - Get orders with filters
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, ensureDatabaseConnection, testConnection } from '@/lib/db';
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
    // Pre-flight connection check
    try {
      await ensureDatabaseConnection();
    } catch (connectionError) {
      const connectionTest = await testConnection();
      const errorCode = (connectionError as any)?.code;
      
      logger.error('Database connection pre-flight check failed', connectionError instanceof Error ? connectionError : undefined, {
        context: 'api.orders',
        connectionTest,
        errorCode,
      });
      
      // Provide detailed error information
      const isDevelopment = process.env.NODE_ENV === 'development';
      const errorMessage = connectionError instanceof Error ? connectionError.message : 'Database connection failed';
      
      let userMessage = 'Database connection failed. Please check your database configuration.';
      let recoverySteps: string[] = [];
      
      if (errorCode === 'MISSING_ENV_VAR') {
        userMessage = 'Database configuration is missing. NEON_DATABASE_URL or DATABASE_URL environment variable is required.';
        recoverySteps = [
          'Check your Vercel project settings → Environment Variables',
          'Ensure NEON_DATABASE_URL (or DATABASE_URL) is set for the correct environment (Production/Preview/Development)',
          'If using local development, check your .env.local file',
          'Redeploy after adding the environment variable',
        ];
      } else if (errorCode === 'INVALID_CONNECTION_STRING') {
        userMessage = 'Database connection string format is invalid.';
        recoverySteps = [
          'Verify the database URL starts with postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requirestgres://',
          'Check for any extra spaces or characters in the connection string',
          'Ensure the connection string is properly escaped if needed',
        ];
      } else if (errorCode === 'CONNECTION_FAILED') {
        userMessage = 'Unable to connect to the database. This may be a temporary network issue.';
        recoverySteps = [
          'Check if your Neon database is running and accessible',
          'Verify your network connection',
          'Check Neon dashboard for any service alerts',
          'Try again in a few moments',
        ];
      }
      
      return NextResponse.json(
        {
          success: false,
          error: isDevelopment ? errorMessage : userMessage,
          ...(isDevelopment && {
            details: {
              errorCode,
              connectionTest,
              diagnostics: (connectionError as any)?.diagnostics,
            },
          }),
          ...(recoverySteps.length > 0 && { recoverySteps }),
        },
        { status: 503 } // Service Unavailable for connection issues
      );
    }
    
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
    const isDevelopment = process.env.NODE_ENV === 'development';
    const errorDetails = error instanceof Error ? {
      name: error.name,
      message: error.message,
      stack: isDevelopment ? error.stack : undefined,
      code: (error as any)?.code,
      diagnostics: (error as any)?.diagnostics,
    } : { error: String(error) };
    
    logger.error('Error fetching orders', error instanceof Error ? error : undefined, {
      context: 'api.orders',
      errorDetails,
    });
    
    // Handle validation errors
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    
    // Check if it's a database connection error
    const errorMessage = error instanceof Error ? error.message : 'Failed to fetch orders';
    const errorCode = (error as any)?.code;
    
    const isDatabaseError = errorCode === 'MISSING_ENV_VAR' ||
                           errorCode === 'INVALID_CONNECTION_STRING' ||
                           errorCode === 'CONNECTION_FAILED' ||
                           errorCode === 'QUERY_FAILED' ||
                           errorMessage.includes('NEON_DATABASE_URL') || 
                           errorMessage.includes('Database') ||
                           errorMessage.includes('connection') ||
                           errorMessage.includes('fetch') ||
                           errorMessage.includes('ECONNREFUSED') ||
                           errorMessage.includes('timeout') ||
                           errorMessage.includes('Failed to initialize');
    
    // Determine appropriate HTTP status code
    let statusCode = 500;
    if (errorCode === 'MISSING_ENV_VAR' || errorCode === 'INVALID_CONNECTION_STRING') {
      statusCode = 503; // Service Unavailable
    } else if (errorCode === 'CONNECTION_FAILED') {
      statusCode = 503;
    } else if (isDatabaseError) {
      statusCode = 503;
    }
    
    // Build user-friendly error message
    let userMessage = 'Failed to fetch orders';
    let recoverySteps: string[] = [];
    
    if (isDatabaseError) {
      if (errorCode === 'MISSING_ENV_VAR') {
        userMessage = 'Database configuration is missing.';
        recoverySteps = [
          'Check your environment variables (Vercel settings or .env.local)',
          'Ensure NEON_DATABASE_URL or DATABASE_URL is properly configured',
          'Redeploy after fixing the configuration',
        ];
      } else if (errorCode === 'INVALID_CONNECTION_STRING') {
        userMessage = 'Database connection string is invalid.';
        recoverySteps = [
          'Verify the database URL format (must start with postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requirestgres://)',
          'Check for any formatting issues in the connection string',
        ];
      } else if (errorCode === 'CONNECTION_FAILED') {
        userMessage = 'Unable to connect to the database.';
        recoverySteps = [
          'This may be a temporary network issue',
          'Check your Neon database status',
          'Try again in a few moments',
        ];
      } else {
        userMessage = 'Database connection failed. Please check your database configuration.';
        recoverySteps = [
          'Verify your database is accessible',
          'Check your network connection',
          'Review your database configuration',
        ];
      }
    }
    
    // In development, return more detailed error messages
    const detailedError = isDevelopment ? errorMessage : userMessage;
    
    return NextResponse.json(
      {
        success: false,
        error: detailedError,
        ...(isDevelopment && { 
          details: errorDetails,
          originalError: errorMessage,
        }),
        ...(recoverySteps.length > 0 && { recoverySteps }),
      },
      { status: statusCode }
    );
  }
}

