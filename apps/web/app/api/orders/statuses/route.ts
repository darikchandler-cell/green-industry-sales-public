/**
 * Order Statuses API Route
 * GET /api/orders/statuses - Get all available order statuses
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';

// Ensure this route uses Node.js runtime (not Edge) for Neon compatibility
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Get all unique statuses from orders
    const statuses = await query<{ status: string }>(
      `SELECT DISTINCT status 
       FROM orders 
       WHERE status IS NOT NULL 
       ORDER BY status`
    );

    return NextResponse.json({
      success: true,
      data: statuses.map(s => s.status),
    });
  } catch (error) {
    console.error('Error fetching order statuses:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch order statuses',
      },
      { status: 500 }
    );
  }
}

