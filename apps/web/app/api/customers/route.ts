/**
 * Customers API Route
 * GET /api/customers - Get customers with filters
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../middleware';
import { logger } from '@/lib/logger';
import { z } from 'zod';
import type { Customer, PaginatedResponse } from '@/lib/types';

const querySchema = z.object({
  email: z.string().optional(),
  phone: z.string().optional(),
  name: z.string().optional(),
  city: z.union([z.string(), z.array(z.string())]).optional().transform(val => {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      // Handle comma-separated values
      const parsed = val.split(',').map(v => v.trim()).filter(Boolean);
      return parsed.length > 0 ? parsed : undefined;
    }
    return undefined;
  }),
  state: z.union([z.string(), z.array(z.string())]).optional().transform(val => {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      const parsed = val.split(',').map(v => v.trim()).filter(Boolean);
      return parsed.length > 0 ? parsed : undefined;
    }
    return undefined;
  }),
  country: z.union([z.string(), z.array(z.string())]).optional().transform(val => {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      const parsed = val.split(',').map(v => v.trim()).filter(Boolean);
      return parsed.length > 0 ? parsed : undefined;
    }
    return undefined;
  }),
  minRevenue: z.string().transform(Number).optional(),
  maxRevenue: z.string().transform(Number).optional(),
  minOrders: z.string().transform(Number).optional(),
  maxOrders: z.string().transform(Number).optional(),
  limit: z.string().transform(Number).default('100'),
  offset: z.string().transform(Number).default('0'),
  sortBy: z.enum(['name', 'email', 'phone', 'city', 'state', 'country', 'orders', 'revenue']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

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

    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    if (params.limit > 1000) {
      return NextResponse.json(
        { success: false, error: 'Limit cannot exceed 1000' },
        { status: 400 }
      );
    }

    let sql = `
      SELECT
        c.id, 
        c.email, 
        COALESCE(c.phone, co.customer_phone, oo.customer_phone) as phone,
        c.first_name as "firstName", 
        c.last_name as "lastName",
        c.company, 
        c.billing_country as "billingCountry", 
        c.billing_state as "billingState",
        c.billing_city as "billingCity", 
        c.billing_postcode as "billingPostcode",
        c.shipping_country as "shippingCountry", 
        c.shipping_state as "shippingState",
        c.shipping_city as "shippingCity", 
        c.shipping_postcode as "shippingPostcode",
        c.total_orders as "totalOrders", 
        c.total_revenue as "totalRevenue",
        c.first_order_date as "firstOrderDate", 
        c.last_order_date as "lastOrderDate",
        c.created_at as "createdAt", 
        c.updated_at as "updatedAt",
        cp.platforms as "platforms"
      FROM customers c
      LEFT JOIN LATERAL (
        SELECT customer_phone
        FROM custom_orders
        WHERE customer_id = c.id 
          AND customer_phone IS NOT NULL
          AND customer_phone != ''
        ORDER BY placed_at DESC
        LIMIT 1
      ) co ON true
      LEFT JOIN LATERAL (
        SELECT customer_phone
        FROM orders
        WHERE customer_id = c.id 
          AND customer_phone IS NOT NULL
          AND customer_phone != ''
        ORDER BY placed_at DESC
        LIMIT 1
      ) oo ON true
      LEFT JOIN LATERAL (
        SELECT ARRAY_AGG(DISTINCT s.platform) as platforms
        FROM orders o
        JOIN stores s ON s.id = o.store_id
        WHERE o.customer_id = c.id
      ) cp ON true
      WHERE c.organization_id = $1
    `;

    const queryParams: unknown[] = [organizationId];
    let paramIndex = 2;

    if (params.email) {
      sql += ` AND c.email ILIKE $${paramIndex}`;
      queryParams.push(`%${params.email}%`);
      paramIndex++;
    }

    if (params.phone) {
      // Search in customer.phone, custom_orders.customer_phone, and orders.customer_phone
      sql += ` AND (c.phone ILIKE $${paramIndex} OR co.customer_phone ILIKE $${paramIndex} OR oo.customer_phone ILIKE $${paramIndex})`;
      queryParams.push(`%${params.phone}%`);
      paramIndex++;
    }

    if (params.name) {
      sql += ` AND (c.first_name ILIKE $${paramIndex} OR c.last_name ILIKE $${paramIndex} OR CONCAT(c.first_name, ' ', c.last_name) ILIKE $${paramIndex})`;
      queryParams.push(`%${params.name}%`, `%${params.name}%`, `%${params.name}%`);
      paramIndex += 3;
    }

    if (params.minRevenue !== undefined) {
      sql += ` AND c.total_revenue >= $${paramIndex}`;
      queryParams.push(params.minRevenue);
      paramIndex++;
    }

    if (params.maxRevenue !== undefined) {
      sql += ` AND c.total_revenue <= $${paramIndex}`;
      queryParams.push(params.maxRevenue);
      paramIndex++;
    }

    if (params.minOrders !== undefined) {
      sql += ` AND c.total_orders >= $${paramIndex}`;
      queryParams.push(params.minOrders);
      paramIndex++;
    }

    if (params.maxOrders !== undefined) {
      sql += ` AND c.total_orders <= $${paramIndex}`;
      queryParams.push(params.maxOrders);
      paramIndex++;
    }

    if (params.city && Array.isArray(params.city) && params.city.length > 0) {
      const cityArray = params.city;
      const shippingPlaceholders = cityArray.map((_, i) => `$${paramIndex + i}`).join(', ');
      const billingPlaceholders = cityArray.map((_, i) => `$${paramIndex + cityArray.length + i}`).join(', ');
      sql += ` AND (c.shipping_city IN (${shippingPlaceholders}) OR c.billing_city IN (${billingPlaceholders}))`;
      queryParams.push(...cityArray, ...cityArray);
      paramIndex += cityArray.length * 2;
    }

    if (params.state && Array.isArray(params.state) && params.state.length > 0) {
      const stateArray = params.state;
      const shippingPlaceholders = stateArray.map((_, i) => `$${paramIndex + i}`).join(', ');
      const billingPlaceholders = stateArray.map((_, i) => `$${paramIndex + stateArray.length + i}`).join(', ');
      sql += ` AND (c.shipping_state IN (${shippingPlaceholders}) OR c.billing_state IN (${billingPlaceholders}))`;
      queryParams.push(...stateArray, ...stateArray);
      paramIndex += stateArray.length * 2;
    }

    if (params.country && Array.isArray(params.country) && params.country.length > 0) {
      const countryArray = params.country;
      const shippingPlaceholders = countryArray.map((_, i) => `$${paramIndex + i}`).join(', ');
      const billingPlaceholders = countryArray.map((_, i) => `$${paramIndex + countryArray.length + i}`).join(', ');
      sql += ` AND (c.shipping_country IN (${shippingPlaceholders}) OR c.billing_country IN (${billingPlaceholders}))`;
      queryParams.push(...countryArray, ...countryArray);
      paramIndex += countryArray.length * 2;
    }

    // Get total count
    const countSql = `SELECT COUNT(*) as count FROM (${sql}) as subquery`;
    const countResult = await queryOne<{ count: string }>(countSql, queryParams);
    const total = parseInt(countResult?.count || '0');

    // Determine sort column and order
    const sortOrder = params.sortOrder || 'desc';
    let orderBy = 'total_revenue DESC'; // default
    
    if (params.sortBy) {
      switch (params.sortBy) {
        case 'name':
          orderBy = `CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, '')) ${sortOrder.toUpperCase()}`;
          break;
        case 'email':
          orderBy = `email ${sortOrder.toUpperCase()} NULLS LAST`;
          break;
        case 'phone':
          orderBy = `COALESCE(c.phone, co.customer_phone, oo.customer_phone) ${sortOrder.toUpperCase()} NULLS LAST`;
          break;
        case 'city':
          orderBy = `COALESCE(shipping_city, billing_city) ${sortOrder.toUpperCase()} NULLS LAST`;
          break;
        case 'state':
          orderBy = `COALESCE(shipping_state, billing_state) ${sortOrder.toUpperCase()} NULLS LAST`;
          break;
        case 'country':
          orderBy = `COALESCE(shipping_country, billing_country) ${sortOrder.toUpperCase()} NULLS LAST`;
          break;
        case 'orders':
          orderBy = `total_orders ${sortOrder.toUpperCase()}`;
          break;
        case 'revenue':
          orderBy = `total_revenue ${sortOrder.toUpperCase()}`;
          break;
      }
    }

    // Get customers with pagination
    sql += ` ORDER BY ${orderBy} LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(params.limit, params.offset);

    const customers = await query<Customer>(sql, queryParams);

    // Debug: Log phone number statistics
    const customersWithPhone = customers.filter(c => c.phone && c.phone.trim() !== '').length;
    logger.debug('Customers API response', {
      totalCustomers: customers.length,
      customersWithPhone,
      context: 'api.customers',
    });
    if (customers.length > 0 && customersWithPhone === 0) {
      // Log first customer to debug
      const firstCustomer = customers[0];
      logger.debug('Sample customer without phone', {
        customerId: firstCustomer.id,
        email: firstCustomer.email,
        phone: firstCustomer.phone,
        context: 'api.customers',
      });
    }

    const response: PaginatedResponse<Customer> = {
      items: customers,
      total,
      limit: params.limit,
      offset: params.offset,
    };

    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (error) {
    console.error('Error fetching customers:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch customers',
      },
      { status: 500 }
    );
  }
}

