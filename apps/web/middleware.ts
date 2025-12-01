/**
 * Middleware for protecting dashboard routes
 */

import { auth } from './lib/auth';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export default auth((req) => {
  const { pathname } = req.nextUrl;
  
  // Allow public access to login page, API auth routes, and health check
  if (pathname === '/login' || pathname.startsWith('/api/auth') || pathname === '/api/health') {
    return NextResponse.next();
  }

  // Protect all dashboard routes
  if (pathname.startsWith('/dashboard') || pathname === '/') {
    if (!req.auth) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

