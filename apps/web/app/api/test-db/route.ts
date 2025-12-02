/**
 * Database Test API Route
 * GET /api/test-db - Test database connection
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../middleware';

// Ensure this route uses Node.js runtime (not Edge) for Neon compatibility
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Test 1: Check if NEON_DATABASE_URL is set
    const hasConnectionString = !!process.env.NEON_DATABASE_URL;
    const connectionStringLength = process.env.NEON_DATABASE_URL?.length || 0;
    const connectionStringPrefix = process.env.NEON_DATABASE_URL?.substring(0, 20) || 'not set';

    // Test 2: Try a simple query
    let queryResult = null;
    let queryError = null;
    try {
      const result = await query<{ count: string }>('SELECT COUNT(*) as count FROM orders');
      queryResult = result;
    } catch (error) {
      queryError = error instanceof Error ? {
        name: error.name,
        message: error.message,
        stack: error.stack,
      } : String(error);
    }

    return NextResponse.json({
      success: true,
      data: {
        environment: {
          hasConnectionString,
          connectionStringLength,
          connectionStringPrefix: hasConnectionString ? `${connectionStringPrefix}...` : 'not set',
          nodeEnv: process.env.NODE_ENV,
        },
        queryTest: queryError ? {
          success: false,
          error: queryError,
        } : {
          success: true,
          result: queryResult,
        },
      },
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      details: error instanceof Error ? {
        name: error.name,
        stack: error.stack,
      } : undefined,
    }, { status: 500 });
  }
}

