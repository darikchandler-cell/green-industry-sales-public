/**
 * Search API Route
 * GET /api/search - Full-text search across orders, custom orders, customers, SKUs, credentials
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../middleware';
import { z } from 'zod';

const querySchema = z.object({
  q: z.string().min(1),
  limit: z.string().transform(Number).default('50'),
});

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    if (params.limit > 100) {
      return NextResponse.json(
        { success: false, error: 'Limit cannot exceed 100' },
        { status: 400 }
      );
    }

    const searchTerm = `%${params.q}%`;

    // Search orders
    const orders = await query<{
      id: number;
      type: string;
      orderNumber: string | null;
      customerName: string | null;
      customerEmail: string | null;
      placedAt: Date;
      total: number;
    }>(
      `SELECT
        id,
        'order' as type,
        order_number as "orderNumber",
        customer_name as "customerName",
        customer_email as "customerEmail",
        placed_at as "placedAt",
        total_gross as total
      FROM orders
      WHERE 
        order_number ILIKE $1 OR
        customer_name ILIKE $1 OR
        customer_email ILIKE $1 OR
        external_order_id ILIKE $1
      ORDER BY placed_at DESC
      LIMIT $2`,
      [searchTerm, params.limit]
    );

    // Search custom orders
    const customOrders = await query<{
      id: number;
      type: string;
      orderType: string;
      customerName: string | null;
      customerEmail: string | null;
      placedAt: Date;
      total: number;
    }>(
      `SELECT
        id,
        'custom_order' as type,
        order_type as "orderType",
        customer_name as "customerName",
        customer_email as "customerEmail",
        placed_at as "placedAt",
        total_customer_paid as total
      FROM custom_orders
      WHERE 
        customer_name ILIKE $1 OR
        customer_email ILIKE $1 OR
        stripe_payment_intent_id ILIKE $1 OR
        stripe_invoice_id ILIKE $1 OR
        stripe_payment_link_id ILIKE $1
      ORDER BY placed_at DESC
      LIMIT $2`,
      [searchTerm, params.limit]
    );

    // Search customers
    const customers = await query<{
      id: number;
      type: string;
      name: string | null;
      email: string | null;
      phone: string | null;
      totalRevenue: number;
    }>(
      `SELECT
        id,
        'customer' as type,
        CONCAT(first_name, ' ', last_name) as name,
        email,
        phone,
        total_revenue as "totalRevenue"
      FROM customers
      WHERE 
        first_name ILIKE $1 OR
        last_name ILIKE $1 OR
        email ILIKE $1 OR
        phone ILIKE $1
      ORDER BY total_revenue DESC
      LIMIT $2`,
      [searchTerm, params.limit]
    );

    // Search SKUs
    const skus = await query<{
      normalizedSku: string;
      type: string;
      title: string | null;
    }>(
      `SELECT
        normalized_sku as "normalizedSku",
        'sku' as type,
        title
      FROM sku_catalog
      WHERE 
        normalized_sku ILIKE $1 OR
        title ILIKE $1
      LIMIT $2`,
      [searchTerm, params.limit]
    );

    // Search credentials (store names and provider types)
    const credentials = await query<{
      id: number;
      type: string;
      name: string;
      providerType: string;
      code: string;
      isActive: boolean;
    }>(
      `SELECT
        id,
        'credential' as type,
        name,
        provider_type as "providerType",
        code,
        is_active as "isActive"
      FROM credentials
      WHERE 
        name ILIKE $1 OR
        provider_type ILIKE $1 OR
        code ILIKE $1
      ORDER BY provider_type, name
      LIMIT $2`,
      [searchTerm, params.limit]
    );

    return NextResponse.json({
      success: true,
      data: {
        orders,
        customOrders,
        customers,
        skus,
        credentials,
      },
    });
  } catch (error) {
    console.error('Error searching:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Query parameter "q" is required', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to search',
      },
      { status: 500 }
    );
  }
}

