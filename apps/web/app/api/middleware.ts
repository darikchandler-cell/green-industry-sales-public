/**
 * API Route Protection Middleware
 * 
 * Protects all API routes except auth routes
 * Includes rate limiting and organization context
 */

import { auth } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Extended session type with organization info
 */
export interface SessionWithOrg {
  user: {
    id: string;
    email: string;
    name: string;
    organizationId: number | null;
    role: string;
  };
}

/**
 * Rate limit configuration per route type
 */
const RATE_LIMITS = {
  // Stricter limits for auth routes
  auth: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 10, // 10 login attempts per 15 minutes
  },
  // Standard limits for API routes
  api: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 100, // 100 requests per 15 minutes
  },
  // More lenient for health checks
  health: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 10, // 10 requests per minute
  },
};

/**
 * Get authenticated session with organization context
 * Returns null if not authenticated or no organization
 */
export async function getSessionWithOrg(): Promise<SessionWithOrg | null> {
  const session = await auth();
  if (!session?.user) return null;
  
  return {
    user: {
      id: (session.user as any).id,
      email: session.user.email || '',
      name: session.user.name || '',
      organizationId: (session.user as any).organizationId || null,
      role: (session.user as any).role || 'member',
    },
  };
}

export async function protectAPI(request: NextRequest): Promise<NextResponse | null> {
  const { pathname } = request.nextUrl;
  
  // Determine rate limit config based on route
  let rateLimitConfig;
  if (pathname.startsWith('/api/auth')) {
    rateLimitConfig = RATE_LIMITS.auth;
  } else if (pathname === '/api/health') {
    rateLimitConfig = RATE_LIMITS.health;
  } else {
    rateLimitConfig = RATE_LIMITS.api;
  }
  
  // Apply rate limiting (even for public routes)
  const rateLimitResult = rateLimit(request as unknown as Request, rateLimitConfig);
  if (rateLimitResult && !rateLimitResult.allowed) {
    const retryAfter = Math.ceil((rateLimitResult.resetTime - Date.now()) / 1000);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Too many requests. Please try again later.',
        retryAfter,
      },
      { 
        status: 429,
        headers: {
          'Retry-After': retryAfter.toString(),
          'X-RateLimit-Limit': rateLimitConfig.maxRequests.toString(),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': rateLimitResult.resetTime.toString(),
        },
      }
    );
  }
  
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

