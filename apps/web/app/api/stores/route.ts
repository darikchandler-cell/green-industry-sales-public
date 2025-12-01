/**
 * Stores API Route
 * GET /api/stores - Get all stores
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../middleware';
import type { Store } from '@/lib/types';

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;
  try {
    const stores = await query<Store>(
      `SELECT 
        id, 
        platform, 
        code, 
        name, 
        is_active as "isActive", 
        created_at as "createdAt"
      FROM stores
      WHERE is_active = TRUE
      ORDER BY platform, name`
    );

    return NextResponse.json({
      success: true,
      data: stores,
    });
  } catch (error) {
    console.error('Error fetching stores:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch stores',
      },
      { status: 500 }
    );
  }
}

