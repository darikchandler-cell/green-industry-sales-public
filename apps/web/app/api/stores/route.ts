/**
 * Stores API Route
 * GET /api/stores - Get all stores (filtered by organization)
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../middleware';
import type { Store } from '@/lib/types';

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

    const stores = await query<Store>(
      `SELECT 
        id, 
        platform, 
        code, 
        name, 
        is_active as "isActive", 
        created_at as "createdAt"
      FROM stores
      WHERE is_active = TRUE AND organization_id = $1
      ORDER BY platform, name`,
      [session.user.organizationId]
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

