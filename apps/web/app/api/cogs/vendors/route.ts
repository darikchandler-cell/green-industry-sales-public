/**
 * COGS Vendors API Route
 * GET /api/cogs/vendors - Get list of vendors (both predefined and from existing data)
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { VENDORS } from '../constants';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Get all unique vendors from database
    const dbVendors = await query<{ vendor: string }>(
      `SELECT DISTINCT vendor FROM sku_pricing ORDER BY vendor`
    );

    // Combine predefined vendors with any new ones from database
    const allVendors = new Set([
      ...VENDORS,
      ...dbVendors.map(v => v.vendor),
    ]);

    return NextResponse.json({
      success: true,
      data: Array.from(allVendors).sort(),
    });
  } catch (error) {
    console.error('Error fetching vendors:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch vendors',
      },
      { status: 500 }
    );
  }
}

