/**
 * API Route Protection Middleware
 * 
 * Protects all API routes except auth routes
 */

import { auth } from '@/lib/auth';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function protectAPI(request: NextRequest): Promise<NextResponse | null> {
  const { pathname } = request.nextUrl;
  
  // Allow public access to auth routes and health checks
  if (pathname.startsWith('/api/auth') || pathname === '/api/health') {
    return null; // Allow request to proceed
  }

  // Protect all other API routes
  const session = await auth();
  
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  return null; // Allow request to proceed
}

