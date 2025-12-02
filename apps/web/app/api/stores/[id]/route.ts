/**
 * Store API Route
 * GET /api/stores/[id] - Get single store
 * DELETE /api/stores/[id] - Delete store (hard delete)
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import type { Store } from '@/lib/types';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const id = parseInt(params.id);
    if (isNaN(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid store ID' },
        { status: 400 }
      );
    }

    const store = await queryOne<Store>(
      `SELECT 
        id, 
        platform, 
        code, 
        name, 
        is_active as "isActive", 
        created_at as "createdAt"
      FROM stores
      WHERE id = $1`,
      [id]
    );

    if (!store) {
      return NextResponse.json(
        { success: false, error: 'Store not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: store,
    });
  } catch (error) {
    console.error('Error fetching store:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch store',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const id = parseInt(params.id);
    if (isNaN(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid store ID' },
        { status: 400 }
      );
    }

    // Hard delete - this will cascade delete related orders and order_items
    // due to foreign key constraints with ON DELETE CASCADE
    const result = await queryOne<{ id: number }>(
      `DELETE FROM stores
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Store not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id: result.id },
    });
  } catch (error) {
    console.error('Error deleting store:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete store',
      },
      { status: 500 }
    );
  }
}

