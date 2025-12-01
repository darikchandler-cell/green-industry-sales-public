/**
 * Test Authentication Endpoint
 * 
 * This endpoint tests if authentication works in production
 */

import { NextRequest, NextResponse } from 'next/server';
import { getUserByEmail, verifyPassword } from '@/lib/users';
import { initDatabase } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    // Ensure database is initialized
    const dbUrl = process.env.NEON_DATABASE_URL;
    if (!dbUrl) {
      return NextResponse.json(
        { success: false, error: 'NEON_DATABASE_URL not set' },
        { status: 500 }
      );
    }
    initDatabase(dbUrl);

    const body = await request.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: 'Email and password required' },
        { status: 400 }
      );
    }

    console.log('[Test Auth] Attempting to authenticate:', email);
    const user = await getUserByEmail(email);

    if (!user) {
      console.log('[Test Auth] User not found');
      return NextResponse.json(
        { success: false, error: 'User not found', step: 'getUserByEmail' },
        { status: 401 }
      );
    }

    console.log('[Test Auth] User found, verifying password...');
    const isValid = await verifyPassword(password, user.passwordHash);

    if (!isValid) {
      console.log('[Test Auth] Password verification failed');
      return NextResponse.json(
        { success: false, error: 'Invalid password', step: 'verifyPassword' },
        { status: 401 }
      );
    }

    console.log('[Test Auth] Authentication successful');
    return NextResponse.json({
      success: true,
      message: 'Authentication successful',
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (error) {
    console.error('[Test Auth] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

