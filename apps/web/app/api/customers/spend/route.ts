/**
 * Customer Total Spend API Endpoint
 * 
 * GET /api/customers/spend?email=... or ?phone=...
 * 
 * Returns customer details and aggregated spend data across all stores.
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

// Phone normalization function (same as backend)
function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  
  // Remove all non-digit characters
  const digitsOnly = phone.replace(/\D/g, '');
  
  // Return null if empty or too short (less than 7 digits is likely invalid)
  if (digitsOnly.length < 7) {
    return null;
  }
  
  // Return null if too long (more than 15 digits per ITU-T E.164 standard)
  if (digitsOnly.length > 15) {
    return null;
  }
  
  return digitsOnly;
}

const querySchema = z.object({
  email: z.string().optional(),
  phone: z.string().optional(),
});

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));
    
    const email = params.email;
    const phone = params.phone;
    
    if (!email && !phone) {
      return NextResponse.json(
        { success: false, error: 'Either email or phone parameter is required' },
        { status: 400 }
      );
    }
    
    // Normalize phone if provided
    const normalizedPhone = phone ? normalizePhone(phone) : undefined;
    
    if (phone && !normalizedPhone) {
      return NextResponse.json(
        { success: false, error: 'Invalid phone number format' },
        { status: 400 }
      );
    }
    
    // Find customer by email or normalized phone
    let customer = null;
    
    if (email) {
      customer = await queryOne<{
        id: number;
        email: string | null;
        phone: string | null;
        first_name: string | null;
        last_name: string | null;
        company: string | null;
        total_orders: number;
        total_revenue: string;
        first_order_date: Date | null;
        last_order_date: Date | null;
      }>(
        `SELECT * FROM customers WHERE email = $1`,
        [email]
      );
    }
    
    if (!customer && normalizedPhone) {
      customer = await queryOne<{
        id: number;
        email: string | null;
        phone: string | null;
        first_name: string | null;
        last_name: string | null;
        company: string | null;
        total_orders: number;
        total_revenue: string;
        first_order_date: Date | null;
        last_order_date: Date | null;
      }>(
        `SELECT * FROM customers WHERE phone = $1`,
        [normalizedPhone]
      );
    }
    
    if (!customer) {
      return NextResponse.json(
        { success: false, error: 'Customer not found' },
        { status: 404 }
      );
    }
    
    // Get total spend from view
    const spendData = await queryOne<{
      customer_id: number;
      email: string | null;
      phone: string | null;
      total_revenue: number;
      order_count: number;
      store_list: string[];
    }>(
      `SELECT * FROM customer_total_spend_view WHERE customer_id = $1`,
      [customer.id]
    );
    
    if (!spendData) {
      return NextResponse.json({
        success: true,
        data: {
          customer: {
            id: customer.id,
            email: customer.email,
            phone: customer.phone,
            firstName: customer.first_name,
            lastName: customer.last_name,
            company: customer.company,
            totalOrders: customer.total_orders,
            totalRevenue: Number(customer.total_revenue) || 0,
            firstOrderDate: customer.first_order_date,
            lastOrderDate: customer.last_order_date,
          },
          totalRevenue: 0,
          orderCount: 0,
          stores: [],
          breakdown: [],
        },
      });
    }
    
    // Get breakdown by store/platform
    // Note: custom_orders don't have store_id, so we handle them separately
    const orderBreakdown = await query<{
      store_name: string;
      platform: string;
      revenue: number;
      order_count: number;
    }>(
      `SELECT 
        s.name AS store_name,
        s.platform,
        COALESCE(SUM(o.total_gross), 0) AS revenue,
        COUNT(DISTINCT o.id) AS order_count
      FROM customers c
      INNER JOIN orders o ON o.customer_id = c.id 
        AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
      INNER JOIN stores s ON s.id = o.store_id
      WHERE c.id = $1
      GROUP BY s.id, s.name, s.platform
      HAVING COUNT(DISTINCT o.id) > 0
      ORDER BY revenue DESC`,
      [customer.id]
    );
    
    // Get custom orders (Stripe) separately
    const customOrdersData = await queryOne<{
      revenue: number;
      order_count: number;
    }>(
      `SELECT 
        COALESCE(SUM(total_customer_paid), 0) AS revenue,
        COUNT(*) AS order_count
      FROM custom_orders
      WHERE customer_id = $1 AND status = 'paid'`,
      [customer.id]
    );
    
    const breakdown: Array<{ store: string; platform: string; revenue: number; orderCount: number }> = [
      ...orderBreakdown.map(b => ({
        store: b.store_name || 'Unknown',
        platform: b.platform,
        revenue: Number(b.revenue) || 0,
        orderCount: Number(b.order_count) || 0,
      })),
    ];
    
    // Add custom orders as separate entry if they exist
    if (customOrdersData && Number(customOrdersData.order_count) > 0) {
      breakdown.push({
        store: 'Stripe Custom Orders',
        platform: 'stripe',
        revenue: Number(customOrdersData.revenue) || 0,
        orderCount: Number(customOrdersData.order_count) || 0,
      });
    }
    
    return NextResponse.json({
      success: true,
      data: {
        customer: {
          id: customer.id,
          email: customer.email,
          phone: customer.phone,
          firstName: customer.first_name,
          lastName: customer.last_name,
          company: customer.company,
          totalOrders: customer.total_orders,
          totalRevenue: Number(customer.total_revenue) || 0,
          firstOrderDate: customer.first_order_date,
          lastOrderDate: customer.last_order_date,
        },
        totalRevenue: Number(spendData.total_revenue) || 0,
        orderCount: Number(spendData.order_count) || 0,
        stores: spendData.store_list || [],
        breakdown: breakdown.sort((a, b) => b.revenue - a.revenue), // Sort by revenue descending
      },
    });
  } catch (error) {
    console.error('Error fetching customer spend:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to fetch customer spend',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

