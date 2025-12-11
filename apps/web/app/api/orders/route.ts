/**
 * Orders API Route
 * GET /api/orders - Get orders with filters
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, ensureDatabaseConnection, testConnection } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../middleware';
import { logger } from '@/lib/logger';
import { z } from 'zod';
import type { Order, OrderItem, OrderWithItems, CustomOrder, PaginatedResponse } from '@/lib/types';

// Ensure this route uses Node.js runtime (not Edge) for Neon compatibility
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Increase timeout to 30 seconds for Vercel Pro plan (default is 10s for Hobby)
export const maxDuration = 30;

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
  marginFilter: z.enum(['negative', 'positive', 'zero']).optional(), // Filter by margin
  orderSource: z.enum(['platform', 'custom', 'all']).optional(), // Filter by order source
  limit: z.string().transform(Number).default('100'),
  offset: z.string().transform(Number).default('0'),
});

// Helper to normalize custom orders to OrderWithItems format
function normalizeCustomOrder(customOrder: CustomOrder): OrderWithItems & { isCustomOrder: boolean; orderType: string; description: string | null } {
  const orderNumber = customOrder.stripePaymentIntentId || 
                      customOrder.stripeInvoiceId || 
                      customOrder.stripePaylinkId ||
                      `custom-${customOrder.id}`;
  
  return {
    id: customOrder.id,
    storeId: 0, // Custom orders don't have a store
    customerId: customOrder.customerId,
    externalOrderId: customOrder.stripePaymentIntentId || customOrder.stripeInvoiceId || '',
    orderNumber,
    status: customOrder.status,
    placedAt: customOrder.placedAt,
    updatedAt: customOrder.updatedAt,
    currency: customOrder.currency,
    totalGross: customOrder.totalCustomerPaid,
    totalTax: 0,
    totalShipping: 0,
    totalDiscount: 0,
    shippingCostActual: 0,
    shippingProfit: 0,
    returnCost: null, // Custom orders don't have return costs
    trackingNumber: null, // Custom orders don't have tracking
    shippoCredentialId: null, // Custom orders don't use Shippo
    customerEmail: customOrder.customerEmail,
    customerName: customOrder.customerName,
    shippingCountry: customOrder.shippingCountry,
    shippingState: customOrder.shippingState,
    shippingCity: customOrder.shippingCity,
    shippingPostcode: customOrder.shippingPostcode,
    createdAt: customOrder.createdAt,
    updatedRowAt: customOrder.updatedAt,
    platform: null, // Custom orders don't have a platform (stripe is not a valid platform type)
    totalCogs: 0,
    platformFee: 0,
    netMargin: customOrder.totalCustomerPaid, // Full amount is margin for custom orders
    marginPercent: 100, // 100% margin for custom orders (no COGS)
    items: [],
    isCustomOrder: true, // Flag to identify custom orders in the UI
    orderType: customOrder.orderType, // 'paylink' or 'invoice'
    description: customOrder.description,
  };
}

// Helper function to fetch custom orders
async function handleCustomOrders(
  organizationId: number,
  params: {
    from?: string;
    to?: string;
    statuses?: string;
    customerEmail?: string;
    limit: number;
    offset: number;
  },
  requestStartTime: number
) {
  let customSql = `
    SELECT
      id, customer_id as "customerId",
      stripe_payment_intent_id as "stripePaymentIntentId",
      stripe_invoice_id as "stripeInvoiceId",
      stripe_payment_link_id as "stripePaylinkId",
      order_type as "orderType", status, placed_at as "placedAt",
      paid_at as "paidAt", currency, total_customer_paid as "totalCustomerPaid",
      total_custom_paid as "totalCustomPaid", description,
      customer_email as "customerEmail", customer_name as "customerName",
      customer_phone as "customerPhone", shipping_country as "shippingCountry",
      shipping_state as "shippingState", shipping_city as "shippingCity",
      shipping_postcode as "shippingPostcode", metadata,
      created_at as "createdAt", updated_at as "updatedAt"
    FROM custom_orders
    WHERE organization_id = $1
  `;

  const customQueryParams: unknown[] = [organizationId];
  let customParamIndex = 2;

  if (params.from) {
    customSql += ` AND placed_at >= $${customParamIndex}`;
    customQueryParams.push(new Date(params.from));
    customParamIndex++;
  }

  if (params.to) {
    const toDate = new Date(params.to);
    toDate.setHours(23, 59, 59, 999);
    customSql += ` AND placed_at <= $${customParamIndex}`;
    customQueryParams.push(toDate);
    customParamIndex++;
  }

  // Handle statuses filter for custom orders
  if (params.statuses) {
    const statusList = params.statuses.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (statusList.length > 0) {
      customSql += ` AND LOWER(status) = ANY($${customParamIndex})`;
      customQueryParams.push(statusList);
      customParamIndex++;
    }
  }

  if (params.customerEmail) {
    customSql += ` AND customer_email ILIKE $${customParamIndex}`;
    customQueryParams.push(`%${params.customerEmail}%`);
    customParamIndex++;
  }

  // Get count
  const countSql = `SELECT COUNT(*) as count FROM (${customSql}) as subquery`;
  const countResult = await queryOne<{ count: string }>(countSql, customQueryParams);
  const total = parseInt(countResult?.count || '0');

  // Get orders with pagination
  customSql += ` ORDER BY placed_at DESC LIMIT $${customParamIndex} OFFSET $${customParamIndex + 1}`;
  customQueryParams.push(params.limit, params.offset);

  const customOrders = await query<CustomOrder>(customSql, customQueryParams);
  
  // Normalize to OrderWithItems format
  const normalizedOrders = customOrders.map(normalizeCustomOrder);

  const totalDuration = Date.now() - requestStartTime;

  logger.info('Custom Orders API request completed', {
    context: 'api.orders.custom',
    totalDuration: `${totalDuration}ms`,
    orderCount: normalizedOrders.length,
    total,
  });

  return NextResponse.json({
    success: true,
    data: {
      items: normalizedOrders,
      total,
      limit: params.limit,
      offset: params.offset,
    } as PaginatedResponse<OrderWithItems>,
  });
}

// Helper to fetch custom orders for 'all' mode (returns just the items)
async function fetchCustomOrdersForCombined(
  organizationId: number,
  params: {
    from?: string;
    to?: string;
    statuses?: string;
    customerEmail?: string;
  }
): Promise<{ items: OrderWithItems[]; count: number }> {
  let customSql = `
    SELECT
      id, customer_id as "customerId",
      stripe_payment_intent_id as "stripePaymentIntentId",
      stripe_invoice_id as "stripeInvoiceId",
      stripe_payment_link_id as "stripePaylinkId",
      order_type as "orderType", status, placed_at as "placedAt",
      paid_at as "paidAt", currency, total_customer_paid as "totalCustomerPaid",
      total_custom_paid as "totalCustomPaid", description,
      customer_email as "customerEmail", customer_name as "customerName",
      customer_phone as "customerPhone", shipping_country as "shippingCountry",
      shipping_state as "shippingState", shipping_city as "shippingCity",
      shipping_postcode as "shippingPostcode", metadata,
      created_at as "createdAt", updated_at as "updatedAt"
    FROM custom_orders
    WHERE organization_id = $1
  `;

  const customQueryParams: unknown[] = [organizationId];
  let customParamIndex = 2;

  if (params.from) {
    customSql += ` AND placed_at >= $${customParamIndex}`;
    customQueryParams.push(new Date(params.from));
    customParamIndex++;
  }

  if (params.to) {
    const toDate = new Date(params.to);
    toDate.setHours(23, 59, 59, 999);
    customSql += ` AND placed_at <= $${customParamIndex}`;
    customQueryParams.push(toDate);
    customParamIndex++;
  }

  if (params.statuses) {
    const statusList = params.statuses.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (statusList.length > 0) {
      customSql += ` AND LOWER(status) = ANY($${customParamIndex})`;
      customQueryParams.push(statusList);
      customParamIndex++;
    }
  }

  if (params.customerEmail) {
    customSql += ` AND customer_email ILIKE $${customParamIndex}`;
    customQueryParams.push(`%${params.customerEmail}%`);
    customParamIndex++;
  }

  // Get count
  const countSql = `SELECT COUNT(*) as count FROM (${customSql}) as subquery`;
  const countResult = await queryOne<{ count: string }>(countSql, customQueryParams);
  const count = parseInt(countResult?.count || '0');

  // Get all custom orders (no pagination - we'll combine and paginate later)
  customSql += ` ORDER BY placed_at DESC`;

  const customOrders = await query<CustomOrder>(customSql, customQueryParams);
  
  return {
    items: customOrders.map(normalizeCustomOrder),
    count,
  };
}

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  const requestStartTime = Date.now();
  
  try {
    // Get session with organization
    const session = await getSessionWithOrg();
    if (!session?.user?.organizationId) {
      return NextResponse.json(
        { success: false, error: 'No organization found for user' },
        { status: 403 }
      );
    }
    const organizationId = session.user.organizationId;

    // Validate connection string exists (but don't test connection - let queries handle errors)
    const connectionString = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;
    if (!connectionString) {
      const isDevelopment = process.env.NODE_ENV === 'development';
      return NextResponse.json(
        {
          success: false,
          error: 'Database configuration is missing. NEON_DATABASE_URL or DATABASE_URL environment variable is required.',
          recoverySteps: [
            'Check your Vercel project settings → Environment Variables',
            'Ensure NEON_DATABASE_URL (or DATABASE_URL) is set for the correct environment',
            'If using local development, check your .env.local file',
            'Redeploy after adding the environment variable',
          ],
        },
        { status: 503 }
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

    // Handle custom orders only
    if (params.orderSource === 'custom') {
      return await handleCustomOrders(organizationId, params, requestStartTime);
    }

    // For 'all', we'll handle combined results at the end
    const includeCustomOrders = params.orderSource === 'all';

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
        o.updated_row_at as "updatedRowAt", s.platform,
        COALESCE(o.total_cogs, 0) as "totalCogs",
        COALESCE(o.platform_fee, 0) as "platformFee",
        o.net_margin as "netMargin"
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN stores s ON s.id = o.store_id
      WHERE s.organization_id = $1
    `;

    const queryParams: unknown[] = [organizationId];
    let paramIndex = 2;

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
    // Normalize statuses to lowercase for consistent matching
    if (params.status) {
      sql += ` AND LOWER(o.status) = LOWER($${paramIndex})`;
      queryParams.push(params.status.toLowerCase());
      paramIndex++;
    } else if (params.statuses) {
      const statusList = params.statuses.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      if (statusList.length > 0) {
        sql += ` AND LOWER(o.status) = ANY($${paramIndex})`;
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

    // Filter by margin (uses pre-calculated net_margin column)
    if (params.marginFilter) {
      switch (params.marginFilter) {
        case 'negative':
          sql += ` AND o.net_margin < 0`;
          break;
        case 'positive':
          sql += ` AND o.net_margin > 0`;
          break;
        case 'zero':
          sql += ` AND (o.net_margin = 0 OR o.net_margin IS NULL)`;
          break;
      }
    }

    // Optimize COUNT query - use COUNT(DISTINCT) directly instead of subquery
    // Build count query by replacing SELECT clause and removing ORDER BY/LIMIT
    // This avoids subquery overhead while maintaining the same WHERE conditions
    const countSql = sql
      .replace(
        /SELECT DISTINCT[\s\S]*?FROM orders o/,
        'SELECT COUNT(DISTINCT o.id) as count FROM orders o'
      )
      .replace(/\s+ORDER BY[\s\S]*$/, ''); // Remove any ORDER BY clause if present
    
    // Get orders with pagination (build query params for orders query separately)
    const ordersSql = sql + ` ORDER BY o.placed_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    const ordersQueryParams = [...queryParams, params.limit, params.offset];

    // Execute count and orders queries in parallel for better performance
    const countStartTime = Date.now();
    const ordersStartTime = Date.now();
    
    const [countResult, orders] = await Promise.all([
      // Count query with timeout protection
      Promise.race([
        queryOne<{ count: string }>(countSql, queryParams),
        new Promise<null>((_, reject) =>
          setTimeout(() => reject(new Error('Count query timeout (10s)')), 10000)
        ),
      ]),
      // Orders query with timeout protection
      Promise.race([
        query<Order>(ordersSql, ordersQueryParams),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Orders query timeout (15s)')), 15000)
        ),
      ]),
    ]);
    
    const countDuration = Date.now() - countStartTime;
    const ordersDuration = Date.now() - ordersStartTime;
    const total = parseInt(countResult?.count || '0');

    // Fix N+1 problem: Fetch all items for all orders in a single query
    const orderIds = orders.map(o => o.id);
    let items: OrderItem[] = [];
    
    if (orderIds.length > 0) {
      // Execute items query with timeout protection
      const itemsStartTime = Date.now();
      items = await Promise.race([
        query<OrderItem>(
          `SELECT
            id, order_id as "orderId", raw_sku as "rawSku",
            normalized_sku as "normalizedSku", title, quantity,
            price_per_unit as "pricePerUnit", line_subtotal as "lineSubtotal",
            line_total as "lineTotal", created_at as "createdAt"
          FROM order_items
          WHERE order_id = ANY($1::bigint[])
          ORDER BY order_id, id`,
          [orderIds]
        ),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Items query timeout (10s)')), 10000)
        ),
      ]);
      const itemsDuration = Date.now() - itemsStartTime;
      
      logger.info('Orders API query performance', {
        context: 'api.orders',
        countDuration: `${countDuration}ms`,
        ordersDuration: `${ordersDuration}ms`,
        itemsDuration: `${itemsDuration}ms`,
        orderCount: orders.length,
        itemCount: items.length,
      });
    }
    
    // Group items by order_id
    const itemsByOrderId = new Map<number, OrderItem[]>();
    for (const item of items) {
      const orderId = item.orderId;
      if (!itemsByOrderId.has(orderId)) {
        itemsByOrderId.set(orderId, []);
      }
      itemsByOrderId.get(orderId)!.push(item);
    }
    
    // Combine orders with their items and use pre-calculated margin
    const ordersWithItems: OrderWithItems[] = orders.map(order => {
      const totalCogs = parseFloat((order as any).totalCogs || '0');
      const platformFee = parseFloat((order as any).platformFee || '0');
      const netMargin = parseFloat((order as any).netMargin || '0');
      const totalGross = order.totalGross || 0;
      
      // Use pre-calculated net_margin for margin percent
      const marginPercent = totalGross > 0 
        ? (netMargin / totalGross) * 100 
        : 0;
      
      return {
        ...order,
        totalCogs,
        platformFee,
        netMargin,
        marginPercent,
        items: itemsByOrderId.get(order.id) || [],
        isCustomOrder: false, // Mark as platform order
      };
    });

    // If including custom orders, fetch and combine them
    let finalOrders = ordersWithItems;
    let finalTotal = total;

    if (includeCustomOrders) {
      const customOrdersResult = await fetchCustomOrdersForCombined(organizationId, {
        from: params.from,
        to: params.to,
        statuses: params.statuses,
        customerEmail: params.customerEmail,
      });

      // Combine all orders and sort by placedAt descending
      const allOrders = [...ordersWithItems, ...customOrdersResult.items];
      allOrders.sort((a, b) => new Date(b.placedAt).getTime() - new Date(a.placedAt).getTime());

      // Apply pagination to combined results
      finalOrders = allOrders.slice(params.offset, params.offset + params.limit);
      finalTotal = total + customOrdersResult.count;

      logger.info('Combined orders with custom orders', {
        context: 'api.orders.combined',
        platformOrders: ordersWithItems.length,
        customOrders: customOrdersResult.items.length,
        totalCombined: finalTotal,
      });
    }

    const totalDuration = Date.now() - requestStartTime;
    
    const response: PaginatedResponse<OrderWithItems> = {
      items: finalOrders,
      total: finalTotal,
      limit: params.limit,
      offset: params.offset,
    };

    logger.info('Orders API request completed', {
      context: 'api.orders',
      totalDuration: `${totalDuration}ms`,
      orderCount: finalOrders.length,
      total: finalTotal,
      limit: params.limit,
      offset: params.offset,
      includeCustomOrders,
    });

    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (error) {
    const totalDuration = Date.now() - requestStartTime;
    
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
      totalDuration: `${totalDuration}ms`,
      requestUrl: request.url,
    });
    
    // Handle validation errors
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    
    // Check if it's a database connection error or timeout
    const errorMessage = error instanceof Error ? error.message : 'Failed to fetch orders';
    const errorCode = (error as any)?.code;
    const isTimeout = errorMessage.includes('timeout') || errorMessage.includes('Timeout');
    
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
    if (isTimeout) {
      statusCode = 504; // Gateway Timeout
    } else if (errorCode === 'MISSING_ENV_VAR' || errorCode === 'INVALID_CONNECTION_STRING') {
      statusCode = 503; // Service Unavailable
    } else if (errorCode === 'CONNECTION_FAILED') {
      statusCode = 503;
    } else if (isDatabaseError) {
      statusCode = 503;
    }
    
    // Build user-friendly error message
    let userMessage = 'Failed to fetch orders';
    let recoverySteps: string[] = [];
    
    if (isTimeout) {
      userMessage = 'Request timed out. The query took too long to execute.';
      recoverySteps = [
        'Try reducing the limit parameter (e.g., limit=25 instead of 50)',
        'Add date filters to narrow the query scope',
        'Check if your database is experiencing high load',
        'Try again in a few moments',
      ];
    } else if (isDatabaseError) {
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

