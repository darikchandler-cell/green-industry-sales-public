/**
 * Customers API Route
 * GET /api/customers - Get customers with filters
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../middleware';
import { z } from 'zod';
import type { Customer, PaginatedResponse } from '@/lib/types';

const querySchema = z.object({
  email: z.string().optional(),
  phone: z.string().optional(),
  name: z.string().optional(),
  minRevenue: z.string().transform(Number).optional(),
  maxRevenue: z.string().transform(Number).optional(),
  minOrders: z.string().transform(Number).optional(),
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
      SELECT
        id, email, phone, first_name as "firstName", last_name as "lastName",
        company, billing_country as "billingCountry", billing_state as "billingState",
        billing_city as "billingCity", billing_postcode as "billingPostcode",
        shipping_country as "shippingCountry", shipping_state as "shippingState",
        shipping_city as "shippingCity", shipping_postcode as "shippingPostcode",
        total_orders as "totalOrders", total_revenue as "totalRevenue",
        first_order_date as "firstOrderDate", last_order_date as "lastOrderDate",
        created_at as "createdAt", updated_at as "updatedAt"
      FROM customers
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.email) {
      sql += ` AND email ILIKE $${paramIndex}`;
      queryParams.push(`%${params.email}%`);
      paramIndex++;
    }

    if (params.phone) {
      sql += ` AND phone ILIKE $${paramIndex}`;
      queryParams.push(`%${params.phone}%`);
      paramIndex++;
    }

    if (params.name) {
      sql += ` AND (first_name ILIKE $${paramIndex} OR last_name ILIKE $${paramIndex} OR CONCAT(first_name, ' ', last_name) ILIKE $${paramIndex})`;
      queryParams.push(`%${params.name}%`, `%${params.name}%`, `%${params.name}%`);
      paramIndex += 3;
    }

    if (params.minRevenue !== undefined) {
      sql += ` AND total_revenue >= $${paramIndex}`;
      queryParams.push(params.minRevenue);
      paramIndex++;
    }

    if (params.maxRevenue !== undefined) {
      sql += ` AND total_revenue <= $${paramIndex}`;
      queryParams.push(params.maxRevenue);
      paramIndex++;
    }

    if (params.minOrders !== undefined) {
      sql += ` AND total_orders >= $${paramIndex}`;
      queryParams.push(params.minOrders);
      paramIndex++;
    }

    // Get total count
    const countSql = `SELECT COUNT(*) as count FROM (${sql}) as subquery`;
    const countResult = await queryOne<{ count: string }>(countSql, queryParams);
    const total = parseInt(countResult?.count || '0');

    // Get customers with pagination
    sql += ` ORDER BY total_revenue DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(params.limit, params.offset);

    const customers = await query<Customer>(sql, queryParams);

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

