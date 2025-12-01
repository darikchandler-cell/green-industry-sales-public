/**
 * Admin API Route - Create User
 * POST /api/admin/create-user - Create a new user account
 * 
 * NOTE: This should be protected or removed after initial setup
 */

import { NextRequest, NextResponse } from 'next/server';
import { createUser } from '@/lib/users';
import { z } from 'zod';

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const params = createUserSchema.parse(body);

    const userId = await createUser(
      params.email,
      params.password,
      params.name
    );

    return NextResponse.json({
      success: true,
      data: { id: userId, email: params.email },
    });
  } catch (error) {
    console.error('Error creating user:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid input', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create user',
      },
      { status: 500 }
    );
  }
}

